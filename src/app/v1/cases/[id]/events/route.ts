import { NextRequest, NextResponse, after } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { recordNurseWork, refuseIfNotAllowed } from "@/lib/nurse-access"
import { clinicalEventSource } from "@/lib/event-provenance"
import { prisma } from "@/lib/prisma"
import { checkEventPII, piiErrorBody, type ClinicalPiiIssue } from "@/lib/clinical-pii"
import { logAudit } from "@/lib/audit"
import { activeCaseLog, addEvent, isAutomaticVital, laterChangeMade, madeAtFrom, rebuildProjection, reserveIntraopRevision, sameContent, timelineIssuesFor, type LogEvent } from "@/lib/case-events"
import { supersededRefusal, timelineRefusal } from "@/lib/timeline-refusal"
import { canWriteCaseWithOwnerFallback } from "@/lib/access-control"
import { resolveDrugExposureConcepts, syncCaseRelationalLockedSafe } from "@/lib/relational-sync"
import { corsHeaders } from "@/lib/cors"
import {
  CaseWriteError,
  isCaseFinalizedDatabaseError,
  withLockedCaseTransaction,
} from "@/lib/clinical-transaction"
import { z } from "zod"

import { pediatricMutationResponse } from "@/lib/pediatric-http"
import { caseEventWriteSchema } from "@/lib/case-event-schema"
import { applyChangedVitals } from "@lospor/core/intraop-vitals"
import { atomicIntraopPatchFrom } from "@/lib/atomic-intraop-patch-input"
import { mapIntraop, mapIntraopUpdate } from "../../_mappers"
import { rebaseAtomicIntraopPatch } from "@/lib/atomic-intraop-patch"
import { automationDuplicateClinicalEvent, automationTechniqueConflict, coalesceAutomationClinicalEvent } from "@/lib/automation-conflicts"
const CORS = (req: NextRequest) => corsHeaders(req, "POST, PUT, OPTIONS")
// PUT stays in CORS only to answer the retired full-log write with 410.

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: CORS(req) })
}

// Permissive event schema — known fields typed, unknown ones (color, infId,
// fluidId, etc.) passed through so the timetable projection still sees them.

const eventSchema = caseEventWriteSchema

// Free-text fields a user can type — these get the same PII guard as the rest of
// the clinical write paths. Vitals/numbers are not user prose, so they're skipped.
function piiForEvent(ev: { name?: unknown; label?: unknown }): ClinicalPiiIssue | null {
  return checkEventPII(ev)
}

function revisionFrom(req: NextRequest): number | null | "invalid" {
  const raw = req.headers.get("x-lospor-intraop-revision")
  if (raw == null) return null
  if (!/^\d+$/.test(raw)) return "invalid"
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : "invalid"
}

function revisionConflict(intraop: { updatedAt: Date; syncRevision: number } | null) {
  return NextResponse.json({
    error: "conflict",
    section: "intraop",
    serverVersion: intraop
      ? { updatedAt: intraop.updatedAt, revision: intraop.syncRevision }
      : undefined,
  }, { status: 409 })
}

class EventRouteResponse extends Error {
  constructor(readonly response: NextResponse) {
    super("EVENT_ROUTE_RESPONSE")
  }
}

function eventWriteError(error: unknown, operation: "POST" | "PUT", caseId: string) {
  if (error instanceof EventRouteResponse) return error.response
  if (error instanceof CaseWriteError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  if (isCaseFinalizedDatabaseError(error)) {
    return NextResponse.json({ error: "Case is finalised" }, { status: 403 })
  }
  console.error(`[events ${operation}]`, caseId, error)
  return NextResponse.json({ error: "Internal server error" }, { status: 500 })
}

// POST — append one event. The parent case lock covers the source rows, the
// timetable projection, and the lifecycle promotion as one atomic change.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params

  const revision = revisionFrom(req)
  if (revision === "invalid") return NextResponse.json({ error: "Invalid intraop revision" }, { status: 400 })

  let event: z.infer<typeof eventSchema>
  try {
    event = eventSchema.parse(await req.json())
  } catch (error) {
    return NextResponse.json({
      error: "Invalid event",
      issues: error instanceof z.ZodError
        ? error.issues.map(issue => ({ field: issue.path.join("."), message: issue.message }))
        : [],
    }, { status: 400 })
  }
  let atomicIntraopPatch: Record<string, unknown> | undefined
  if (event.intraopPatch !== undefined) {
    const parsedPatch = atomicIntraopPatchFrom(event.intraopPatch)
    if (!parsedPatch.ok) return NextResponse.json(parsedPatch.body, { status: parsedPatch.status })
    atomicIntraopPatch = parsedPatch.patch
    event = { ...event, intraopPatch: atomicIntraopPatch }
  }
  if (!event.id) event.id = crypto.randomUUID()

  const piiError = piiForEvent(event)
  if (piiError) return NextResponse.json(piiErrorBody(piiError), { status: 400 })
  // Giving a drug despite an allergy warning is the doctor's decision (10.8.0).
  if (Array.isArray(event.allergyAck) && event.allergyAck.length > 0) {
    const allergyRefusal = refuseIfNotAllowed(user, "GIVE_DESPITE_ALLERGY")
    if (allergyRefusal) return allergyRefusal
  }

  // Drug vocabulary lookup is read-only and does not need to hold the case lock.
  if (event.type === "drug" && event.atcCode && !event.drugId) {
    const drug = await prisma.drug.findFirst({
      where: { atcCode: String(event.atcCode) },
      select: { id: true },
    })
    if (drug) event.drugId = drug.id
  }

  // Resolve the standard concept once, here, rather than on every export.
  // Preop medications have always stored theirs; intraoperative drugs did not,
  // so every drug given during a case exported as unmapped even when its ATC
  // was known. Resolved through the same helper the medication path uses, so
  // the same drug cannot map differently depending on which screen recorded it.
  await resolveDrugExposureConcepts(prisma, [event as Record<string, unknown>])

  const source = clinicalEventSource(user)
  try {
    const result = await withLockedCaseTransaction(id, async tx => {
      const caseRecord = await tx.case.findUnique({
        where: { id },
        select: { id: true, userId: true, status: true, institutionId: true, clinicalMode: true, operatingTheatreId: true, finalizedAt: true, plannedSurgeryDate: true },
      })
      if (!caseRecord) throw new CaseWriteError("CASE_NOT_FOUND", 404, "Not found")
      if (!await canWriteCaseWithOwnerFallback(tx, user, caseRecord)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
      // A cancelled procedure is closed to editing until the cancellation is undone (10.0.0).
      if (caseRecord.status === "CANCELLED") {
        return NextResponse.json({ error: "CASE_CANCELLED", code: "CASE_CANCELLED" }, { status: 409 })
      }
      if (caseRecord.status === "COMPLETE") {
        return NextResponse.json({ error: "Case is finalised" }, { status: 403 })
      }
      // After the checks that can refuse, so a refused request has written nothing.
      await recordNurseWork(tx, user, id)
      const pediatricBlock = pediatricMutationResponse(req, caseRecord.clinicalMode)
      if (pediatricBlock) return pediatricBlock
      const existingIntraop = await tx.intraoperativeRecord.findUnique({
        where: { caseId: id },
        select: {
          updatedAt: true,
          syncRevision: true,
          startedAt: true,
          airwayDeviceEntries: true,
          airwayDevices: true,
          airwayTools: true,
          airwayNotApplicable: true,
          vascularAccesses: true,
          techniques: true,
          techniqueSides: true,
        },
      })
      const existing = { ...caseRecord, intraop: existingIntraop }

      // An add sent again because its first reply was lost must not undo a
      // change made to the entry since, on another screen: a deletion there
      // would be undone, an edit overwritten by the older version (9.13.0).
      // The last change made wins for adds as for edits and deletions.
      const madeAt = madeAtFrom(req.headers.get("x-lospor-made-at"))
      if (await laterChangeMade(tx, id, String(event.id), madeAt)) {
        return isAutomaticVital(event) ? { added: false, intraop: existingIntraop } : supersededRefusal()
      }

      const current = await activeCaseLog(tx, id)
      // A lost response must be safe to replay even when the section revision
      // has already advanced. The event id and complete event content cover
      // the structured patch as well, so this is an idempotent acknowledgement
      // of the original atomic operation rather than a second write.
      const existingEvent = current.find(item => item.id === event.id)
      // Of an edited reading only what the edit changed is taken; the rest stays as another screen left it.
      const incoming = applyChangedVitals(existingEvent, event as unknown as LogEvent)
      if (existingEvent && sameContent(existingEvent as unknown as Record<string, unknown>, incoming as unknown as Record<string, unknown>)) {
        return { added: false, intraop: existingIntraop }
      }

      const duplicateContextEvent = automationDuplicateClinicalEvent(current, incoming)
      const eventToWrite = duplicateContextEvent
        ? coalesceAutomationClinicalEvent(duplicateContextEvent, incoming)
        : incoming
      if (atomicIntraopPatch && event.suggestion?.startsWith("context:")) {
        const techniqueConflict = automationTechniqueConflict(
          existingIntraop as unknown as Record<string, unknown> | null,
          atomicIntraopPatch,
        )
        if (techniqueConflict) {
          return NextResponse.json({
            error: "automation_conflict",
            kind: techniqueConflict.kind,
            current: techniqueConflict.current,
            incoming: techniqueConflict.incoming,
          }, { status: 409 })
        }
      }

      const revisionConflictDetected = revision != null && existing.intraop && existing.intraop.syncRevision !== revision
      if (revisionConflictDetected && !atomicIntraopPatch) {
        return revisionConflict(existing.intraop)
      }

      // Structured airway/vascular actions are additive clinical operations,
      // not stale whole-section snapshots. Rebase them against the locked
      // record so an offline retry remains safe when another screen advanced
      // the section revision. The event itself stays unchanged for audit and
      // idempotent replay; only the materialized section patch is rebased.
      const patchToApply = atomicIntraopPatch && (revisionConflictDetected || Array.isArray(atomicIntraopPatch.removedSourceEventIds))
        ? rebaseAtomicIntraopPatch(existing.intraop as unknown as Record<string, unknown>, atomicIntraopPatch)
        : atomicIntraopPatch

      // Checked before the revision is reserved, so a refusal changes nothing.
      // The same timeline rules the apps apply (Core), on the log this write
      // would produce. A refusal is a 400, which the outbox records and drops.
      const next = [...current.filter(item => item.id !== eventToWrite.id), eventToWrite]
      const refused = timelineRefusal(timelineIssuesFor(current, next, new Date(), existingIntraop?.startedAt ?? null))
      if (refused) return refused

      const revisionReserved = revision != null && !!existing.intraop && !revisionConflictDetected
      if (revisionReserved && !await reserveIntraopRevision(tx, id, revision)) {
        const fresh = await tx.intraoperativeRecord.findUnique({
          where: { caseId: id },
          select: { updatedAt: true, syncRevision: true },
        })
        throw new EventRouteResponse(revisionConflict(fresh))
      }

      const added = await addEvent(tx, id, user.id, eventToWrite, source, madeAt)
      if (added && patchToApply && Object.keys(patchToApply).length > 0) {
        const mappedPatch = mapIntraopUpdate(patchToApply)
        if (Object.keys(mappedPatch).length > 0) {
          if (existingIntraop) {
            await tx.intraoperativeRecord.update({ where: { caseId: id }, data: mappedPatch })
          } else {
            await tx.intraoperativeRecord.create({
              data: { caseId: id, ...mapIntraop(patchToApply) },
            })
          }
        }
      }
      await rebuildProjection(tx, id, { revisionAlreadyReserved: revisionReserved })
      if (existing.status === "DRAFT") {
        await tx.case.update({ where: { id }, data: { status: "IN_PROGRESS" } })
      }
      const intraop = await tx.intraoperativeRecord.findUnique({
        where: { caseId: id },
        select: { updatedAt: true, syncRevision: true },
      })
      return { added, intraop }
    })

    if (result instanceof Response) return result
    if (result.added) {
      after(() => logAudit(user.id, "CASE_EVENT_ADD", id, { type: event.type, source }))
      // A timed complication is a row the export reads (10.1.0): keep it current.
      if (event.type === "complication") after(() => syncCaseRelationalLockedSafe(id, user.id))
    }
    return NextResponse.json({
      ok: true,
      id: event.id,
      intraopUpdatedAt: result.intraop?.updatedAt,
      intraopRevision: result.intraop?.syncRevision,
    })
  } catch (error: unknown) {
    return eventWriteError(error, "POST", id)
  }
}

/**
 * PUT with a whole log is retired (1.4.9). It reconciled a client's full copy
 * of the chart into events, which re-timed and rewrote entries the clinician
 * never touched. Every client now writes single events: POST here, and PUT or
 * DELETE on /events/:eventId.
 */
export async function PUT() {
  return NextResponse.json({
    error: "full_log_retired",
    message: "Write single events: POST /events, PUT or DELETE /events/:eventId.",
  }, { status: 410 })
}

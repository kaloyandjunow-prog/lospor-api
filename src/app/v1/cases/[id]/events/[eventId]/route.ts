import { NextRequest, NextResponse, after } from "next/server"
import { z } from "zod"

import { canWriteCaseWithOwnerFallback } from "@/lib/access-control"
import { refuseChangedAllergyAck } from "@/lib/nurse-access"
import { logAudit } from "@/lib/audit"
import { addEvent, deleteEvent, isAutomaticVital, rebuildProjection, reserveIntraopRevision, type LogEvent, activeCaseLog, cascadeDeleteIds, laterChangeMade, madeAtFrom, timelineIssuesFor, sameContent } from "@/lib/case-events"
import { supersededRefusal as superseded, timelineRefusal } from "@/lib/timeline-refusal"
import { checkEventPII, piiErrorBody } from "@/lib/clinical-pii"
import { corsHeaders } from "@/lib/cors"
import {
  CaseWriteError,
  isCaseFinalizedDatabaseError,
  withLockedCaseTransaction,
} from "@/lib/clinical-transaction"
import { getAuthUser } from "@/lib/mobile-auth"
import { clinicalEventSource } from "@/lib/event-provenance"

import { pediatricMutationResponse } from "@/lib/pediatric-http"
import { caseEventWriteSchema } from "@/lib/case-event-schema"
import { applyChangedVitals } from "@lospor/core/intraop-vitals"
import { syncCaseRelationalLockedSafe } from "@/lib/relational-sync"
import { atomicIntraopPatchFrom } from "@/lib/atomic-intraop-patch-input"
import { mapIntraop, mapIntraopUpdate } from "../../../_mappers"
import { rebaseAtomicIntraopPatch } from "@/lib/atomic-intraop-patch"
const CORS = (req: NextRequest) => corsHeaders(req, "PUT, DELETE, OPTIONS")

// The path id remains authoritative (`{ ...parsed, id: eventId }` below).
// Reuse the refined canonical schema directly: Zod cannot `.omit()` a schema
// after `superRefine`, and accepting an ignored body id is backwards-compatible.
const eventSchema = caseEventWriteSchema

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: CORS(req) })
}

function revisionFrom(req: NextRequest): number | null | "invalid" {
  const raw = req.headers.get("x-lospor-intraop-revision")
  if (raw == null) return null
  if (!/^\d+$/.test(raw)) return "invalid"
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : "invalid"
}

function conflict(intraop: { updatedAt: Date; syncRevision: number } | null) {
  return NextResponse.json({
    error: "conflict",
    section: "intraop",
    serverVersion: intraop
      ? { updatedAt: intraop.updatedAt, revision: intraop.syncRevision }
      : undefined,
  }, { status: 409 })
}

function eventItemError(error: unknown, operation: "PUT" | "DELETE", caseId: string) {
  if (error instanceof CaseWriteError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  if (isCaseFinalizedDatabaseError(error)) {
    return NextResponse.json({ error: "Case is finalised" }, { status: 403 })
  }
  console.error(`[event ${operation}]`, caseId, error)
  return NextResponse.json({ error: "Internal server error" }, { status: 500 })
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id, eventId } = await params
  const madeAt = madeAtFrom(req.headers.get("x-lospor-made-at"))
  const source = clinicalEventSource(user)
  const revision = revisionFrom(req)
  if (revision === "invalid") return NextResponse.json({ error: "Invalid intraop revision" }, { status: 400 })

  let parsed: z.infer<typeof eventSchema>
  try {
    parsed = eventSchema.parse(await req.json())
  } catch (error) {
    return NextResponse.json({
      error: "Invalid event",
      issues: error instanceof z.ZodError
        ? error.issues.map(issue => ({ field: issue.path.join("."), message: issue.message }))
        : [],
    }, { status: 400 })
  }
  let atomicIntraopPatch: Record<string, unknown> | undefined
  if (parsed.intraopPatch !== undefined) {
    const parsedPatch = atomicIntraopPatchFrom(parsed.intraopPatch)
    if (!parsedPatch.ok) return NextResponse.json(parsedPatch.body, { status: parsedPatch.status })
    atomicIntraopPatch = parsedPatch.patch
  }
  const event = { ...parsed, ...(atomicIntraopPatch ? { intraopPatch: atomicIntraopPatch } : {}), id: eventId }
  const piiError = checkEventPII(event)
  if (piiError) return NextResponse.json(piiErrorBody(piiError), { status: 400 })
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
      const current = await activeCaseLog(tx, id)
      const existingEvent = current.find(item => item.id === event.id)
      // Giving a drug despite an allergy warning is the doctor's decision: a nurse's edit cannot put or change it.
      const allergyRefusal = refuseChangedAllergyAck(user, existingEvent as { allergyAck?: unknown } | undefined, event as { allergyAck?: unknown })
      if (allergyRefusal) return allergyRefusal
      // Of an edited reading only what the edit changed is taken; the rest stays as another screen left it.
      const edited = applyChangedVitals(existingEvent, event as LogEvent)
      if (existingEvent && sameContent(existingEvent as unknown as Record<string, unknown>, edited as unknown as Record<string, unknown>)) {
        return { changed: false, fresh: existingIntraop }
      }
      const revisionConflictDetected = revision != null && existing.intraop && existing.intraop.syncRevision !== revision
      if (revisionConflictDetected && !atomicIntraopPatch) {
        return conflict(existing.intraop)
      }

      // The last change made wins, not the last to arrive (9.13.0).
      if (await laterChangeMade(tx, id, eventId, madeAt)) return isAutomaticVital(event) ? { changed: false, fresh: existingIntraop } : superseded()

      // The Core timeline rules on the log this edit would produce, checked
      // before the revision is reserved so a refusal changes nothing (1.4.9).
      const next = [...current.filter(item => item.id !== eventId), edited]
      const refused = timelineRefusal(timelineIssuesFor(current, next, new Date(), existingIntraop?.startedAt ?? null))
      if (refused) return refused

      const patchToApply = atomicIntraopPatch && (revisionConflictDetected || Array.isArray(atomicIntraopPatch.removedSourceEventIds))
        ? rebaseAtomicIntraopPatch(existing.intraop as unknown as Record<string, unknown>, atomicIntraopPatch)
        : atomicIntraopPatch
      const revisionReserved = revision != null && !!existing.intraop && !revisionConflictDetected
      if (revisionReserved && !await reserveIntraopRevision(tx, id, revision)) {
        const fresh = await tx.intraoperativeRecord.findUnique({
          where: { caseId: id },
          select: { updatedAt: true, syncRevision: true },
        })
        return conflict(fresh)
      }
      const changed = await addEvent(tx, id, user.id, edited, source, madeAt)
      if (changed && patchToApply && Object.keys(patchToApply).length > 0) {
        const mappedPatch = mapIntraopUpdate(patchToApply)
        if (Object.keys(mappedPatch).length > 0) {
          if (existingIntraop) await tx.intraoperativeRecord.update({ where: { caseId: id }, data: mappedPatch })
          else await tx.intraoperativeRecord.create({ data: { caseId: id, ...mapIntraop(patchToApply) } })
        }
      }
      if (changed) await rebuildProjection(tx, id, { revisionAlreadyReserved: revisionReserved })
      const fresh = await tx.intraoperativeRecord.findUnique({
        where: { caseId: id },
        select: { updatedAt: true, syncRevision: true },
      })
      return { fresh, changed }
    })

    if (result instanceof Response) return result
    after(() => logAudit(user.id, "CASE_EVENT_EDIT", id, { eventId, source }))
    if (result.changed && (event as LogEvent).type === "complication") after(() => syncCaseRelationalLockedSafe(id, user.id))
    return NextResponse.json({
      ok: true,
      intraopUpdatedAt: result.fresh?.updatedAt,
      intraopRevision: result.fresh?.syncRevision,
    })
  } catch (error: unknown) {
    return eventItemError(error, "PUT", id)
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id, eventId } = await params
  const madeAt = madeAtFrom(req.headers.get("x-lospor-made-at"))
  const source = clinicalEventSource(user)
  const revision = revisionFrom(req)
  if (revision === "invalid") return NextResponse.json({ error: "Invalid intraop revision" }, { status: 400 })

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
      const existingIntraop = await tx.intraoperativeRecord.findUnique({
        where: { caseId: id },
        select: { updatedAt: true, syncRevision: true },
      })
      const existing = { ...caseRecord, intraop: existingIntraop }
      const pediatricBlock = pediatricMutationResponse(req, caseRecord.clinicalMode)
      if (pediatricBlock) return pediatricBlock
      if (revision != null && existing.intraop && existing.intraop.syncRevision !== revision) {
        return conflict(existing.intraop)
      }

      // A deletion made before the entry's latest edit does not undo it (9.13.0).
      // Refused before anything moves the revision, as PUT and POST refuse: the
      // refusal changes nothing, and advancing the revision anyway sent every
      // other screen into a needless conflict.
      if (await laterChangeMade(tx, id, eventId, madeAt)) return superseded()
      // Deleting a start deletes its changes and its stop with it (Core), so
      // a client's separate deletes for those arrive as harmless no-ops --
      // no-ops for the revision too, which moves only when something went.
      let removed = false
      const log = await activeCaseLog(tx, id)
      const ids = cascadeDeleteIds(log, eventId)
      const deletedEvents = log.filter(entry => typeof entry.id === "string" && ids.includes(entry.id))
      const complication = log.some(entry => !!entry.id && ids.includes(entry.id) && entry.type === "complication")
      for (const logicalId of ids) {
        if (await deleteEvent(tx, id, logicalId, madeAt)) removed = true
      }
      // The revision was checked above under the case lock, which every
      // writer takes, so the rebuild's own increment is the reservation.
      if (removed) await rebuildProjection(tx, id, { deletedEvents })
      const fresh = await tx.intraoperativeRecord.findUnique({
        where: { caseId: id },
        select: { updatedAt: true, syncRevision: true },
      })
      return { fresh, removed, complication }
    })

    if (result instanceof Response) return result
    after(() => logAudit(user.id, "CASE_EVENT_DELETE", id, { eventId, removed: result.removed, source }))
    if (result.removed && result.complication) after(() => syncCaseRelationalLockedSafe(id, user.id))
    return NextResponse.json({
      ok: true,
      intraopUpdatedAt: result.fresh?.updatedAt,
      intraopRevision: result.fresh?.syncRevision,
    })
  } catch (error: unknown) {
    return eventItemError(error, "DELETE", id)
  }
}

import { NextRequest, NextResponse, after } from "next/server"
import { pinNursesOfCaseTheatre, recordNurseWork, refuseIfNotAllowed } from "@/lib/nurse-access"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import { mapPreop, mapPreopUpdate, mapIntraop, mapIntraopUpdate, mapPostop, mapPostopUpdate } from "../_mappers"
import { z } from "zod"
import { logAudit, logAuditInTransaction } from "@/lib/audit"
import { preopSchema, intraopSchema, postopSchema } from "@/lib/schemas/case"
import { parseLenient } from "@/lib/lenient-parse"
import { checkClinicalPayloadPII, piiErrorBody } from "@/lib/clinical-pii"
import { syncCaseRelationalLockedSafe } from "@/lib/relational-sync"
import { writeFieldDiffsSafe } from "@/lib/case-audit"
import { activeCaseLog, deletedCaseLog, rebuildProjection } from "@/lib/case-events"
import { caseTimetableView } from "@/lib/case-timetable-view"
import { autoEndCaseIfStale } from "@/lib/intraop-auto-end"
import { intraopEntriesOutsideCase } from "@lospor/core/intraop-commands"
import { parseLogEvents } from "@lospor/core/intraop-types"
import { isIntraopEndCorrection, isIntraopEndCorrectionReason } from "@lospor/core/intraop-end-correction"
import {
  canWriteCaseWithOwnerFallback,
  caseCapabilitiesForUser,
  caseReadWhereForUser,
} from "@/lib/access-control"
import { corsHeaders } from "@/lib/cors"
import type { CaseDetail, Serialized } from "@/types/case-detail"
import { SECTION_REVISION_HEADER } from "@lospor/core/sync"
import { detectSectionConflicts } from "./_patch-conflicts"
import { computeNextStatus, intraopPatchHasStartedAt, resumesReviewedCase, shouldStampAwaitingReview } from "./_patch-status"
import { normalizeOptionCodes } from "@lospor/core/option-aliases"
import {
  CaseWriteError,
  isCaseFinalizedDatabaseError,
  withLockedCaseTransaction,
} from "@/lib/clinical-transaction"
import { plannedProcedureAsChosen } from "@lospor/core/procedure-codes"
import { preopAgeInYears } from "@lospor/core/preop-documents"
import { pediatricMutationResponse } from "@/lib/pediatric-http"
import { decidePediatricWrite } from "@/lib/pediatric-mode"
import { requiresPediatricModeDecision } from "@lospor/core/pediatric"
import {
  defaultPreopProfileShape,
  missingRequiredPreopQuestions,
  PREOP_ANSWER_REFUSED,
  PreopContractError,
  preopContractBlockedKeys,
  savePreopAnswers,
  savePreopOrders,
  populationForMode,
  readPreopProfiles,
  serializePreopProfiles,
  preparePreopProfile,
} from "@/lib/preop/service"
import { serializeMedicationInstruction, serializePremedicationOrders, serializeWardOrder } from "@/lib/preop/sections"
import { keepTheatreNameAtStart, operatingTheatresEnabled } from "@/lib/operating-theatres"
import { caseTheatreView } from "@lospor/core/operating-theatres"

const CORS = (req: NextRequest) => corsHeaders(req)
const REVISION_HEADER = SECTION_REVISION_HEADER

function readRevision(req: NextRequest, section: keyof typeof REVISION_HEADER): number | null | "invalid" {
  const raw = req.headers.get(REVISION_HEADER[section])
  if (raw == null) return null
  if (!/^\d+$/.test(raw)) return "invalid"
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : "invalid"
}

class CaseRouteResponse extends Error {
  constructor(readonly response: NextResponse) {
    super("CASE_ROUTE_RESPONSE")
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: CORS(req) })
}

const patchBodySchema = z.object({
  // "COMPLETE" is intentionally excluded — use POST /api/cases/:id/finalize instead.
  // "AWAITING_REVIEW" is intentionally excluded, the same as "COMPLETE" --
  // use POST /v1/cases/:id/submit-for-review instead, which proves postop is
  // actually complete before the transition and stamps the countdown from
  // that action rather than from whichever autosave happened to arrive last.
  status:      z.enum(["DRAFT", "IN_PROGRESS"]).optional(),
  notes:       z.string().max(1000).nullable().optional(),
  preop:       preopSchema.optional(),
  intraop:     intraopSchema.optional(),
  clinicalMode: z.enum(["ADULT", "PEDIATRIC"]).optional(),
  postop:      postopSchema.optional(),
  // When the operation is planned (10.8.0): a calendar date, or null to clear it.
  plannedSurgeryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  // Acknowledges that this save will overwrite a newer version, and asks
  // for it anyway. Formerly `forceUpdate`, which read like a retry hint and
  // silently discarded a colleague's edits. Renamed so a client cannot send
  // it without meaning it, and always recorded when it takes effect.
  overrideConflict: z.boolean().optional(),
})

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const where = caseReadWhereForUser(user, id)

  // A case started 48 hours ago with no screen open on it ends as it is opened
  // (1.4.9); the sweeps catch the ones nobody opens. Only for a case this user
  // may read, and never allowed to fail the read.
  if (await prisma.case.count({ where }) > 0) {
    await autoEndCaseIfStale(id).catch(error => {
      console.error("[GET case] INTRAOP_AUTO_END_FAILED", id, error)
    })
  }

  // The timetable viewer asks for the chart alone (11.0): one narrow read instead of the whole case.
  if (req.nextUrl.searchParams.get("view") === "timetable") {
    const light = await caseTimetableView(prisma, where, { withDeleted: req.nextUrl.searchParams.get("deleted") === "1" })
    return light ? NextResponse.json(light) : NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const record = await prisma.case.findFirst({
    where,
    include: {
      preop: {
        include: {
          assessmentAnswers: {
            include: { question: { include: { options: { orderBy: { sortOrder: "asc" } } } } },
            orderBy: { questionId: "asc" },
          },
          assessmentSuggestions: { orderBy: { createdAt: "desc" } },
          wardOrders: { where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" } },
          medicationInstructions: { where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" } },
          premedicationOrders: { where: { status: "ACTIVE" }, orderBy: { ordinal: "asc" } },
        },
      },
      intraop: true,
      postop: true,
      clinicalCalculations: true,
      operatingTheatre: { select: { name: true } },
      institution: { select: { name: true, city: true } },
      user: {
        select: {
          name: true,
          institution: { select: { name: true } },
        },
      },
    },
  })
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const pediatricModeDecisionRequired = requiresPediatricModeDecision({
    clinicalMode: record.clinicalMode,
    ageValue: record.preop?.ageValue,
    ageUnit: record.preop?.ageUnit,
    ageYears: record.preop?.ageYears,
  })
  const normalizedRecord = record.intraop && Array.isArray(record.intraop.techniques)
    ? {
        ...record,
        pediatricModeDecisionRequired,
        intraop: {
          ...record.intraop,
          techniques: normalizeOptionCodes(
            "TECHNIQUE",
            record.intraop.techniques.filter(
              (value): value is string => typeof value === "string",
            ),
          ),
        },
      }
    : { ...record, pediatricModeDecisionRequired }
  // Prisma JSON columns are intentionally broad at the persistence boundary.
  // The response contract is the shared serialised CaseDetail shape.
  // The form is drawn from the appliance profiles, adult and paediatric, sent
  // together so a case switched between them needs no second read. A read
  // never writes, so an appliance that has not saved any preop yet answers
  // with the bundled defaults -- exactly what its first save will provision.
  const profiles = await readPreopProfiles(prisma)
  const preopProfile = profiles ? serializePreopProfiles(profiles) : defaultPreopProfileShape()
  // Off, a case shows no theatre, unless it kept one from its start (10.0.0).
  const theatresOn = await operatingTheatresEnabled(prisma)
  // A case's orders go out in the shape the form sends them back in; the
  // instruction's id is the form's own.
  const preopOrders = record.preop ? {
    preopWardOrders: record.preop.wardOrders.map(serializeWardOrder),
    preopMedicationInstructions: record.preop.medicationInstructions.map(serializeMedicationInstruction),
    preopPremedicationOrders: serializePremedicationOrders(record.preop.premedicationOrders),
  } : null
  const responseRecord = {
    ...normalizedRecord,
    ...(preopOrders && normalizedRecord.preop ? { preop: { ...normalizedRecord.preop, plannedProcedure: plannedProcedureAsChosen(normalizedRecord.preop), wardOrders: undefined, medicationInstructions: undefined, premedicationOrders: undefined, ...preopOrders } } : {}),
    capabilities: caseCapabilitiesForUser(user, record),
    // The record keeps what was deleted, struck through. Asked for, not sent to every reader of the case (11.0).
    ...(req.nextUrl.searchParams.get("deleted") === "1" ? { deletedEvents: await deletedCaseLog(prisma, id) } : {}),
    // The operating theatre (10.0.0): the name it kept, and whether it can still change.
    theatre: theatresOn || record.operatingTheatreName ? caseTheatreView(record) : null,
    operatingTheatre: undefined,
    preopProfile,
    preopRequiredMissing: missingRequiredPreopQuestions(profiles?.[populationForMode(record.clinicalMode)], record.preop?.assessmentAnswers, record.clinicalMode, preopAgeInYears(record.preop), record.preop?.sex),
  } as unknown as Serialized<CaseDetail>

  // Extending open infusion/fluid/agent bars to "now" on read used to happen here,
  // server-side. It was removed: the server has no way to know the client's local
  // timezone, while startTime/endTime are stored as literal HH:MM digits with no
  // real timezone attached (intentional - these are wall-clock times, not instants).
  // Comparing the server's own UTC clock against that gave wrong results for any
  // user not in UTC (e.g. a 01:20 local start showing as if it started ~23:20 the
  // day before once the page reopened). The client-side live clock in
  // IntraopTimetable.tsx already extends these bars correctly on mount, using the
  // browser's own local clock against the same literal HH:MM digits - both sides
  // of that comparison are in the same wall-clock frame, so it round-trips correctly
  // regardless of actual UTC offset.

  return NextResponse.json(responseRecord)
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = user.id

  const { id } = await params

  try {
    // Autosave posts whole sections repeatedly, so a single out-of-range value
    // must not discard the rest of the save. Invalid fields are dropped and
    // reported back as `rejectedFields` for the client to surface.
    const { value: body, rejected: rejectedFields } = parseLenient(patchBodySchema, await req.json())
    // Keep the signal that used to arrive as a ZodError before this route
    // started tolerating bad fields — a client sending consistently invalid
    // values would otherwise be invisible. Paths only: the values themselves
    // are clinical data and must not reach the logs.
    if (rejectedFields.length) {
      console.warn(`[PATCH /api/cases/:id] rejected fields on ${id}:`, rejectedFields.map(f => f.path).join(", "))
    }
    const { preop, intraop, postop, status, clinicalMode, notes, plannedSurgeryDate, overrideConflict: overrideField } = body
    // An anaesthesia nurse writes the intraoperative and postoperative stages only (10.8.0).
    const nurseRefusal = (preop != null || clinicalMode !== undefined ? refuseIfNotAllowed(user, "EDIT_PREOP") : null)
      ?? (plannedSurgeryDate !== undefined ? refuseIfNotAllowed(user, "SET_PLANNED_SURGERY_DATE") : null)
    if (nurseRefusal) return nurseRefusal
    const preopBase = req.headers.get("x-lospor-preop-updated-at")
    const postopBase = req.headers.get("x-lospor-postop-updated-at")
    const intraopBase = req.headers.get("x-lospor-intraop-updated-at")
    const preopRevision = readRevision(req, "preop")
    const postopRevision = readRevision(req, "postop")
    const intraopRevision = readRevision(req, "intraop")
    const overrideConflict = req.headers.get("x-lospor-override-conflict") === "true" ||
      overrideField === true

    const clientVersion = req.headers.get("x-lospor-client-version")
    for (const [name, revision] of [["preop", preopRevision], ["postop", postopRevision], ["intraop", intraopRevision]] as const) {
      if (revision === "invalid") {
        return NextResponse.json({ error: `Invalid ${name} revision` }, { status: 400 })
      }
    }

    // Reject an unparseable conflict header instead of silently skipping the
    // guard (NaN comparisons are always false -> a stale write would slip through).
    for (const [name, h] of [["preop", preopBase], ["postop", postopBase], ["intraop", intraopBase]] as const) {
      if (h && Number.isNaN(new Date(h).getTime())) {
        return NextResponse.json({ error: `Invalid ${name} conflict timestamp` }, { status: 400 })
      }
    }

    // The chart is written as single events only (1.4.9). A whole chart sent
    // with the case was reconciled into events, re-timing entries nobody had
    // touched; that path is retired rather than left for an old client to use.
    if (intraop && ("timetableData" in intraop || "keyEvents" in intraop)) {
      return NextResponse.json({
        error: "timetable_data_retired",
        message: "Write the intraoperative chart as single events: POST /cases/:id/events.",
      }, { status: 400, headers: CORS(req) })
    }
    const piiError = checkClinicalPayloadPII({ preop, intraop, postop, notes })
    if (piiError) {
      after(() => logAudit(userId, "PII_BLOCKED", id, { field: piiError.field, reason: piiError.reason }))
      return NextResponse.json(piiErrorBody(piiError), { status: 400 })
    }

    // One-off catalogue and profile setup happens here, outside the locked
    // case transaction, so a save never spends that transaction on it.
    if (preop != null || clinicalMode !== undefined) await preparePreopProfile(prisma, userId)

    const transactionResult = await withLockedCaseTransaction(id, async tx => {
      const caseRecord = await tx.case.findUnique({
        where: { id },
        select: {
          id: true,
          userId: true,
          status: true,
          createdAt: true,
          institutionId: true,
          clinicalMode: true,
          clinicalRulesVersion: true,
          operatingTheatreId: true,
          finalizedAt: true,
          plannedSurgeryDate: true,
        },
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
      const existingPreop = await tx.preoperativeAssessment.findUnique({ where: { caseId: id } })
      const existingIntraop = intraop
        ? await tx.intraoperativeRecord.findUnique({
            where: { caseId: id },
            select: {
              id: true,
              keyEvents: true,
              startedAt: true,
              endedAt: true,
              startTime: true,
              createdAt: true,
              updatedAt: true,
              syncRevision: true,
            },
          })
        : null
      const existingPostop = postop
        ? await tx.postoperativeRecord.findUnique({ where: { caseId: id } })
        : null
      const existing = {
        ...caseRecord,
        preop: existingPreop,
        intraop: existingIntraop,
        postop: existingPostop,
      }
      // Derived fluid totals are calculated from the event log. A timer can
      // still send an old form snapshot containing only those fields; it is a
      // true no-op and must not participate in revision conflicts.
      const effectiveIntraopForConflict = intraop
        ? { caseDay: existingIntraop?.createdAt ?? caseRecord.createdAt, ...intraop } as Record<string, unknown>
        : null
      const intraopHasMappedFields = effectiveIntraopForConflict != null
        && Object.keys(mapIntraopUpdate(effectiveIntraopForConflict)).length > 0
      const intraopTouched = intraop != null && (!existingIntraop || intraopHasMappedFields)
      const differentUser = existing.userId !== userId
      const requestedMode = clinicalMode ?? caseRecord.clinicalMode
      const enforceAgeDecision = clinicalMode !== undefined || (
        preop != null && (
          "ageYears" in preop
          || "ageValue" in preop
          || "ageUnit" in preop
        )
      )
      const pediatricDecision = decidePediatricWrite({
        clinicalMode: requestedMode,
        preop: preop as Record<string, unknown> | undefined,
        currentPreop: existingPreop as unknown as Record<string, unknown> | null,
        clientVersion,
        enforceAgeDecision,
        allowIncompleteAge: true,
      })
      if (!pediatricDecision.allowed) {
        return NextResponse.json({
          error: pediatricDecision.code,
          ...pediatricDecision,
        }, { status: pediatricDecision.status })
      }
      const preopTouched = preop != null || clinicalMode !== undefined
      const mappedPreop = preopTouched
        ? { ...(preop ?? {}), clinicalMode: pediatricDecision.clinicalMode }
        : null

      // Every conflict this save would hit, evaluated once. The rule itself
      // lives in ./_patch-conflicts, where it is pure and testable.
      const conflicts = detectSectionConflicts({
        differentUser,
        sections: {
          preop: {
            client: { touched: preopTouched, base: preopBase, revision: preopRevision },
            server: existing.preop,
            serverVersionForResponse: () => existing.preop,
          },
          postop: {
            client: { touched: !!postop, base: postopBase, revision: postopRevision },
            server: existing.postop,
            serverVersionForResponse: () => existing.postop,
          },
          intraop: {
            client: { touched: intraopTouched, base: intraopBase, revision: intraopRevision },
            server: existing.intraop,
            // Only the stale-revision reply carries the revision; the other two
            // guards deliberately send the timestamp alone.
            serverVersionForResponse: guard => guard === "stale_revision"
              ? { updatedAt: existing.intraop?.updatedAt, revision: existing.intraop?.syncRevision }
              : { updatedAt: existing.intraop?.updatedAt },
          },
        },
      })

      if (conflicts.length && !overrideConflict) {
        const [first] = conflicts
        return NextResponse.json({
          error: "conflict",
          section: first.section,
          // Every guard now sets its own reason -- see _patch-conflicts.ts --
          // so this is never a fallback value.
          reason: first.reason,
          serverVersion: first.serverVersion,
        }, { status: 409 })
      }

      // Last of the refusals above: from here nothing returns early, so a refused request has written nothing -- a returned
      // response commits the transaction (a 409 that had changed the planned date and logged it).
      await recordNurseWork(tx, user, id)
      if (plannedSurgeryDate !== undefined) {
        await tx.case.update({
          where: { id },
          data: { plannedSurgeryDate: plannedSurgeryDate ? new Date(`${plannedSurgeryDate}T00:00:00.000Z`) : null },
        })
        await logAuditInTransaction(tx, userId, "CASE_PLANNED_DATE_SET", id, { date: plannedSurgeryDate })
        // The day's theatre nurses are put on the case once its date puts it on their day.
        await pinNursesOfCaseTheatre(tx, id)
      }


      // The parent row is locked before this fresh read. Child-table triggers
      // acquire the same lock, so revision checks and all section/event writes
      // serialize with finalization even if a future caller bypasses this route.
    if (preopTouched && mappedPreop) {
      // Partial update: only touch fields present in the payload, so a stale
      // or partial save never wipes existing preop data. Create still uses
      // the full mapPreop (with defaults) for brand-new records.
      if (existing.preop) {
        const updated = await tx.preoperativeAssessment.updateMany({
          where: {
            caseId: id,
            ...(!overrideConflict && preopRevision != null && preopRevision !== "invalid"
              ? { syncRevision: preopRevision }
              : {}),
          },
          data: {
            ...mapPreopUpdate(mappedPreop, existingPreop as unknown as Record<string, unknown>),
            syncRevision: { increment: 1 },
          },
        })
        if (updated.count === 0) {
          const current = await tx.preoperativeAssessment.findUnique({ where: { caseId: id } })
          throw new CaseRouteResponse(NextResponse.json({
            error: "conflict",
            section: "preop",
            serverVersion: current,
          }, { status: 409 }))
        }
      } else {
        await tx.preoperativeAssessment.create({
          data: { caseId: id, ...mapPreop(mappedPreop), syncRevision: 1 },
        })
      }
      const savedPreop = await tx.preoperativeAssessment.findUnique({ where: { caseId: id } })
      if (savedPreop) {
        await savePreopAnswers(tx, {
          caseId: id,
          preopId: savedPreop.id,
          actorId: userId,
          preop: mappedPreop,
          answers: (mappedPreop as Record<string, unknown>).preopAnswers as never,
          clinicalMode: pediatricDecision.clinicalMode,
        })
        await savePreopOrders(tx, {
          caseId: id,
          preopId: savedPreop.id,
          actorId: userId,
          clinicalMode: pediatricDecision.clinicalMode,
          wardOrders: (mappedPreop as Record<string, unknown>).preopWardOrders as never,
          medicationInstructions: (mappedPreop as Record<string, unknown>).preopMedicationInstructions as never,
          premedicationOrders: (mappedPreop as Record<string, unknown>).preopPremedicationOrders as never,
        })
      }
    }
    if (intraop && intraopTouched) {
      // The day this case belongs to, so a bare "HH:MM" plus the client's zone
      // can be resolved to a real instant. Taken from the record rather than
      // "now" — editing a case the morning after must not redate it.
      const effectiveIntraop: Record<string, unknown> = {
        caseDay: existing.intraop?.createdAt ?? existing.createdAt,
        ...intraop,
      }
      const mappedIntraop = mapIntraopUpdate(effectiveIntraop)
      if (existing.intraop) {
        const updated = await tx.intraoperativeRecord.updateMany({
          where: {
            caseId: id,
            ...(!overrideConflict && intraopRevision != null && intraopRevision !== "invalid"
              ? { syncRevision: intraopRevision }
              : {}),
          },
          data: { ...mappedIntraop, syncRevision: { increment: 1 } },
        })
        if (updated.count === 0) {
          const current = await tx.intraoperativeRecord.findUnique({ where: { caseId: id } })
          throw new CaseRouteResponse(NextResponse.json({
            error: "conflict",
            section: "intraop",
            serverVersion: current ? { updatedAt: current.updatedAt, revision: current.syncRevision } : undefined,
          }, { status: 409 }))
        }
      } else {
        await tx.intraoperativeRecord.create({
          data: { caseId: id, ...mapIntraop(effectiveIntraop), syncRevision: 1 },
        })
      }
      // A started case keeps its theatre's name from now on (10.0.0).
      await keepTheatreNameAtStart(tx, id)
      // A change of start or end moves where the chart is read (1.4.9).
      if (["startedAt", "endedAt", "startTime", "endTime"].some(key => key in intraop)) {
        const saved = await tx.intraoperativeRecord.findUnique({
          where: { caseId: id },
          select: { startedAt: true, endedAt: true },
        })
        const before = existing.intraop
        if (resumesReviewedCase(existing.status, before?.endedAt, saved?.endedAt)) {
          await tx.case.update({ where: { id }, data: { status: "IN_PROGRESS", awaitingReviewAt: null } })
        }
        // 10.1.0: changing the end of a case that had ended needs a coded
        // reason, and is audited with the old and new end. Ending a case and
        // Resume are not corrections. A finalised case never gets here.
        if (isIntraopEndCorrection(before?.endedAt, saved?.endedAt)) {
          const reason = (intraop as { endCorrectionReason?: unknown }).endCorrectionReason
          if (!isIntraopEndCorrectionReason(reason)) {
            throw new CaseRouteResponse(NextResponse.json({
              error: "end_correction_reason",
              message: "Changing the end of a case that has ended needs a reason.",
            }, { status: 400 }))
          }
          await logAuditInTransaction(tx, userId, "CASE_INTRAOP_END_CORRECTED", id, {
            reasonCode: reason,
            previousEndedAt: before!.endedAt!.toISOString(),
            correctedEndedAt: saved!.endedAt!.toISOString(),
          })
        }
        const endMovedEarlier = !!(before?.endedAt && saved?.endedAt && saved.endedAt < before.endedAt)
        const startMovedLater = !!(before?.startedAt && saved?.startedAt && saved.startedAt > before.startedAt)
        if (endMovedEarlier || startMovedLater) {
          // Refused when entries would fall outside the case. Items continued
          // postoperatively have no entry past the end, so they never block.
          const outside = intraopEntriesOutsideCase(parseLogEvents(await activeCaseLog(tx, id)), {
            startedAt: saved?.startedAt ?? null,
            endedAt: saved?.endedAt ?? null,
          })
          if (outside.length > 0) {
            throw new CaseRouteResponse(NextResponse.json({
              error: "case_bounds",
              message: "Entries would fall outside the case. Move or delete them first.",
              eventIds: outside.map(event => event.id),
            }, { status: 400 }))
          }
        }
        if (await tx.caseEvent.count({ where: { caseId: id } }) > 0) {
          await rebuildProjection(tx, id, { revisionAlreadyReserved: true })
        }
      }
    }
    if (postop) {
      // Partial update for existing records (see mapPreopUpdate rationale)
      if (existing.postop) {
        const updated = await tx.postoperativeRecord.updateMany({
          where: {
            caseId: id,
            ...(!overrideConflict && postopRevision != null && postopRevision !== "invalid"
              ? { syncRevision: postopRevision }
              : {}),
          },
          data: {
            ...mapPostopUpdate(postop, existingPostop as unknown as Record<string, unknown>),
            syncRevision: { increment: 1 },
          },
        })
        if (updated.count === 0) {
          const current = await tx.postoperativeRecord.findUnique({ where: { caseId: id } })
          throw new CaseRouteResponse(NextResponse.json({
            error: "conflict",
            section: "postop",
            serverVersion: current,
          }, { status: 409 }))
        }
      } else {
        await tx.postoperativeRecord.create({
          data: { caseId: id, ...mapPostop(postop), syncRevision: 1 },
        })
      }
    }

    if (
      pediatricDecision.clinicalMode !== caseRecord.clinicalMode
      || pediatricDecision.clinicalRulesVersion !== caseRecord.clinicalRulesVersion
    ) {
      await tx.case.update({
        where: { id },
        data: {
          clinicalMode: pediatricDecision.clinicalMode,
          clinicalRulesVersion: pediatricDecision.clinicalRulesVersion,
        },
      })
    }

    // The transition rules live in ./_patch-status. Postop completeness is
    // deliberately not one of them here -- see its DO NOT comment --
    // AWAITING_REVIEW is reached only through
    // POST /v1/cases/:id/submit-for-review.
    const finalStatus = computeNextStatus({
      currentStatus: existing.status,
      requestedStatus: status,
      intraopStarted: intraopPatchHasStartedAt(intraop),
    })
    if (finalStatus) {
      await tx.case.update({
        where: { id },
        data: {
          status: finalStatus,
          ...(shouldStampAwaitingReview(existing.status, finalStatus)
            ? { awaitingReviewAt: new Date() }
            : {}),
        },
      })
    }
    if (notes !== undefined) {
      const sanitised = notes == null ? null : notes.trim().slice(0, 1000)
      await tx.case.update({ where: { id }, data: { notes: sanitised } })
    }

    const updatedCase = await tx.case.findUnique({
      where: { id },
      select: {
        updatedAt: true,
        awaitingReviewAt: true,
        finalizedAt: true,
        clinicalRevision: true,
        eventRevision: true,
        clinicalMode: true,
        clinicalRulesVersion: true,
        relationalRevision: true,
      },
    })
    const updatedPreop = await tx.preoperativeAssessment.findUnique({
      where: { caseId: id },
      select: { updatedAt: true, syncRevision: true },
    })
    const updatedPostop = await tx.postoperativeRecord.findUnique({
      where: { caseId: id },
      select: { updatedAt: true, syncRevision: true },
    })
    const updatedIntraop = await tx.intraoperativeRecord.findUnique({
      where: { caseId: id },
      select: { updatedAt: true, syncRevision: true },
    })
    const updated = updatedCase
      ? { ...updatedCase, preop: updatedPreop, postop: updatedPostop, intraop: updatedIntraop }
      : null
      // An override that actually overrode something is written down, in the
      // same transaction as the write it permitted. Previously the flag simply
      // skipped the 409 and left nothing behind, so a colleague's edits were
      // replaced with no error and no trace.
      //
      // The discarded values themselves are not copied here: they are clinical
      // data, and CaseFieldChange already holds the field-level history. What
      // this records is that an overwrite happened, to which sections, and
      // which version the client believed it was working from.
      if (conflicts.length) {
        await logAuditInTransaction(tx, userId, "CASE_CONFLICT_OVERRIDE", id, {
          sections: conflicts.map(conflict => ({
            section: conflict.section,
            // Every guard sets its own reason now -- see _patch-conflicts.ts --
            // so a stale-timestamp override is no longer audited as though it
            // were a stale-revision one.
            reason: conflict.reason,
            clientRevision: conflict.clientRevision,
            clientBase: conflict.clientBase,
            overriddenRevision: conflict.serverRevision,
            overriddenUpdatedAt: conflict.serverUpdatedAt,
          })),
        })
      }
      return { existing, finalStatus, updated }
    })

    if (transactionResult instanceof Response) return transactionResult
    const { existing, finalStatus, updated } = transactionResult

    after(() => logAudit(userId, "CASE_UPDATE", id, finalStatus ? { from: existing.status, to: finalStatus } : undefined))
    if (preop) after(() => writeFieldDiffsSafe(prisma, id, "preop", existing.preop ?? {}, preop, userId))
    if (postop) after(() => writeFieldDiffsSafe(prisma, id, "postop", existing.postop ?? {}, postop, userId))
    after(() => syncCaseRelationalLockedSafe(id, userId))
    // No in-process event emit here any more: clients poll
    // GET /api/cases/[id]/version, which works across serverless instances.

    return NextResponse.json({
      id,
      clinicalMode: updated?.clinicalMode,
      clinicalRulesVersion: updated?.clinicalRulesVersion,
      updatedAt: updated?.updatedAt,
      awaitingReviewAt: updated?.awaitingReviewAt,
      finalizedAt: updated?.finalizedAt,
      clinicalRevision: updated?.clinicalRevision,
      eventRevision: updated?.eventRevision,
      relationalRevision: updated?.relationalRevision,
      preopUpdatedAt: updated?.preop?.updatedAt,
      postopUpdatedAt: updated?.postop?.updatedAt,
      intraopUpdatedAt: updated?.intraop?.updatedAt,
      preopRevision: updated?.preop?.syncRevision,
      postopRevision: updated?.postop?.syncRevision,
      intraopRevision: updated?.intraop?.syncRevision,
      ...(rejectedFields.length ? { rejectedFields } : {}),
    })
  } catch (err: unknown) {
    if (err instanceof CaseRouteResponse) return err.response
    if (err instanceof CaseWriteError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    if (isCaseFinalizedDatabaseError(err)) {
      return NextResponse.json({ error: "Case is finalised" }, { status: 403 })
    }
    if (err instanceof z.ZodError) {
      console.error("[PATCH /api/cases/:id] ZodError:", JSON.stringify(err.issues, null, 2))
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    if (err instanceof PreopContractError) {
      // The contract code is a fixed enum; details (which can name a question)
      // stay out of the log, as does every clinical value.
      const failureKind = err.code
      console.warn("[PATCH /api/cases/:id] PREOP_CONTRACT", failureKind)
      const blockedKeys = preopContractBlockedKeys(err)
      // Nothing the clinician edits can fix a catalogue or profile fault on
      // the server, so it is not a 400: the client keeps the save queued.
      if (!blockedKeys) return NextResponse.json({ error: err.code }, { status: 500 })
      return NextResponse.json({
        error: err.code,
        code: PREOP_ANSWER_REFUSED,
        reason: err.code,
        field: blockedKeys[0],
        blockedKeys,
        details: err.details,
      }, { status: 400 })
    }
    console.error("[PATCH /api/cases/:id]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser(req)
  const nurseRefusal = refuseIfNotAllowed(user, "DELETE_CASE")
  if (nurseRefusal) return nurseRefusal
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = user.id
  const { id } = await params

  try {
    const result = await withLockedCaseTransaction(id, async tx => {
      const existing = await tx.case.findUnique({
        where: { id },
        select: { id: true, userId: true, status: true, institutionId: true, clinicalMode: true, operatingTheatreId: true, finalizedAt: true, plannedSurgeryDate: true },
      })
      if (!existing) throw new CaseWriteError("CASE_NOT_FOUND", 404, "Not found")
      if (!await canWriteCaseWithOwnerFallback(tx, user, existing)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
      const pediatricBlock = pediatricMutationResponse(req, existing.clinicalMode)
      if (pediatricBlock) return pediatricBlock
      // A cancelled procedure is closed to editing until the cancellation is undone (10.0.0).
      if (existing.status === "CANCELLED") {
        return NextResponse.json({ error: "CASE_CANCELLED", code: "CASE_CANCELLED" }, { status: 409 })
      }
      if (existing.status === "COMPLETE") {
        return NextResponse.json({ error: "Cannot delete a completed case" }, { status: 400 })
      }
      await tx.case.delete({ where: { id } })
      return null
    })
    if (result instanceof Response) return result
  } catch (err: unknown) {
    if (err instanceof CaseWriteError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    console.error("[DELETE /api/cases/:id]", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }

  after(() => logAudit(userId, "CASE_DELETE", id))
  return NextResponse.json({ ok: true })
}

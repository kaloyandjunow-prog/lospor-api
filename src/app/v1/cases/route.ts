import { PREOP_ANSWER_REFUSED, PreopContractError, populationForMode, preopContractBlockedKeys, preparePreopProfile, savePreopAnswers, savePreopOrders } from "@/lib/preop/service"
import { refuseIfNotAllowed } from "@/lib/nurse-access"
import { preopVitalsRequirement } from "@/lib/preop/sections"
import { NextRequest, NextResponse, after } from "next/server"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { mapPreop, mapIntraop, mapPostop } from "./_mappers"
import { logAudit } from "@/lib/audit"
import { preopSchema, intraopSchema, postopSchema } from "@/lib/schemas/case"
import { parseLenient, type RejectedField } from "@/lib/lenient-parse"
import { checkClinicalPayloadPII, piiErrorBody } from "@/lib/clinical-pii"
import { syncCaseRelationalLockedSafe } from "@/lib/relational-sync"
import { caseCapabilitiesForUser, caseReadWhereForUser } from "@/lib/access-control"
import { generateCaseCode, isPrismaUniqueError } from "@/lib/case-code"
import { corsHeaders } from "@/lib/cors"
import { z } from "zod"
import { decidePediatricWrite } from "@/lib/pediatric-mode"
import { dashboardCaseCounts } from "@/lib/dashboard-case-counts"
import { evaluateCaseFinalization } from "@lospor/core/clinical-validation"
import { findCasesByPriority } from "@/lib/priority-case-list"
import { plannedProcedureAsChosen } from "@lospor/core/procedure-codes"
import { caseTheatreView } from "@lospor/core/operating-theatres"
import { operatingTheatresEnabled } from "@/lib/operating-theatres"
import { logCaseStaff } from "@/lib/case-staff-log"
import { caseSearchKeys } from "@/lib/case-search-keys"

const CORS = (req: NextRequest) => corsHeaders(req)

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: CORS(req) })
}

async function findIdempotentCase(userId: string, idempotencyKey: string) {
  return prisma.case.findFirst({
    where: { createdById: userId, clientDraftId: idempotencyKey },
    select: { id: true, caseCode: true, preop: { select: { updatedAt: true, syncRevision: true } } },
  })
}


export async function POST(req: NextRequest) {
  const user = await getAuthUser(req)
  const nurseRefusal = refuseIfNotAllowed(user, "CREATE_CASE")
  if (nurseRefusal) return nurseRefusal
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = user.id

  try {
    const body = await req.json()
    if (!body.preop) return NextResponse.json({ error: "preop required" }, { status: 400 })

    // Idempotency: mobile sends X-Idempotency-Key (= localDraftId) on case creation.
    // If we find an existing case with this key, return it without creating a duplicate.
    const idempotencyKey = req.headers.get("x-idempotency-key")
    if (idempotencyKey) {
      const existing = await findIdempotentCase(userId, idempotencyKey)
      if (existing) {
        return NextResponse.json({
          id: existing.id,
          caseCode: existing.caseCode,
          preopUpdatedAt: existing.preop?.updatedAt,
          preopRevision: existing.preop?.syncRevision,
        }, { status: 200 })
      }
    }

    // Lenient, exactly like PATCH. Creating a case is an autosave-style partial
    // write — the first draft save — and it used to be strict: one out-of-range
    // value (a height still being dragged past 12 cm) threw, the whole request
    // 400'd, and no case row was written at all. With no case id there was no
    // draft to return to, so leaving the screen destroyed the entire assessment.
    // Now the offending field is dropped and named, and everything else is kept.
    //
    // Finalising a case still uses a strict parse — that is where completeness
    // has to be enforced.
    const rejectedFields: RejectedField[] = []
    const takeRejected = (section: "preop" | "intraop" | "postop", rejected: RejectedField[]) => {
      // Prefix the section so one client mapper handles POST and PATCH alike.
      for (const r of rejected) rejectedFields.push({ ...r, path: `${section}.${r.path}` })
    }

    const preopParsed = parseLenient(preopSchema, body.preop)
    takeRejected("preop", preopParsed.rejected)
    const preop = preopParsed.value
    const clinicalMode = body.clinicalMode === "PEDIATRIC"
      ? "PEDIATRIC"
      : body.clinicalMode == null || body.clinicalMode === "ADULT"
        ? "ADULT"
        : null
    if (!clinicalMode) {
      return NextResponse.json({ error: "Invalid clinical mode" }, { status: 400 })
    }
    const pediatricDecision = decidePediatricWrite({
      clinicalMode,
      preop,
      clientVersion: req.headers.get("x-lospor-client-version"),
      enforceAgeDecision: true,
      allowIncompleteAge: true,
    })
    if (!pediatricDecision.allowed) {
      return NextResponse.json({
        error: pediatricDecision.code,
        ...pediatricDecision,
      }, { status: pediatricDecision.status })
    }
    const mappedPreop = { ...preop, clinicalMode: pediatricDecision.clinicalMode }

    let intraop: z.infer<typeof intraopSchema> | undefined
    if (body.intraop) {
      const p = parseLenient(intraopSchema, body.intraop)
      takeRejected("intraop", p.rejected)
      intraop = p.value
    }

    let postop: z.infer<typeof postopSchema> | undefined
    if (body.postop) {
      const p = parseLenient(postopSchema, body.postop)
      takeRejected("postop", p.rejected)
      postop = p.value
    }

    if (rejectedFields.length) {
      // Paths only — the values are clinical data and must not reach the logs.
      console.warn(`[POST /api/cases] rejected fields:`, rejectedFields.map(f => f.path).join(", "))
    }

    const piiError = checkClinicalPayloadPII({ preop, intraop, postop, notes: body.notes })
    if (piiError) {
      after(() => logAudit(userId, "PII_BLOCKED", "new", { field: piiError.field, reason: piiError.reason }))
      return NextResponse.json(piiErrorBody(piiError), { status: 400 })
    }

    // Finalize's whole gate, not postop's part of it. Postop completeness
    // alone let a case created with a complete postop but an empty
    // preoperative assessment -- or none at all -- open directly into
    // AWAITING_REVIEW, start the 30-minute closure countdown, and then be
    // refused by finalization for the preop and intraop it never had.
    //
    // Evaluated on the mapped payload rather than a DB round-trip because
    // there is no row yet: for a brand-new case the payload IS the record.
    // evaluateCaseReadiness covers the same ground for every later transition,
    // where a row does exist.
    const readyToClose = postop
      ? evaluateCaseFinalization({
          clinicalMode: pediatricDecision.clinicalMode,
          preop: mapPreop(mappedPreop),
          intraop: intraop ? mapIntraop(intraop) : null,
          postop: mapPostop(postop),
          preopVitals: await preopVitalsRequirement(prisma, populationForMode(pediatricDecision.clinicalMode)),
        }).valid
      : false
    const status = readyToClose ? "AWAITING_REVIEW" : intraop ? "IN_PROGRESS" : "DRAFT"
    // The rare direct-create-with-postop path is still a genuine transition
    // into AWAITING_REVIEW -- see the same anchor set in PATCH /cases/:id.
    const awaitingReviewAt = status === "AWAITING_REVIEW" ? new Date() : null

    // One-off catalogue and profile setup happens here, outside the case
    // transaction, so a first save never spends that transaction on it.
    await preparePreopProfile(prisma, userId)
    let caseRecord
    for (let attempt = 0; ; attempt++) {
      try {
        // Issued before the transaction (10.18.0): inside it, on a second connection, a few cases created at once
        // each held a connection and waited for another until all of them failed. A failed create skips a number;
        // the retry below then takes the next one.
        const caseCode = await generateCaseCode(userId, prisma)
        // The case and its preop answer rows are created together: answers
        // given before the case existed (a draft saved before its patient
        // number) are otherwise never written, and the next save -- which
        // sends only what changed -- would record them as unanswered.
        caseRecord = await prisma.$transaction(async tx => {
          const created = await tx.case.create({
            data: {
              clinicalMode: pediatricDecision.clinicalMode,
              clinicalRulesVersion: pediatricDecision.clinicalRulesVersion,
              userId,
              createdById: userId,
              status,
              awaitingReviewAt,
              institutionId: user.institutionId ?? null,
              caseCode,
              ...(idempotencyKey ? { clientDraftId: idempotencyKey } : {}),
              preop: { create: { ...mapPreop(mappedPreop), syncRevision: 1 } },
              ...(intraop ? { intraop: { create: { ...mapIntraop(intraop), syncRevision: 1 } } } : {}),
              ...(postop  ? { postop:  { create: { ...mapPostop(postop), syncRevision: 1 } } } : {}),
            },
            include: {
              preop: { select: { id: true, updatedAt: true, syncRevision: true } },
            },
          })
          await logCaseStaff(tx, [{ caseId: created.id, userId, kind: "DOCTOR", action: "JOINED", reason: "CREATED", byUserId: userId }])
          if (created.preop) {
            await savePreopAnswers(tx, {
              caseId: created.id,
              preopId: created.preop.id,
              actorId: userId,
              preop: mappedPreop as Record<string, unknown>,
              answers: (mappedPreop as Record<string, unknown>).preopAnswers as never,
              clinicalMode: pediatricDecision.clinicalMode,
            })
            await savePreopOrders(tx, {
              caseId: created.id,
              preopId: created.preop.id,
              actorId: userId,
              clinicalMode: pediatricDecision.clinicalMode,
              wardOrders: (mappedPreop as Record<string, unknown>).preopWardOrders as never,
              medicationInstructions: (mappedPreop as Record<string, unknown>).preopMedicationInstructions as never,
              premedicationOrders: (mappedPreop as Record<string, unknown>).preopPremedicationOrders as never,
            })
          }
          return created
        })
        break
      } catch (e: unknown) {
        if (idempotencyKey && isPrismaUniqueError(e, "clientDraftId")) {
          const existing = await findIdempotentCase(userId, idempotencyKey)
          if (existing) {
            return NextResponse.json({
              id: existing.id,
              caseCode: existing.caseCode,
              preopUpdatedAt: existing.preop?.updatedAt,
              preopRevision: existing.preop?.syncRevision,
            }, { status: 200 })
          }
        }
        // Concurrent requests can compute the same next caseCode — retry with a
        // freshly-generated one rather than failing the whole create.
        if (isPrismaUniqueError(e, "caseCode") && attempt < 4) continue
        throw e
      }
    }

    after(() => logAudit(userId, "CASE_CREATE", caseRecord.id))
    after(() => syncCaseRelationalLockedSafe(caseRecord.id, userId))
    return NextResponse.json({
      id: caseRecord.id,
      clinicalMode: pediatricDecision.clinicalMode,
      clinicalRulesVersion: pediatricDecision.clinicalRulesVersion,
      caseCode: caseRecord.caseCode,
      preopUpdatedAt: caseRecord.preop?.updatedAt,
      preopRevision: caseRecord.preop?.syncRevision,
      ...(rejectedFields.length ? { rejectedFields } : {}),
    }, { status: 201 })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    if (err instanceof PreopContractError) {
      const blockedKeys = preopContractBlockedKeys(err)
      if (!blockedKeys) return NextResponse.json({ error: err.code }, { status: 500 })
      return NextResponse.json({
        error: err.code, code: PREOP_ANSWER_REFUSED, reason: err.code,
        field: blockedKeys[0], blockedKeys, details: err.details,
      }, { status: 400 })
    }
    console.error(err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const url = new URL(req.url)
  // The dashboard's filters (10.0.0): by operating theatre ("none" for cases
  // without one) and by the anaesthesiologist the case is assigned to. Applied
  // here, so the counts and pages describe the filtered list.
  const theatreFilter = url.searchParams.get("theatre")?.slice(0, 64) || null
  const assigneeFilter = url.searchParams.get("assignee")?.slice(0, 64) || null
  const filters: Prisma.CaseWhereInput[] = [
    ...(theatreFilter ? [{ operatingTheatreId: theatreFilter === "none" ? null : theatreFilter }] : []),
    ...(assigneeFilter ? [{ userId: assigneeFilter }] : []),
  ]
  const where: Prisma.CaseWhereInput = filters.length ? { AND: [caseReadWhereForUser(user), ...filters] } : caseReadWhereForUser(user)

  // Item 28: Pagination — accept optional ?skip and ?take; cap take at 200 per request
  const skipRaw = Number(url.searchParams.get("skip") ?? "0")
  // Math.trunc, not just Math.max: a fractional skip/take (e.g. "1.5" from a
  // hand-built query string) is finite and would otherwise reach Prisma
  // unrounded, which rejects a non-integer skip/take with a 500.
  const skip = Number.isFinite(skipRaw) ? Math.trunc(Math.max(0, skipRaw)) : 0
  const takeRaw = Number(url.searchParams.get("take") ?? "50")
  // Number("abc") is NaN, and Math.min/max propagate it straight into Prisma,
  // which throws — a 500 from a malformed query string.
  const take = Number.isFinite(takeRaw) ? Math.trunc(Math.min(200, Math.max(1, takeRaw))) : 50

  const include = {
    preop:  { select: { diagnosis: true, plannedProcedure: true, diagnosesJson: true, proceduresJson: true, procedureUndetermined: true, ageYears: true, ageValue: true, ageUnit: true, sex: true, asaScore: true } },
    postop: { select: { disposition: true, aldreteTotal: true } },
    intraop: { select: { monthYear: true, durationMinutes: true, endTime: true, startedAt: true, startTime: true } },
    operatingTheatre: { select: { name: true } },
    user: { select: { name: true } },
    // 10.8.0: the case's anaesthesia nurses, for the dashboard row.
    nurses: { select: { userId: true, user: { select: { name: true } } }, orderBy: { assignedAt: "asc" as const } },
    transfers: {
      where: { status: "PENDING" as const },
      // toUserId lets a client tell "a handover addressed to me" apart from
      // "any pending handover on a case I can otherwise see" -- the same
      // distinction dashboardCaseCounts's `handovers` figure now makes.
      select: { id: true, toUserId: true },
      take: 1,
    },
  } satisfies Prisma.CaseInclude

  const [cases, total, counts, theatresOn] = await Promise.all([
    // Ordered by clinical urgency (AWAITING_REVIEW, IN_PROGRESS, DRAFT,
    // COMPLETE), not creation date or the status enum's own declared order --
    // see priority-case-list.ts. A dashboard capped at `take` rows must never
    // let the case closest to auto-closing scroll off the end behind a pile
    // of drafts or older finished cases.
    findCasesByPriority(where, include, skip, take),
    prisma.case.count({ where }),
    dashboardCaseCounts(where, user.id),
    operatingTheatresEnabled(prisma),
  ])

  return NextResponse.json({
    cases: cases.map(record => ({
      ...record,
      preop: record.preop && {
        ...record.preop,
        plannedProcedure: plannedProcedureAsChosen(record.preop),
        // What everyday names are searched by ("сливици"): the operation groups and the diagnosis codes, not the whole tags.
        ...caseSearchKeys(record.preop),
        diagnosesJson: undefined,
        proceduresJson: undefined,
      },
      operatingTheatre: undefined,
      // Off, a case shows no theatre, unless it kept one from its start.
      theatre: theatresOn || record.operatingTheatreName ? caseTheatreView(record) : null,
      capabilities: caseCapabilitiesForUser(user, record),
    })),
    total,
    skip,
    take,
    // True counts over the whole accessible set, not derived from the page
    // above: a dashboard stat tile must not read "50" for "today" just
    // because the page happened to be capped at 50.
    counts,
  })
}

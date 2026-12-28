import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import type { AuthUser } from "@/lib/access-control"
import { activeCaseLog } from "@/lib/case-events"
import { evaluateCaseReadiness } from "@/lib/case-finalization"
import { projectIntraopEvents } from "@lospor/core/intraop-engine"
import { parseLogEvents } from "@lospor/core/intraop-types"
import { caseTheatreName } from "@lospor/core/operating-theatres"
import { blockerKinds } from "@lospor/core/case-readiness"
import { procedureGroupOf } from "@lospor/core/procedure-codes"
import {
  aggregateIndicators,
  CASE_SUMMARY_VERSION,
  indicatorTrends,
  DEFAULT_INDICATOR_CONFIG,
  indicatorConfigKey,
  parseIndicatorConfig,
  summarizeCaseIndicators,
  type CaseIndicatorSummary,
  type IndicatorConfig,
  type IndicatorRow,
  type IndicatorsReport,
  type IndicatorTrends,
} from "@lospor/core/indicators"
import { calendarDayKey } from "@lospor/core/dashboard-date-scope"
import { procedureGroupNamesBg } from "@/lib/procedure-data"
import { serverCalendarZone } from "@/lib/deployment-capabilities"

/**
 * The unit indicators (10.0.0): aggregate figures over a department's cases,
 * open to every user in it. Each case's figures are worked out once and kept
 * (CaseIndicatorSummary) until the case or the thresholds change; a report
 * brings stale ones up to date, a batch at a time, then aggregates.
 *
 * Operational, not research: computed from the live record, never exported,
 * and no figure rests on fewer than five cases.
 */

type Db = PrismaClient | Prisma.TransactionClient

const POLICY_ID = "local"
/** Cases worked out per request; the rest follow on the next. */
export const REFRESH_BATCH = 200
/** The widest period one report covers. */
export const MAX_PERIOD_DAYS = 366

export async function readIndicatorConfig(db: Db): Promise<IndicatorConfig> {
  const row = await db.indicatorPolicy.findUnique({ where: { id: POLICY_ID } })
  return row ? parseIndicatorConfig(row.config) : DEFAULT_INDICATOR_CONFIG
}

/** Saves the thresholds and the names switch; values out of range fall back to the defaults. */
export async function saveIndicatorConfig(db: Db, value: unknown): Promise<IndicatorConfig> {
  const config = parseIndicatorConfig(value)
  await db.indicatorPolicy.upsert({
    where: { id: POLICY_ID },
    create: { id: POLICY_ID, config: config as unknown as Prisma.InputJsonValue },
    update: { config: config as unknown as Prisma.InputJsonValue },
  })
  return config
}

/** The cases a user's ward figures cover: their department, or their own cases without one. */
export function indicatorScope(user: Pick<AuthUser, "id" | "institutionId">): Prisma.CaseWhereInput {
  return user.institutionId ? { institutionId: user.institutionId } : { userId: user.id }
}

function ageInDays(preop: { ageValue: number | null; ageUnit: string | null; ageYears: number | null; ageApproxDays: number | null } | null): number | null {
  if (!preop) return null
  if (preop.ageApproxDays != null) return preop.ageApproxDays
  if (preop.ageValue != null && preop.ageUnit) {
    return preop.ageUnit === "DAYS" ? preop.ageValue : preop.ageUnit === "MONTHS" ? Math.round(preop.ageValue * 30.44) : Math.round(preop.ageValue * 365.25)
  }
  return preop.ageYears != null ? Math.round(preop.ageYears * 365.25 + 182) : null
}

/**
 * The procedure a case is grouped under: the first procedure done when it is
 * recorded (10.0.0), else the first planned; its group, as the apps show it,
 * not the exact operation that may follow it. A plan not yet known has no
 * group until the procedure done names one.
 */
export function procedureGroup(
  preop: { plannedProcedure: string | null; proceduresJson: unknown } | null,
  performedProceduresJson?: unknown,
): string | null {
  const firstOf = (list: unknown) => Array.isArray(list) ? list[0] as Record<string, unknown> | undefined : undefined
  for (const first of [firstOf(performedProceduresJson), firstOf(preop?.proceduresJson)]) {
    if (!first || typeof first !== "object") continue
    const group = procedureGroupOf(first) ?? (typeof first.label === "string" ? first.label.trim() : "")
    if (group) return group
  }
  return preop?.plannedProcedure?.split(";")[0]?.split(":")[0]?.trim() || null
}

/** Works out one case's figures from its record. Null for a case whose intraop has not started. */
export async function computeCaseSummary(db: Db, caseId: string, config: IndicatorConfig): Promise<CaseIndicatorSummary | null> {
  const record = await db.case.findUnique({
    where: { id: caseId },
    select: {
      status: true, clinicalMode: true, finalizedAt: true,
      preop: { select: { ageValue: true, ageUnit: true, ageYears: true, ageApproxDays: true, sex: true, weightKg: true, heightCm: true, asaScore: true, apfelScore: true, plannedProcedure: true, proceduresJson: true } },
      intraop: { select: { startedAt: true, endedAt: true, timezone: true, autoEndedAt: true, techniques: true, airwayDevice: true, airwayTools: true, cormackLehane: true } },
      postop: { select: { painScoreNRS: true, flaccTotal: true, nipsTotal: true, fpsrScore: true, ponv: true, paedScore: true, aldreteTotal: true, stewardTotal: true, temperatureCelsius: true, disposition: true, performedProceduresJson: true } },
      complications: { select: { label: true } },
    },
  })
  const startedAt = record?.intraop?.startedAt
  if (!record || !startedAt) return null
  const endedAt = record.intraop!.endedAt
  const timetable = projectIntraopEvents(parseLogEvents(await activeCaseLog(db, caseId)), {
    start: startedAt,
    endedAt,
    openThrough: new Date(),
  })
  const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
  const missing = record.status === "COMPLETE"
    ? []
    : blockerKinds((await evaluateCaseReadiness(db, caseId, record.clinicalMode)).issues)
  const preop = record.preop
  const postop = record.postop
  return summarizeCaseIndicators({
    status: record.status,
    clinicalMode: record.clinicalMode,
    startedAt,
    endedAt,
    timezone: record.intraop!.timezone,
    finalizedAt: record.finalizedAt,
    autoEndedAt: record.intraop!.autoEndedAt,
    ageDays: ageInDays(preop),
    sex: preop?.sex ?? null,
    weightKg: preop?.weightKg ?? null,
    heightCm: preop?.heightCm ?? null,
    asa: preop?.asaScore ?? null,
    apfel: preop?.apfelScore ?? null,
    procedure: procedureGroup(preop, postop?.performedProceduresJson),
    techniques: strings(record.intraop!.techniques),
    airwayDevice: record.intraop!.airwayDevice,
    airwayTools: strings(record.intraop!.airwayTools),
    cormackLehane: record.intraop!.cormackLehane,
    complications: record.complications.map(item => item.label),
    postop: postop ? {
      painNRS: postop.painScoreNRS, flaccTotal: postop.flaccTotal, nipsTotal: postop.nipsTotal, fpsrScore: postop.fpsrScore,
      ponv: postop.ponv, paedScore: postop.paedScore, aldreteTotal: postop.aldreteTotal, stewardTotal: postop.stewardTotal,
      temperature: postop.temperatureCelsius, disposition: postop.disposition,
    } : null,
    timetable,
    missing,
  }, config)
}

/** Which started cases a refresh looks at: a department or one clinician's own, in a period when given. */
export type SummaryScope = { institutionId?: string | null; userId?: string | null; from?: Date; to?: Date }

type StaleCase = { id: string; institutionId: string | null; startedAt: Date; clinicalRevision: number; eventRevision: number; relationalRevision: number; total: bigint }

/**
 * The started cases in scope whose stored figures are missing or out of date (another formula version, other
 * thresholds, or a case changed since), oldest change first, at most `limit`, with how many there are in all.
 * One query (10.10): it used to read every started case in the period with its summary and compare them here.
 */
async function staleCases(db: Db, scope: SummaryScope, key: string, limit: number): Promise<{ batch: StaleCase[]; total: number }> {
  const conditions = [Prisma.sql`i."startedAt" IS NOT NULL`]
  if (scope.institutionId) conditions.push(Prisma.sql`c."institutionId" = ${scope.institutionId}`)
  else if (scope.userId) conditions.push(Prisma.sql`c."userId" = ${scope.userId}`)
  if (scope.from) conditions.push(Prisma.sql`i."startedAt" >= ${scope.from}`)
  if (scope.to) conditions.push(Prisma.sql`i."startedAt" < ${scope.to}`)
  const rows = await db.$queryRaw<StaleCase[]>`
    SELECT c."id", c."institutionId", i."startedAt", c."clinicalRevision", c."eventRevision", c."relationalRevision",
           COUNT(*) OVER () AS "total"
    FROM "Case" c
    JOIN "IntraoperativeRecord" i ON i."caseId" = c."id"
    LEFT JOIN "CaseIndicatorSummary" s ON s."caseId" = c."id"
    WHERE ${Prisma.join(conditions, " AND ")}
      AND (s."caseId" IS NULL OR s."version" <> ${CASE_SUMMARY_VERSION} OR s."configKey" <> ${key}
        OR s."clinicalRevision" <> c."clinicalRevision" OR s."eventRevision" <> c."eventRevision"
        OR s."relationalRevision" <> c."relationalRevision")
    ORDER BY c."updatedAt" ASC, c."id" ASC
    LIMIT ${limit}`
  return { batch: rows, total: rows.length ? Number(rows[0].total) : 0 }
}

/**
 * Brings the figures of the started cases in scope up to date, oldest change first: at most `limit` of them, and
 * none begun once `deadline` (epoch ms) has passed. Returns how many it worked out and how many are still waiting.
 */
export async function refreshCaseSummaries(
  db: PrismaClient,
  scope: SummaryScope,
  config: IndicatorConfig,
  limit = REFRESH_BATCH,
  deadline = Number.POSITIVE_INFINITY,
): Promise<{ refreshed: number; pending: number }> {
  const key = indicatorConfigKey(config)
  const { batch, total } = await staleCases(db, scope, key, limit)
  let refreshed = 0
  for (const item of batch) {
    if (Date.now() >= deadline) break
    refreshed += 1
    const summary = await computeCaseSummary(db, item.id, config)
    if (!summary) continue
    const data = {
      institutionId: item.institutionId,
      startedAt: item.startedAt,
      clinicalRevision: item.clinicalRevision,
      eventRevision: item.eventRevision,
      relationalRevision: item.relationalRevision,
      configKey: key,
      version: CASE_SUMMARY_VERSION,
      payload: summary as unknown as Prisma.InputJsonValue,
      computedAt: new Date(),
    }
    await db.caseIndicatorSummary.upsert({ where: { caseId: item.id }, create: { caseId: item.id, ...data }, update: data })
  }
  return { refreshed, pending: total - refreshed }
}

/** The sweep's share of each five-minute run, so closing cases is never held up for long. */
export const SWEEP_BUDGET_MS = 20_000
const SWEEP_BATCH = 2_000

/**
 * Works out, in the background, the figures of every started case that changed or finished since (10.10; every
 * case, since the report also covers all time): on the appliance's five-minute sweep, so a report finds them ready instead of working them out while
 * the clinician waits. Within a time budget; what is left waits for the next run (or for a report that needs it).
 */
export async function sweepCaseSummaries(db: PrismaClient, budgetMs = SWEEP_BUDGET_MS): Promise<{ refreshed: number; pending: number }> {
  const config = await readIndicatorConfig(db)
  return refreshCaseSummaries(db, {}, config, SWEEP_BATCH, Date.now() + budgetMs)
}

export type IndicatorFilters = {
  from: Date
  to: Date
  theatreId?: string | null
  assigneeId?: string | null
  mode?: "ADULT" | "PEDIATRIC" | null
  procedure?: string | null
  asa?: string | null
  /** All time (10.10): every case ever recorded, and the month-by-month trends with it. */
  allTime?: boolean
}

export type IndicatorsResponse = {
  period: { from: string; to: string }
  pending: number
  config: IndicatorConfig
  filters: { theatres: { id: string; name: string }[]; anaesthesiologists: { id: string; name: string }[]; procedures: string[]; /** The operations' Bulgarian names, by the English one. */ procedureNamesBg: Record<string, string> }
  report: IndicatorsReport
  /** Only for all time. */
  trends?: IndicatorTrends
}

/**
 * The ward report for a user: their department's started cases in the period,
 * filtered. With colleagues' names off, the anaesthesiologist filter takes
 * only the user themself: choosing a named colleague would show that
 * colleague's figures by name.
 *
 * The filters' own choices come from the whole period, not the filtered rows:
 * with theatre A chosen, theatre B must still be offered.
 */
export async function wardIndicators(db: PrismaClient, user: Pick<AuthUser, "id" | "institutionId">, filters: IndicatorFilters): Promise<IndicatorsResponse> {
  const config = await readIndicatorConfig(db)
  const scope = indicatorScope(user)
  // Only the period's cases are brought up to date: a report never reads the rest.
  const { pending } = await refreshCaseSummaries(db, { institutionId: user.institutionId, userId: user.id, ...(filters.allTime ? {} : { from: filters.from, to: filters.to }) }, config)
  const assigneeId = filters.assigneeId && (config.namedClinicians || filters.assigneeId === user.id) ? filters.assigneeId : null
  const rows = await db.caseIndicatorSummary.findMany({
    where: { startedAt: { gte: filters.from, lt: filters.to }, case: scope },
    select: {
      caseId: true,
      payload: true,
      case: { select: { userId: true, operatingTheatreId: true, operatingTheatreName: true, operatingTheatre: { select: { name: true } } } },
    },
  })
  const all: IndicatorRow[] = rows.map(row => ({
    ...(row.payload as unknown as CaseIndicatorSummary),
    caseId: row.caseId,
    theatreId: row.case.operatingTheatreId,
    theatreName: caseTheatreName(row.case),
    assigneeId: row.case.userId,
  }))
  const procedures = [...new Set(all.map(row => row.procedure).filter((value): value is string => !!value))].sort()
  const groupNamesBg = procedureGroupNamesBg()
  const theatreWanted = filters.theatreId === "none" ? null : filters.theatreId
  const filtered = all.filter(row => (!filters.theatreId || row.theatreId === theatreWanted)
    && (!assigneeId || row.assigneeId === assigneeId)
    && (!filters.mode || row.mode === filters.mode)
    && (!filters.procedure || row.procedure === filters.procedure)
    && (!filters.asa || row.asa === filters.asa))

  // Procedures cancelled in the period (10.0.0), under the same filters.
  const cancelled = await db.case.findMany({
    where: {
      AND: [scope, {
        status: "CANCELLED",
        cancelledAt: { gte: filters.from, lt: filters.to },
        ...(filters.theatreId ? { operatingTheatreId: filters.theatreId === "none" ? null : filters.theatreId } : {}),
        ...(assigneeId ? { userId: assigneeId } : {}),
        ...(filters.mode ? { clinicalMode: filters.mode } : {}),
        ...(filters.asa ? { preop: { is: { asaScore: filters.asa as never } } } : {}),
      }],
    },
    select: { cancellationReason: true, cancelledAt: true, preop: { select: { plannedProcedure: true, proceduresJson: true } } },
  })
  // The procedure filter applies to them as to the rest (a cancelled case has only its plan).
  const cancelledShown = cancelled.filter(item => !filters.procedure || procedureGroup(item.preop) === filters.procedure)
  const cancellations = cancelledShown.map(item => item.cancellationReason ?? "OTHER")

  const assignees = [...new Set(all.map(row => row.assigneeId))]
  const users = await db.user.findMany({ where: { id: { in: assignees } }, select: { id: true, name: true } })
  const names = Object.fromEntries(users.map(item => [item.id, item.name]))
  const theatres = new Map<string, string>()
  for (const row of all) if (row.theatreId && row.theatreName) theatres.set(row.theatreId, row.theatreName)

  return {
    period: { from: filters.from.toISOString(), to: filters.to.toISOString() },
    pending,
    config,
    filters: {
      theatres: [...theatres.entries()].map(([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name)),
      anaesthesiologists: (config.namedClinicians ? users : users.filter(item => item.id === user.id)).map(item => ({ id: item.id, name: item.name })),
      procedures,
      procedureNamesBg: Object.fromEntries(procedures.flatMap(name => groupNamesBg[name] ? [[name, groupNamesBg[name]]] : [])),
    },
    report: aggregateIndicators(filtered, { config, viewerId: user.id, names, cancellations }),
    // The trends, under the same filters, month by month in the hospital's calendar (10.10).
    ...(filters.allTime ? {
      trends: indicatorTrends(filtered, {
        config,
        cancellations: cancelledShown.map(item => ({ reason: item.cancellationReason ?? "OTHER", day: calendarDayKey(item.cancelledAt ?? new Date(), serverCalendarZone()) })),
        through: calendarDayKey(new Date(), serverCalendarZone()).slice(0, 7),
      }),
    } : {}),
  }
}

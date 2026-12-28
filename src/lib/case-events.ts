import { Prisma } from "@/generated/prisma/client"
import { calculateFluidTotals, fluidTotalsPatch } from "@lospor/core/intraop-totals"
import { tciPatientFrom } from "@lospor/core/tci"
import { canonicalConcentrationUnit } from "@lospor/core/clinical-rule-vocabulary"
import {
  gasFractions,
  projectIntraopEvents,
  roundDownToIntraopColumn,
} from "@lospor/core/intraop-engine"
import {
  intraopCascadeDeleteIds,
  newIntraopTimelineIssues,
  type IntraopTimelineIssue,
} from "@lospor/core/intraop-commands"
import {
  legacyAirwayDeviceEntries,
  parseAirwayDeviceEntries,
} from "@lospor/core/airway-device-entries"
import { airwayRecordFields } from "@lospor/core/airway-smart"
import { mapIntraopUpdate } from "@/app/v1/cases/_mappers"
import { parseLogEvents } from "@lospor/core/intraop-types"
import type {
  LogEvent,
  LegacyKeyEvents,
} from "@/types/timetable"
import type { CaseEventInput } from "@/lib/case-event-schema"

// ─────────────────────────────────────────────────────────────────────────────
// Phase E: CaseEvent rows are the source of truth for the intraop chart.
//
// Writes go through here: each add/edit/delete becomes append-only versioned
// rows (nothing is ever hard-deleted — edits supersede, deletes tombstone), then
// the legacy IntraoperativeRecord.keyEvents blob is REBUILT from the live rows as
// a cache. Every existing reader (web/mobile chart, printout, OMOP export) keeps
// reading keyEvents unchanged — only the thing that fills it changed.
// ─────────────────────────────────────────────────────────────────────────────

// Clinical routes pass a transaction client. The structural fallback keeps pure
// projection tests and migration utilities decoupled from the full Prisma client.
type Tx = Prisma.TransactionClient | {
  caseEvent: Prisma.TransactionClient["caseEvent"]
  intraoperativeRecord: Prisma.TransactionClient["intraoperativeRecord"]
  preoperativeAssessment?: Prisma.TransactionClient["preoperativeAssessment"]
}

export type { LogEvent }

export const CASE_EVENT_SCHEMA_VERSION = "3.2.0"

function finiteNumberOrNull(value: unknown): number | null {
  if (value == null || value === "" || Number.isNaN(Number(value))) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Typed columns copied out of the immutable event JSON for audit/query use. */
export function caseEventDrugAuditColumns(event: Partial<CaseEventInput>) {
  const concentrationUnit = event.concentrationUnit == null
    ? null
    : canonicalConcentrationUnit(String(event.concentrationUnit))?.kind ?? null
  const formulation = event.formulation == null
    ? null
    : (["HYPOBARIC", "ISOBARIC", "HYPERBARIC"] as const).find(
        value => value === String(event.formulation).toUpperCase(),
      ) ?? null
  const rawBasis = event.calculationBasis == null
    ? null
    : String(event.calculationBasis).toUpperCase()
  const calculationBasis = rawBasis === "TBW_KG"
    ? "TBW"
    : (["FLAT", "NONE", "TBW", "IBW", "BSA_M2"] as const).find(
        value => value === rawBasis,
      ) ?? null
  const clinicalPresetScope = event.clinicalPresetScope == null
    ? null
    : (["PLATFORM", "INSTITUTION", "USER"] as const).find(
        value => value === String(event.clinicalPresetScope).toUpperCase(),
      ) ?? null
  const concentrationValue = finiteNumberOrNull(event.concentrationValue)
  const calculationWeightKg = finiteNumberOrNull(event.calculationWeightKg)
  const clinicalPresetVersion = finiteNumberOrNull(event.clinicalPresetVersion)
  const optionalText = (value: unknown) => typeof value === "string" && value.trim()
    ? value.trim()
    : null
  return {
    concentrationValue: concentrationValue != null && concentrationValue >= 0
      ? concentrationValue
      : null,
    concentrationUnit,
    formulation,
    calculationBasis,
    calculationWeightKg: calculationWeightKg != null && calculationWeightKg > 0
      ? calculationWeightKg
      : null,
    calculationMethod: optionalText(event.calculationMethod),
    clinicalRuleKey: optionalText(event.clinicalRuleKey),
    clinicalRuleVersion: optionalText(event.clinicalRuleVersion),
    clinicalRuleSourceIds: Array.isArray(event.clinicalRuleSourceIds)
      ? event.clinicalRuleSourceIds.filter(value => typeof value === "string")
      : undefined,
    clinicalPresetId: optionalText(event.clinicalPresetId),
    clinicalPresetVersion: clinicalPresetVersion != null
      && Number.isInteger(clinicalPresetVersion)
      && clinicalPresetVersion > 0
      ? clinicalPresetVersion
      : null,
    clinicalPresetScope,
  }
}

// ─── Projection (moved verbatim from the events route) ───────────────────────
/**
 * The stored chart: the log read at `asOf` (the write time) or at the case end
 * once ended. Column 0 is the five-minute row the start falls in, exactly as
 * both apps draw it -- the raw start put an event at 21:07 in a different
 * column on the print and in the export than on screen when the case began at
 * 21:03.
 */
export function projectTimetable(
  log: LogEvent[],
  start: Date,
  timing: { endedAt?: Date | null; asOf?: Date } = {},
) {
  const parsed = parseLogEvents(log.map((event, index) => ({
    ...event,
    id: event.id ?? `legacy-${index}`,
  })))
  return projectIntraopEvents(parsed, {
    start: roundDownToIntraopColumn(start),
    endedAt: timing.endedAt ?? null,
    openThrough: timing.asOf,
  })
}


/** `startedAt` is a real instant; legacy wall clocks are display-only. */
export type ChartAnchorSource = {
  startedAt?: Date | null
  startTime: Date | null
  createdAt: Date
}

/** The trusted instant represented by column zero, when one was persisted. */
export function chartAnchorFor(intraop: ChartAnchorSource | null): Date | null {
  return intraop?.startedAt ?? null
}

/** Fallback origin for legacy event logs that have no persisted start instant. */
function chartStartFrom(log: LogEvent[]): Date {
  const sorted = [...log].sort((a, b) => new Date(a.ts ?? 0).getTime() - new Date(b.ts ?? 0).getTime())
  return sorted[0]?.ts ? new Date(sorted[0].ts) : new Date()
}

export function resolveChartStart(
  intraop: ChartAnchorSource | null,
  log: LogEvent[],
): Date {
  return chartAnchorFor(intraop) ?? chartStartFrom(log)
}

// Stable, order-independent comparison so a resend of an unchanged event is a
// no-op (idempotent) while a genuine edit is detected as different.
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable)
  if (v && typeof v === "object") {
    return Object.keys(v).sort().reduce((acc, k) => { acc[k] = stable((v as Record<string, unknown>)[k]); return acc }, {} as Record<string, unknown>)
  }
  return v
}
export function sameContent(a: Record<string, unknown> | null | undefined, b: Record<string, unknown> | null | undefined): boolean {
  const sa: Record<string, unknown> = { ...(a ?? {}) }; const sb: Record<string, unknown> = { ...(b ?? {}) }
  delete sa.syncStatus; delete sb.syncStatus
  return JSON.stringify(stable(sa)) === JSON.stringify(stable(sb))
}

/** Exported for tests: the one place every stored case event passes through. */
export function buildRow(
  caseId: string,
  userId: string | null,
  ev: LogEvent,
  version: number,
  status: string,
  idempotencyKey: string,
  source: string,
) {
  // A drug event's dose has one shape, `dose` -- every real client sends it
  // that way. metadataJson below stores whatever is passed here verbatim,
  // and rebuildProjection reads FROM that verbatim record, not from the
  // `value` column further down. A drug event that arrives with `value`
  // instead (every other event kind on LogEvent uses `value`, so reaching
  // for the wrong field is an easy mistake for a server-side writer with no
  // client form to catch it first) would otherwise store and reproject
  // doseless, silently. Normalize it here, at the one place every drug
  // event this route stores passes through, rather than trusting every
  // future writer to remember the difference.
  if (ev.type === "drug" && !ev.dose && ev.value) {
    ev = { ...ev, dose: ev.value }
  }
  // The resolved drug concept rides along on the event the caller passes in.
  // It is not part of LogEvent, which lives in @lospor/core and describes what
  // a client sends; this is server-resolved provenance, so it is widened here
  // rather than pushed into the shared clinical type.
  const audited = ev as LogEvent & Partial<CaseEventInput> & {
    standardConceptId?: number | null
    mappingStatus?: string | null
  }
  const fluidVolume = audited.administeredVolumeMl ?? audited.bagVolumeMl ?? ev.volume
  // A shock (10.1.0) keeps its energy in value/unit and says in its label
  // whether it was synchronised, so the export reads them from the row.
  const isShock = ev.type === "defibrillation"
  const primary = ev.dose ?? ev.value ?? ev.rate ?? fluidVolume ?? (isShock ? ev.energyJ : undefined)
  // Typed vital columns (only for vital events) so vitals are queryable as columns.
  const isVital = ev.type === "vital"
  const isGas = ev.type === "gas_start" || ev.type === "gas_change"
  const isAgent = ev.type === "agent_start"
  const isClinicalEvent = ev.type === "clinical_event" || ev.type === "event"
  const numI = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Math.round(Number(v)))
  const numF = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v))
  const gas = isGas ? gasFractions(ev.carrierGas, ev.fio2) : null
  return {
    caseId,
    userId,
    logicalId:      ev.id ?? idempotencyKey,
    version,
    status,
    type:           ev.type ?? "unknown",
    timestamp:      ev.ts && !Number.isNaN(new Date(ev.ts).getTime()) ? new Date(ev.ts) : new Date(),
    label:          isShock ? (ev.synchronized ? "Cardioversion" : "Defibrillation") : (ev.label ?? ev.name ?? null) as string | null,
    value:          primary != null ? String(primary) : null,
    unit:           ev.unit ?? (isShock ? "J" : null),
    systolic:       isVital ? numI(ev.systolic)  : null,
    diastolic:      isVital ? numI(ev.diastolic) : null,
    heartRate:      isVital ? numI(ev.heartRate) : null,
    spO2:           isVital ? numF(ev.spO2)      : null,
    etco2:          isVital ? numF(ev.etco2)     : null,
    temp:           isVital ? numF(ev.temp)      : null,
    // numF, not numI: a train-of-four ratio is a fraction, and it and the BIS
    // both read 0 legitimately -- numF returns null only for an absent or
    // unparseable value, so a charted 0 survives as 0.
    bis:            isVital ? numF(ev.bis)      : null,
    tofRatio:       isVital ? numF(ev.tofRatio) : null,
    cvp:            isVital ? numF(ev.cvp)      : null,
    ibpSystolic:    isVital ? numI(ev.ibpSystolic)  : null,
    ibpDiastolic:   isVital ? numI(ev.ibpDiastolic) : null,
    ibpMap:         isVital ? numI(ev.ibpMap)       : null,
    nibpMap:        isVital ? numI(ev.nibpMap)      : null,
    fgfLitersPerMin: isGas ? numF(ev.fgf) : null,
    carrierGas:      isGas ? ev.carrierGas ?? null : null,
    fio2Percent:     gas?.fio2 ?? null,
    fiAirPercent:    gas?.fiAir ?? null,
    fiN2OPercent:    gas?.fiN2O ?? null,
    metadataJson:   ev as object,
    source,
    sourceVersion:   "case-events-v1",
    schemaVersion:   CASE_EVENT_SCHEMA_VERSION,
    idempotencyKey,
    atcCode:        ev.atcCode ?? null,
    drugId:         ev.drugId ?? null,
    inn:            ev.inn ?? null,
    drugRoute:      ev.drugRoute ?? null,
    // Resolved by the caller before the row is written, so the export reads a
    // stored concept instead of looking one up per drug on every run. Absent
    // for non-drug events and for callers that do not resolve, where the schema
    // default (SOURCE_ONLY, no concept) is the honest answer.
    ...(audited.standardConceptId == null ? {} : { standardConceptId: audited.standardConceptId }),
    ...(audited.mappingStatus == null ? {} : { mappingStatus: audited.mappingStatus as never }),
    ...caseEventDrugAuditColumns(audited),
    infId:          ev.infId ?? null,
    fluidId:        ev.fluidId ?? null,
    rate:           ev.rate != null ? String(ev.rate) : null,
    concentration:  ev.concentration ?? null,
    volume:         fluidVolume != null ? String(fluidVolume) : null,
    fluidCategory:  ev.category ?? null,
    agentPercent:   isAgent ? numF(ev.value) : null,
    clinicalEventCode: isClinicalEvent ? ev.value ?? null : null,
  }
}

function hasProjectedSnapshot(keyEvents: LegacyKeyEvents): boolean {
  return [
    keyEvents.vitals,
    keyEvents.drugs,
    keyEvents.infusions,
    keyEvents.fluids,
    keyEvents.agents,
    keyEvents.gasSettings,
    keyEvents.positions,
    keyEvents.phases,
    keyEvents.clinicalEvents,
  ].some(value => Array.isArray(value) && value.length > 0)
}

export function shouldPreserveUnanchoredSnapshot(
  startedAt: Date | null | undefined,
  keyEvents: LegacyKeyEvents,
): boolean {
  return !startedAt &&
    (keyEvents.legacyUnanchored === true ||
      ((!Array.isArray(keyEvents.log) || keyEvents.log.length === 0) &&
        hasProjectedSnapshot(keyEvents)))
}

// If a case has no CaseEvent rows yet but its keyEvents carries a log (written
// before the event-sourced path), seed rows from that log so the rebuild has a
// complete picture. A legacy snapshot with no log is never turned back into
// events (1.4.9): a reconstructed log invents times, so such a chart is kept
// as it was stored (see shouldPreserveUnanchoredSnapshot) and not rewritten.
export async function ensureBackfilled(tx: Tx, caseId: string): Promise<void> {
  const count = await tx.caseEvent.count({ where: { caseId } })
  if (count > 0) return

  const intra = await tx.intraoperativeRecord.findUnique({ where: { caseId }, select: { keyEvents: true } })
  const keyEvents = (intra?.keyEvents as LegacyKeyEvents | null) ?? {}
  const log: LogEvent[] = Array.isArray(keyEvents.log) ? keyEvents.log : []

  for (const ev of log) {
    if (!ev?.id) continue
    // "backfill", not inferSource(ev.id) — these rows were never actually
    // submitted by either app, so attributing them to "mobile" by default
    // (inferSource's fallback) would be misleading for audit purposes.
    await tx.caseEvent.create({
      data: buildRow(caseId, null, ev, 1, "active", `${caseId}:${ev.id}`, "backfill"),
    })
  }
}

// Map of logicalId → { active row (or null), max version seen }.
async function indexRows(tx: Tx, caseId: string) {
  const rows = await tx.caseEvent.findMany({
    where:   { caseId },
    orderBy: { version: "desc" },
    select:  { id: true, logicalId: true, version: true, status: true, metadataJson: true },
  })
  const active = new Map<string, { id: string; metadataJson: LogEvent }>()
  const maxVer = new Map<string, number>()
  for (const r of rows) {
    if (!maxVer.has(r.logicalId)) maxVer.set(r.logicalId, r.version)
    if (r.status === "active" && !active.has(r.logicalId)) active.set(r.logicalId, { id: r.id, metadataJson: r.metadataJson as LogEvent })
  }
  return { active, maxVer }
}

// Add a single event. Returns true if a new active row was written, false if it
// was a no-op duplicate (idempotent retry).
/**
 * When a change was made, from the device's X-LOSPOR-Made-At (9.13.0), set
 * from its server-corrected clock. Absent or unreadable: now. Never later
 * than a little past now, so a device clock far ahead cannot make its change
 * outrank every later one.
 */
export function madeAtFrom(header: string | null, now = new Date()): Date {
  const parsed = header ? Date.parse(header) : NaN
  if (!Number.isFinite(parsed)) return now
  return new Date(Math.min(parsed, now.getTime() + 2 * 60_000))
}

/**
 * A vital row an app filled in by itself (10.19.2). When a later change to that row exists, the copy is simply not needed:
 * the answer is "nothing added", never a refusal. With a case open on two screens both fill the same five minutes, and
 * the second showed "Not saved" in red over a row that was saved.
 */
export const isAutomaticVital = (event: { type?: unknown; autoFilled?: unknown }): boolean => event.type === "vital" && event.autoFilled === true

/**
 * True when the event's latest change -- an edit or its deletion -- was made
 * after `madeAt` (9.13.0). The last change made wins across devices: an
 * older edit arriving late is refused instead of undoing a newer one, and an
 * edit made before a deletion cannot bring the entry back. Rows from before
 * 9.13.0 carry no time and never refuse.
 */
export async function laterChangeMade(tx: Tx, caseId: string, logicalId: string, madeAt: Date): Promise<boolean> {
  const latest = await tx.caseEvent.findFirst({
    where: { caseId, logicalId },
    orderBy: { version: "desc" },
    select: { madeAt: true },
  })
  return latest?.madeAt != null && latest.madeAt.getTime() > madeAt.getTime()
}

export async function addEvent(tx: Tx, caseId: string, userId: string, ev: LogEvent, source: string, madeAt: Date = new Date()): Promise<boolean> {
  await ensureBackfilled(tx, caseId)
  const logicalId = ev.id!
  const { active, maxVer } = await indexRows(tx, caseId)
  const cur = active.get(logicalId)

  if (cur) {
    if (sameContent(cur.metadataJson, ev)) return false      // idempotent retry
    await tx.caseEvent.update({ where: { id: cur.id }, data: { status: "superseded" } })
    const version = (maxVer.get(logicalId) ?? 1) + 1
    await tx.caseEvent.create({ data: { ...buildRow(caseId, userId, ev, version, "active", `${caseId}:${logicalId}:v${version}`, source), madeAt } })
    return true
  }

  const prev = maxVer.get(logicalId)
  const version = prev ? prev + 1 : 1
  const key = version === 1 ? `${caseId}:${logicalId}` : `${caseId}:${logicalId}:v${version}`
  await tx.caseEvent.create({ data: { ...buildRow(caseId, userId, ev, version, "active", key, source), madeAt } })
  return true
}

/** The live event log of a case: the active row of every logical event. */
export async function activeCaseLog(tx: Tx, caseId: string): Promise<LogEvent[]> {
  const rows = await tx.caseEvent.findMany({
    where:  { caseId, status: "active" },
    select: { logicalId: true, version: true, metadataJson: true },
  })
  const latest = new Map<string, { version: number; ev: LogEvent }>()
  for (const row of rows) {
    const current = latest.get(row.logicalId)
    if (!current || row.version > current.version) latest.set(row.logicalId, { version: row.version, ev: row.metadataJson as LogEvent })
  }
  return [...latest.entries()].map(([logicalId, entry]) => ({ ...entry.ev, id: entry.ev.id ?? logicalId }))
}

/**
 * The entries deleted from a case, as they were, each with the minute it was deleted (11.0). The printed
 * record keeps them on the sheet, struck through. An entry deleted before 9.13.0 has no deletion minute.
 * Of a logical event only its latest version counts, and one that is active again is not listed.
 *
 * Two small reads rather than one large one: the deleted rows (usually none, and the only ones whose JSON
 * is needed), then the version numbers, without the JSON, of the active rows that share their ids. A case
 * of hundreds of events no longer ships every event's JSON to learn which few were deleted.
 */
export async function deletedCaseLog(tx: Tx, caseId: string): Promise<Array<LogEvent & { deletedAt?: string }>> {
  const deleted = await tx.caseEvent.findMany({
    where:  { caseId, status: "deleted" },
    select: { logicalId: true, version: true, metadataJson: true, madeAt: true },
  })
  if (deleted.length === 0) return []
  const latestDeleted = new Map<string, (typeof deleted)[number]>()
  for (const row of deleted) {
    const current = latestDeleted.get(row.logicalId)
    if (!current || row.version > current.version) latestDeleted.set(row.logicalId, row)
  }
  const active = await tx.caseEvent.findMany({
    where:  { caseId, status: "active", logicalId: { in: [...latestDeleted.keys()] } },
    select: { logicalId: true, version: true },
  })
  const latestActive = new Map<string, number>()
  for (const row of active) latestActive.set(row.logicalId, Math.max(row.version, latestActive.get(row.logicalId) ?? 0))
  return [...latestDeleted.values()]
    .filter(row => row.version > (latestActive.get(row.logicalId) ?? 0) && row.metadataJson && typeof row.metadataJson === "object")
    .map(row => ({ ...(row.metadataJson as unknown as LogEvent), id: (row.metadataJson as unknown as LogEvent).id ?? row.logicalId, ...(row.madeAt ? { deletedAt: row.madeAt.toISOString() } : {}) }))
}

/**
 * The Core timeline rules, applied on the server to the log a write would
 * produce (1.4.9): a stop before its start, a change or stop of something not
 * running, a stop before a later change, a vital in the future. Only issues
 * the write introduces count, so an older record stays editable. A two-minute
 * allowance keeps a device clock slightly ahead from refusing a vital.
 */
/**
 * The timeline rules a write would newly break. With the case start (10.9.0), an entry more than one chart column (five
 * minutes) before it is refused as BEFORE_CASE_START: the chart starts at the start rounded down to five minutes, so an entry
 * in the first column may be a few minutes earlier than the start itself, and is not refused for it. The time compared is the
 * entry's full instant, date included, so an entry at 00:10 in a case started at 20:00 is the next day and is never before it.
 */
export function timelineIssuesFor(
  current: LogEvent[],
  next: LogEvent[],
  now = new Date(),
  startedAt: Date | string | null | undefined = null,
): IntraopTimelineIssue[] {
  const parse = (log: LogEvent[]) => parseLogEvents(log)
  const startMs = startedAt == null ? NaN : new Date(startedAt).getTime()
  return newIntraopTimelineIssues(parse(current), parse(next), {
    now: new Date(now.getTime() + 2 * 60_000),
    ...(Number.isFinite(startMs) ? { startedAt: new Date(startMs - BEFORE_START_GRACE_MS) } : {}),
  })
}

/** One chart column: an entry this much before the start is still in the chart's first column. */
export const BEFORE_START_GRACE_MS = 5 * 60_000

/** The ids a delete takes with it: a start takes its changes and its stop. */
export function cascadeDeleteIds(log: LogEvent[], logicalId: string): string[] {
  const ids = intraopCascadeDeleteIds(parseLogEvents(log), logicalId)
  return ids.length > 0 ? ids : [logicalId]
}

/** Tombstone one logical event. Repeating the same delete is a safe no-op. */
export async function deleteEvent(tx: Tx, caseId: string, logicalId: string, madeAt: Date = new Date()): Promise<boolean> {
  await ensureBackfilled(tx, caseId)
  const { active } = await indexRows(tx, caseId)
  const current = active.get(logicalId)
  if (!current) return false
  // The row now records when it was deleted, which a later edit must beat.
  await tx.caseEvent.update({ where: { id: current.id }, data: { status: "deleted", madeAt } })
  return true
}

/**
 * Atomically claim the section revision before a multi-statement event write.
 * A crashed request may leave a harmless revision gap, but another writer
 * cannot rebuild the timetable from an older event snapshot.
 */
export async function reserveIntraopRevision(
  tx: Tx,
  caseId: string,
  expectedRevision: number,
): Promise<boolean> {
  const result = await tx.intraoperativeRecord.updateMany({
    where: { caseId, syncRevision: expectedRevision },
    data: { syncRevision: { increment: 1 } },
  })
  return result.count === 1
}

// Rebuild the keyEvents cache from the live (active) rows. This is what the
// chart, printout and exports read.
/**
 * Deterministic projection ordering: timestamp, then version, then logicalId.
 * Exported for tests — the projection (chart, protocol PDF, OMOP export) must
 * be identical across rebuilds regardless of DB row return order.
 */
export function sortLogDeterministic<T extends { version: number; logicalId: string; ev: LogEvent }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => {
    const tsDiff = new Date(a.ev.ts ?? 0).getTime() - new Date(b.ev.ts ?? 0).getTime()
    if (tsDiff !== 0) return tsDiff
    if (a.version !== b.version) return a.version - b.version
    return a.logicalId < b.logicalId ? -1 : a.logicalId > b.logicalId ? 1 : 0
  })
}

export async function rebuildProjection(
  tx: Tx,
  caseId: string,
  options: { revisionAlreadyReserved?: boolean; deletedEvents?: readonly LogEvent[] } = {},
): Promise<void> {
  const rows = await tx.caseEvent.findMany({
    where:   { caseId, status: "active" },
    select:  { logicalId: true, version: true, metadataJson: true },
  })
  // At most one active row per logicalId by construction; keep the latest just in case.
  const byLogical = new Map<string, { version: number; logicalId: string; ev: LogEvent }>()
  for (const r of rows) {
    const prev = byLogical.get(r.logicalId)
    if (!prev || r.version > prev.version) byLogical.set(r.logicalId, { version: r.version, logicalId: r.logicalId, ev: r.metadataJson as LogEvent })
  }
  // Deterministic order: ts, then version, then logicalId. findMany has no
  // orderBy, so without the tie-breaks equal-ts events (e.g. two writers of
  // the same vitals column) would land in DB return order and the projected
  // value could flip between rebuilds.
  const log = sortLogDeterministic([...byLogical.values()]).map(entry => ({
    ...entry.ev,
    id: entry.ev.id ?? entry.logicalId,
    sequence: entry.version,
  }))

  // Column 0 is the entered start time, not the first thing that got charted.
  // Using the earliest event meant the stored projection disagreed with what the
  // web client drew locally, and the difference only became visible when another
  // device opened the case — the "timetable starts at the wrong time on reopen"
  // report. Fall back to the earliest event only when no start time exists.
  const intraopRec = await tx.intraoperativeRecord.findUnique({
    where:  { caseId },
    select: {
      startedAt: true,
      endedAt: true,
      startTime: true,
      createdAt: true,
      keyEvents: true,
      crystalloidsMl: true,
      colloidsMl: true,
      bloodMl: true,
      infusionsMl: true,
      airwayDeviceEntries: true,
      airwayDevices: true,
      airwayDevice: true,
      airwayTools: true,
      airwayNotApplicable: true,
      vascularAccesses: true,
    },
  })
  const existingKeyEvents = (intraopRec?.keyEvents as LegacyKeyEvents | null) ?? {}
  const preserveUnanchored = shouldPreserveUnanchoredSnapshot(
    intraopRec?.startedAt,
    existingKeyEvents,
  )
  const start = resolveChartStart(intraopRec, log)
  const projected = preserveUnanchored
    ? existingKeyEvents
    : projectTimetable(log, start, { endedAt: intraopRec?.endedAt ?? null, asOf: new Date() })

  // The projected shape is a real, JSON-serializable plain object — optional
  // fields just don't structurally match Prisma's InputJsonValue (which
  // disallows `undefined`), hence the cast rather than a real mismatch.
  const keyEvents = {
    ...projected,
    log,
    ...(preserveUnanchored ? { legacyUnanchored: true } : {}),
  } as unknown as Prisma.InputJsonValue
  // Fluid totals are derived from the fluid events, so they are computed here
  // (the single source of truth) rather than PATCHed separately by each client
  // — the case-PATCH mapper no longer accepts them. Same core function both
  // apps used, so values are identical to before, just server-authoritative.
  // Drug infusions count in the balance by their recorded pump rates (2026-10-18).
  // A target-controlled infusion counts by its model, which needs the patient (2026-10-18).
  const preop = tx.preoperativeAssessment ? await tx.preoperativeAssessment.findUnique({
    where: { caseId },
    select: { ageYears: true, ageValue: true, ageUnit: true, weightKg: true, heightCm: true, sex: true },
  }) : null
  const fluidTotals = fluidTotalsPatch(calculateFluidTotals(projected.fluids, projected.infusions, new Date(), preop ? tciPatientFrom(preop) : null, projected.fluidTotals))
  const structuredPatch = options.deletedEvents?.length
    ? structuredPatchAfterEventDeletion(intraopRec as unknown as Record<string, unknown>, options.deletedEvents)
    : null
  const structuredMapped = structuredPatch ? mapIntraopUpdate(structuredPatch) : {}
  const projectionUnchanged = !!intraopRec
    && structuredPatch == null
    && sameContent(
      intraopRec.keyEvents as Record<string, unknown>,
      keyEvents as unknown as Record<string, unknown>,
    )
    && intraopRec.crystalloidsMl === fluidTotals.crystalloidsMl
    && intraopRec.colloidsMl === fluidTotals.colloidsMl
    && intraopRec.bloodMl === fluidTotals.bloodMl
    && intraopRec.infusionsMl === fluidTotals.infusionsMl
  if (projectionUnchanged) return

  await tx.intraoperativeRecord.upsert({
    where:  { caseId },
    update: {
      keyEvents,
      ...fluidTotals,
      ...structuredMapped,
      ...(options.revisionAlreadyReserved ? {} : { syncRevision: { increment: 1 } }),
    },
    // No start time: logging an event does not mean the clinician has told us
    // when the case began. This used to plant a midnight sentinel, which — being
    // a truthy Date — read downstream as a genuine 00:00 start and locked the
    // form with no way back.
    create: {
      caseId,
      startTime: null,
      keyEvents,
      ...fluidTotals,
      ...structuredMapped,
      syncRevision: 1,
    },
  })
}

/**
 * A CaseEvent is the source of truth for the timeline, but airway and vascular
 * panels also keep a materialized JSON projection for fast section reads. A
 * tombstone used to rebuild only keyEvents, leaving a deleted CVC/ETT in that
 * projection until another section save happened. Reconcile only records that
 * carry the deleted event's source id; arrival/legacy records without one are
 * deliberately left alone.
 */
export function structuredPatchAfterEventDeletion(
  current: Record<string, unknown>,
  deletedEvents: readonly LogEvent[],
): Record<string, unknown> | null {
  if (deletedEvents.length === 0) return null
  const deletedIds = new Set(deletedEvents.map(event => event.id).filter((id): id is string => typeof id === "string" && id.length > 0))
  const deletedDevices = new Set<string>()
  for (const event of deletedEvents) {
    const patch = event.intraopPatch
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) continue
    const device = (patch as Record<string, unknown>).airwayEventDevice
    if (typeof device === "string" && device) deletedDevices.add(device)
  }

  const patch: Record<string, unknown> = {}
  const canonicalEntries = parseAirwayDeviceEntries(current.airwayDeviceEntries)
  const legacyEntries = canonicalEntries.length === 0 ? legacyAirwayDeviceEntries(current) : []
  const existingEntries = canonicalEntries.length > 0 ? canonicalEntries : legacyEntries
  if (existingEntries.length > 0) {
    const nextEntries = existingEntries.filter(entry => !entry.sourceEventId || !deletedIds.has(entry.sourceEventId))
    if (nextEntries.length !== existingEntries.length) {
      const currentTools = Array.isArray(current.airwayTools)
        ? current.airwayTools.filter((value): value is string => typeof value === "string")
        : []
      Object.assign(patch, airwayRecordFields(nextEntries, currentTools))
    } else if (deletedDevices.size > 0 && canonicalEntries.length === 0) {
      const nextLegacyEntries = existingEntries.filter(entry => !deletedDevices.has(entry.device))
      if (nextLegacyEntries.length !== existingEntries.length) {
        const currentTools = Array.isArray(current.airwayTools)
          ? current.airwayTools.filter((value): value is string => typeof value === "string")
          : []
        Object.assign(patch, airwayRecordFields(nextLegacyEntries, currentTools))
      }
    }
  }

  const accesses = Array.isArray(current.vascularAccesses) ? current.vascularAccesses : []
  if (accesses.length > 0) {
    const nextAccesses = accesses.filter(value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return true
      const sourceEventId = (value as Record<string, unknown>).sourceEventId
      return typeof sourceEventId !== "string" || !deletedIds.has(sourceEventId)
    })
    if (nextAccesses.length !== accesses.length) patch.vascularAccesses = nextAccesses
  }
  return Object.keys(patch).length > 0 ? patch : null
}

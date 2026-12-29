import { intraopAtcCode, intraopFluidConcept } from "@lospor/core/catalog"
import { vocabularyForSystem } from "@lospor/core/code-systems"
import { isExactProcedure, procedureGroupOf, PROCEDURE_GROUP_SYSTEM } from "@lospor/core/procedure-codes"
import { parsePremedicationEntries, type PremedicationPhase } from "@lospor/core/premedication"
import { namedDrugConcept } from "@/lib/omop-mapper/concepts"
import { ALLERGEN_CONCEPTS, ALLERGEN_VOCABULARY, allergenOf } from "@/lib/omop-mapper/allergens"
import { getLabSeverity, parseLabValue } from "@lospor/core/labs"
import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { normalizeAtcCode } from "@/lib/atc"
import { COMBINATION_SOURCE_VOCABULARY, combinationKey } from "@/lib/medication-combination"
import { withLockedCaseTransaction } from "@/lib/clinical-transaction"

// Mirror the JSON clinical arrays into queryable research rows.
//
// Reads from the AUTHORITATIVE JSON columns and reconciles child rows
// (delete + re-insert per section). Powers both live dual-write (called
// best-effort after case create/update) and the one-off backfill.
//
// SAFETY: called best-effort (caught) AFTER the main write commits.
// A failure here can NEVER roll back or block a clinical save.
// JSON stays the source of truth. Takes db as a parameter so backfill
// scripts can reuse without importing server-only modules.

type Db = PrismaClient | Prisma.TransactionClient
// JSON columns are untyped by definition — items are read defensively via
// optional chaining throughout this file, so Record<string, unknown> carries
// the same runtime behavior as `any` did, just without silencing real typos.
type JsonItem = Record<string, unknown>
const arr = (v: unknown): JsonItem[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string | null => (v == null ? null : String(v))
/** An instant from JSON, or null when absent or not a date. */
const instantOrNull = (v: unknown): Date | null => {
  if (typeof v !== "string") return null
  const parsed = new Date(v)
  return Number.isFinite(parsed.getTime()) ? parsed : null
}
const SYNC_SOURCE = "relational-sync"
const SYNC_SOURCE_VERSION = "research-grade-v1"

// The mirror and the summary a clinician reads must agree about what counts as
// a number, so both use Core's parser. parseFloat read until the string
// stopped making sense and kept what it had: "5.2 (H)" became 5.2 and a
// European "5,8" became 5, and that invented figure then took an abnormal flag
// and reached the export with nothing recording that it had ever been text.
const flt = parseLabValue

// A malformed or absent takenAt must resolve to null, not to "now" or the
// unparsed string — a fabricated draw time is worse than an absent one, and
// this column already exists specifically to distinguish "not recorded" from
// a real instant.
const isoDate = (v: unknown): Date | null => {
  if (typeof v !== "string" || !v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

type MappingStatus = "MAPPED" | "MANUALLY_CURATED" | "REJECTED" | "SOURCE_ONLY" | "UNMAPPED"
type ConceptInfo = {
  sourceVocabulary: string | null
  sourceCode: string | null
  standardConceptId: number | null
  mappingStatus: MappingStatus
}

/** A source code OMOP decomposes into several concepts: conditions, and drug combinations. */
const multiConceptIds = new Map<string, number[]>()

let conceptCache: Map<string, ConceptInfo> | null = null

function conceptKey(domain: string, sourceVocabulary: string, sourceCode: string) {
  return `${domain}|${sourceVocabulary}|${sourceCode}`.toUpperCase()
}

async function getConceptMap(db: Db) {
  if (conceptCache) return conceptCache
  const rows = await db.conceptMap.findMany({
    where: { active: true },
    select: { domain: true, sourceVocabulary: true, sourceCode: true, standardConceptId: true, standardConceptIds: true, mappingStatus: true },
  })
  multiConceptIds.clear()
  for (const r of rows) {
    if ((r.domain === "condition" || r.domain === "drug") && r.standardConceptIds?.length) {
      multiConceptIds.set(conceptKey(r.domain, r.sourceVocabulary, r.sourceCode), r.standardConceptIds)
    }
  }
  conceptCache = new Map(rows.map(r => [conceptKey(r.domain, r.sourceVocabulary, r.sourceCode), {
    sourceVocabulary: r.sourceVocabulary,
    sourceCode: r.sourceCode,
    standardConceptId: r.standardConceptId,
    mappingStatus: r.mappingStatus as MappingStatus,
  }]))
  return conceptCache
}

function concept(
  concepts: Map<string, ConceptInfo>,
  domain: string,
  sourceVocabulary: string | null | undefined,
  sourceCode: string | null | undefined,
): ConceptInfo {
  if (!sourceVocabulary || !sourceCode) {
    return { sourceVocabulary: null, sourceCode: null, standardConceptId: null, mappingStatus: "UNMAPPED" }
  }
  const found = concepts.get(conceptKey(domain, sourceVocabulary, sourceCode))
  if (!found) {
    return { sourceVocabulary, sourceCode, standardConceptId: null, mappingStatus: "SOURCE_ONLY" }
  }
  // A rejected mapping keeps its row so the rejection is remembered and the
  // same candidate is not proposed again, but the concept it names must never
  // be applied -- that is the whole point of having rejected it. The source
  // vocabulary and code still travel, so the row stays searchable.
  if (found.mappingStatus === "REJECTED") {
    return { ...found, standardConceptId: null }
  }
  return found
}

/**
 * A condition's concept, with every id when OMOP decomposes its code.
 *
 * Kept to the two condition tables, which are the only ones with the column.
 */
function conditionConcept(
  concepts: Map<string, ConceptInfo>,
  sourceVocabulary: string | null | undefined,
  sourceCode: string | null | undefined,
): ConceptInfo & { standardConceptIds: number[] } {
  const found = concept(concepts, "condition", sourceVocabulary, sourceCode)
  const ids = sourceVocabulary && sourceCode && found.mappingStatus !== "REJECTED"
    ? multiConceptIds.get(conceptKey("condition", sourceVocabulary, sourceCode)) ?? []
    : []
  return { ...found, standardConceptIds: ids }
}

/**
 * Resolve a drug's standard concept the same way preop medications do.
 *
 * Exported so the intraoperative event writer resolves through this exact
 * path rather than a second copy of it. A drug given during a case and the
 * same drug listed preoperatively must not map differently depending on which
 * screen recorded it.
 *
 * ATC first, then INN, then the raw label — mirroring medicationRows above.
 */
export async function resolveDrugConcept(
  db: Db,
  atcCode: string | null | undefined,
  inn: string | null | undefined,
  label: string | null | undefined,
): Promise<{ standardConceptId: number | null; mappingStatus: MappingStatus }> {
  const named = namedDrugConcept(label)
  if (named) return { standardConceptId: named, mappingStatus: "MANUALLY_CURATED" }
  const concepts = await getConceptMap(db)
  const mapped = atcCode
    ? concept(concepts, "drug", "ATC", atcCode)
    : concept(concepts, "drug", inn ? "INN" : "LOSPOR_DRUG_RAW", inn ?? label)
  return { standardConceptId: mapped.standardConceptId, mappingStatus: mapped.mappingStatus }
}

/**
 * The event kinds the OMOP export turns into drug_exposure rows.
 *
 * All four are administrations of a substance to a patient, so all four need a
 * concept. Only `drug` was ever resolved, which is why a sevoflurane
 * maintenance and a litre of Hartmann's exported unmapped even after the bolus
 * beside them stopped doing so.
 */
export const DRUG_EXPOSURE_EVENT_TYPES = [
  "drug",
  "infusion_start",
  "fluid_start",
  "agent_start",
] as const

type MutableEvent = Record<string, unknown>

const asString = (value: unknown): string | null => typeof value === "string" && value ? value : null

/**
 * Resolve and stamp the standard concept on every drug-exposure event in a
 * batch, in place.
 *
 * Written once and called from all three write paths — the single-event POST,
 * the whole-log PUT, and the case PATCH that reconciles a client's timetable —
 * because a drug recorded through one of them and the same drug recorded
 * through another must not end up mapped differently. The concept is stored on
 * the row rather than looked up at export time, so exporting a case twice
 * produces the same file.
 *
 * When the event carries no ATC code the catalog is asked for one by name.
 * That is a lookup, not a guess: an unrecognised name yields nothing and the
 * row stays uncoded. A code found this way is written onto the event as well,
 * so the export's drug_source_value carries it and a later re-resolution can
 * use it directly.
 *
 * A fluid is looked up in the hand-checked fluid table first. Its ATC code is
 * shared -- saline, Hartmann's and Plasma-Lyte are all B05BB01 -- so only the
 * name and strength say which clinical drug the bag was. A blood product gets
 * its product concept here; the export writes it as a device with its
 * transfusion.
 */
export async function resolveDrugExposureConcepts(db: Db, events: MutableEvent[]): Promise<void> {
  const kinds = new Set<string>(DRUG_EXPOSURE_EVENT_TYPES)
  for (const event of events) {
    if (!event || !kinds.has(String(event.type))) continue
    // The event schema is deliberately permissive, so these arrive as unknown.
    // Narrow rather than assert: a non-string here would resolve against a
    // nonsense key and quietly return no concept.
    const label = asString(event.name) ?? asString(event.label)
    const atcCode = asString(event.atcCode) ?? intraopAtcCode(label) ?? null
    const fluid = event.type === "fluid_start"
      ? intraopFluidConcept({ name: label, concentration: asString(event.concentration), category: asString(event.category) })
      : undefined
    const resolved = fluid
      ? { standardConceptId: fluid.conceptId, mappingStatus: "MANUALLY_CURATED" as const }
      : await resolveDrugConcept(db, atcCode, asString(event.inn), label)
    Object.assign(event, {
      ...(atcCode && !asString(event.atcCode) ? { atcCode } : {}),
      standardConceptId: resolved.standardConceptId,
      mappingStatus: resolved.mappingStatus,
    })
  }
}

// LabLoinc cache (loaded once per process, tiny table)
let loincCache: Map<string, { loincCode: string; unitCanon: string; referenceLow: number | null; referenceHigh: number | null }> | null = null

async function getLoincMap(db: Db) {
  if (loincCache) return loincCache
  const rows = await db.labLoinc.findMany()
  loincCache = new Map(rows.map(r => [r.name, {
    loincCode:    r.loincCode,
    unitCanon:    r.unitCanon,
    referenceLow:  r.referenceLow,
    referenceHigh: r.referenceHigh,
  }]))
  return loincCache
}

/**
 * How far out of range a result is.
 *
 * Delegates to Core so the flag stored here and the one a client computes for a
 * summary row are the same judgement. They were the same rule written twice,
 * which is how a screen ends up calling a potassium critical while the export
 * calls it high.
 */
/**
 * The range a result was actually read against.
 *
 * What the laboratory supplied wins over the bundled catalogue. The
 * catalogue is a general adult reference; the supplied one is this
 * laboratory's, for this assay, on this analyser, and where the two differ
 * the supplied one is the one the result means something against. A
 * paediatric haemoglobin read against an adult range is the ordinary case,
 * not an exotic one.
 *
 * Taken as a whole rather than field by field: a low from one range and a
 * high from another is a range that was never anybody's.
 */
type LoincRange = { referenceLow: number | null; referenceHigh: number | null }

function effectiveRange(row: JsonItem, loinc: LoincRange | undefined) {
  const suppliedLow = flt(row?.refLow)
  const suppliedHigh = flt(row?.refHigh)
  const supplied = suppliedLow != null || suppliedHigh != null

  return {
    referenceLow: supplied ? suppliedLow : loinc?.referenceLow ?? null,
    referenceHigh: supplied ? suppliedHigh : loinc?.referenceHigh ?? null,
    // Critical thresholds are only ever the laboratory's. Nothing in the
    // bundled catalogue states one, and deriving them arithmetically from a
    // reference range is what produced a sodium of 130 reading as critical.
    criticalLow: flt(row?.criticalLow),
    criticalHigh: flt(row?.criticalHigh),
  }
}

/**
 * Delegates to Core so the flag stored here and the one a client computes for
 * a summary row are the same judgement -- they were the same rule written
 * twice, which is how a screen ends up calling a potassium critical while the
 * export calls it high.
 */
function computeAbnormalFlag(
  value: number | null,
  range: ReturnType<typeof effectiveRange>,
): string | null {
  if (value == null) return null
  return getLabSeverity(
    { name: "", unit: "" },
    value,
    {
      ...(range.referenceLow != null ? { refLow: range.referenceLow } : {}),
      ...(range.referenceHigh != null ? { refHigh: range.referenceHigh } : {}),
      ...(range.criticalLow != null ? { criticalLow: range.criticalLow } : {}),
      ...(range.criticalHigh != null ? { criticalHigh: range.criticalHigh } : {}),
    },
  )
}

function diagnosisRows(preopId: string, caseId: string, json: unknown, concepts: Map<string, ConceptInfo>) {
  return arr(json).map((d: JsonItem, i: number) => ({
    preopId, caseId,
    code:   str(d?.sub ?? d?.code),
    label:  String(d?.label ?? d?.code ?? d?.sub ?? "(unspecified)"),
    labelEn: str(d?.labelEn),
    labelBg: str(d?.labelBg),
    system: str(d?.system),
    // The system the code came from decides what it means, and a hospital may
    // send SNOMED where our own forms send ICD-10. Absent means our forms, so
    // ICD-10 stands; unrecognised is passed through and simply will not match,
    // which is safer than looking a code up in a vocabulary it never came from.
    ...conditionConcept(concepts, vocabularyForSystem(str(d?.system), "ICD10"), str(d?.sub ?? d?.code)),
    source: SYNC_SOURCE,
    // Clinical provenance (who/what recorded this item) is a different fact
    // from `source` above, which is sync-audit metadata hard-coded to
    // "relational-sync" for every row this function writes — it says this
    // table is a mirror, not who entered the diagnosis. Kept as a separate
    // column rather than repurposing `source` so neither meaning is lost.
    clinicalSource: str(d?.source),
    sourceVersion: SYNC_SOURCE_VERSION,
    ordinal: i,
  }))
}

/**
 * What a stored procedure is coded as.
 *
 * An exact operation is its ICD-10-PCS code, a standard OMOP procedure concept.
 * A group chosen on its own is the group, under LOSPOR's group vocabulary: it
 * names no operation, so it takes no procedure concept. Anything older keeps
 * the reading it always had.
 */
function procedureSource(p: JsonItem): { vocabulary: string; code: string | null; group: string | null } {
  if (isExactProcedure(p)) return { vocabulary: "ICD10PCS", code: str(p.code), group: procedureGroupOf(p) }
  if (p?.system === PROCEDURE_GROUP_SYSTEM) {
    const group = procedureGroupOf(p)
    return { vocabulary: PROCEDURE_GROUP_SYSTEM, code: group, group }
  }
  // An imported code names the vocabulary it belongs to ("KSMP"), which the
  // hospital's own address cannot be trusted to say, and the group it was
  // crosswalked to.
  const declared = str(p?.sourceVocabulary)
  if (declared && str(p?.code)) return { vocabulary: declared, code: str(p.code), group: procedureGroupOf(p) }
  return { vocabulary: str(p?.domain) ?? "LOSPOR_PROCEDURE", code: str(p?.sub ?? p?.code), group: str(p?.group) }
}

function procedureRows(preopId: string, caseId: string, json: unknown, concepts: Map<string, ConceptInfo>) {
  return arr(json).map((p: JsonItem, i: number) => {
    const source = procedureSource(p)
    return {
    preopId, caseId,
    code:        source.code,
    group:       source.group,
    domain:      str(p?.domain),
    description: str(p?.description ?? p?.label),
    ...concept(concepts, "procedure", source.vocabulary, source.code),
    source: SYNC_SOURCE,
    // See diagnosisRows: `source` is sync-audit metadata, not who/what
    // recorded the item, so clinical provenance gets its own column.
    clinicalSource: str(p?.source),
    sourceVersion: SYNC_SOURCE_VERSION,
    ordinal: i,
    }
  })
}

/** The procedure done (10.0.0), coded the same way as the planned procedures. */
function performedProcedureRows(postopId: string, caseId: string, json: unknown, concepts: Map<string, ConceptInfo>) {
  return procedureRows("", caseId, json, concepts).map(({ preopId: _preopId, ...row }) => ({ postopId, ...row }))
}

function comorbidityRows(preopId: string, caseId: string, json: unknown, concepts: Map<string, ConceptInfo>) {
  return arr(json).map((c: JsonItem, i: number) => {
    const rawCode = str(c?.sub ?? c?.code)
    // icd10Code: use sub/code if it looks like an ICD-10 code (letter + digits)
    const icd10Code = rawCode && /^[A-Za-z]\d/.test(rawCode) ? rawCode.toUpperCase() : null
    return {
      preopId, caseId,
      label:    String(c?.label ?? c?.sub ?? c?.code ?? "(unspecified)"),
      labelEn:  str(c?.labelEn),
      labelBg:  str(c?.labelBg),
      code:     rawCode,
      icd10Code,
      system:   str(c?.system),
      // Same reasoning as diagnosisRows above.
      ...conditionConcept(concepts, vocabularyForSystem(str(c?.system), "ICD10"), icd10Code ?? rawCode),
      source: SYNC_SOURCE,
      // See diagnosisRows: `source` is sync-audit metadata, not who/what
      // recorded the item, so clinical provenance gets its own column.
      clinicalSource: str(c?.source),
      sourceVersion: SYNC_SOURCE_VERSION,
      ordinal: i,
    }
  }).filter(r => r.label !== "(unspecified)" || r.code)
}

/**
 * Labs from either record that can hold them.
 *
 * `parent` says which one, and only that id is set -- a result belongs to the
 * preoperative snapshot or to a draw during the case, never to both. Everything
 * downstream (LOINC lookup, reference ranges, abnormal flag, concept mapping)
 * is identical for the two, which is exactly why they share one table and one
 * function rather than a parallel copy that would drift.
 */
async function labRowsWithLoinc(
  parent: { section: "preop"; preopId: string } | { section: "intraop"; intraopId: string },
  caseId: string, json: unknown,
  loincMap: Map<string, { loincCode: string; unitCanon: string; referenceLow: number | null; referenceHigh: number | null }>,
  concepts: Map<string, ConceptInfo>,
) {
  const parentIds = parent.section === "preop"
    ? { preopId: parent.preopId, intraopId: null }
    : { preopId: null, intraopId: parent.intraopId }
  return arr(json)
    .filter((l: JsonItem) => l && l.test != null)
    .map((l: JsonItem, i: number) => {
      const loinc = loincMap.get(String(l.test))
      const hasImportedLoinc = Object.prototype.hasOwnProperty.call(l, "loincCode")
      const loincCode = hasImportedLoinc ? str(l.loincCode) : loinc?.loincCode ?? null
      const sourceVocabulary = str(l.sourceVocabulary)
      const sourceCode = str(l.sourceCode)
      const unitCanon = l.unconverted === true ? null : loinc?.unitCanon ?? null
      const valueNum = flt(l?.value)
      // The laboratory's own range where it stated one; the catalogue only as
      // a fallback. A flag computed against a range the result was not read
      // against is how the clinician's summary and the research export end up
      // disagreeing about the same number.
      const range = effectiveRange(l, loinc)
      const abnormalFlag = computeAbnormalFlag(valueNum, range)
      return {
        section: parent.section, ...parentIds, caseId,
        test:         String(l.test),
        value:        str(l?.value),
        valueNum,
        unit:         str(l?.unit),
        unitCanon,
        loincCode,
        referenceLow:  range.referenceLow,
        referenceHigh: range.referenceHigh,
        criticalLow:   range.criticalLow,
        criticalHigh:  range.criticalHigh,
        abnormalFlag,
        takenAt:      isoDate(l?.takenAt),
        source:       str(l?.source) ?? "manual",
        ...concept(
          concepts,
          "measurement",
          sourceVocabulary && sourceCode ? sourceVocabulary : loincCode ? "LOINC" : null,
          sourceVocabulary && sourceCode ? sourceCode : loincCode,
        ),
        sourceVersion: SYNC_SOURCE_VERSION,
        ordinal: i,
      }
    })
}

function parseDrugList(raw: unknown): unknown {
  if (Array.isArray(raw)) return raw
  if (typeof raw !== "string" || !raw.trim()) return []
  const trimmed = raw.trim()
  if (trimmed.startsWith("[")) {
    try { return JSON.parse(trimmed) } catch { return [] }
  }
  return trimmed
    .split(/[,\n]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(s => ({ label: s }))
}

/**
 * A home medication's concept: a combination product by its ATC code and
 * ingredients first (9.13.3), since the ATC code's own "Maps to" names only one
 * ingredient of some combinations; then the ATC code; then INN or label. The
 * row keeps the ATC code as its source either way, so drug_source_value still
 * reads "ATC:<code> - <name>".
 */
export function medicationConcept(
  concepts: Map<string, ConceptInfo>,
  atc: string | null | undefined,
  inn: string | null | undefined,
  label: string | null | undefined,
): ConceptInfo & { standardConceptIds: number[] } {
  const key = combinationKey(atc, inn)
  const combination = key ? concepts.get(conceptKey("drug", COMBINATION_SOURCE_VOCABULARY, key)) : undefined
  if (atc && key && combination && combination.mappingStatus !== "REJECTED") {
    return {
      ...combination,
      sourceVocabulary: "ATC",
      sourceCode: atc,
      standardConceptIds: multiConceptIds.get(conceptKey("drug", COMBINATION_SOURCE_VOCABULARY, key)) ?? [],
    }
  }
  const mapped = atc
    ? concept(concepts, "drug", "ATC", atc)
    : concept(concepts, "drug", inn ? "INN" : "LOSPOR_DRUG_RAW", inn ?? label)
  return { ...mapped, standardConceptIds: [] }
}

/** A common allergen's own code beside its name, the same in either language, and the concept it stands for. */
function allergenConcept(code: string): ConceptInfo & { standardConceptIds: number[] } {
  const { finding, substance } = ALLERGEN_CONCEPTS[code]
  return { sourceVocabulary: ALLERGEN_VOCABULARY, sourceCode: code, standardConceptId: substance || finding, mappingStatus: "MANUALLY_CURATED", standardConceptIds: [] }
}

function medicationRows(preopId: string, caseId: string, json: unknown, kind: "CURRENT" | "ALLERGY", concepts: Map<string, ConceptInfo>) {
  return arr(json)
    .filter((m: JsonItem) => m && (m.label || m.name || m.inn))
    .map((m: JsonItem, i: number) => {
      const rawAtc = str(m.atc ?? m.atcCode)
      const atc = normalizeAtcCode(rawAtc)
      const inn = str(m.inn)
      const nameRaw = String(m.label ?? m.name ?? m.inn ?? "")
      const allergen = kind === "ALLERGY" ? allergenOf({ nameRaw, inn, atcCode: rawAtc }) : undefined
      const mapped = allergen ? allergenConcept(allergen.code) : medicationConcept(concepts, atc, inn, str(m.label ?? m.name))
      return {
        preopId, caseId,
        kind,
        nameRaw,
        inn,
        atcCode:   atc ?? rawAtc,
        dose:      str(m.dose),
        route:     str(m.route),
        frequency: str(m.frequency),
        ...mapped,
        source: SYNC_SOURCE,
        // See diagnosisRows: `source` is sync-audit metadata, not who/what
        // recorded the item, so clinical provenance gets its own column.
        clinicalSource: str(m.source),
        sourceVersion: SYNC_SOURCE_VERSION,
        ordinal: i,
      }
    })
}

function vascularRows(intraopId: string, caseId: string, json: unknown, concepts: Map<string, ConceptInfo>) {
  return arr(json).map((v: JsonItem, i: number) => ({
    intraopId, caseId,
    site:      str(v?.site),
    siteLabel: str(v?.siteLabel),
    size:      str(v?.size),
    sizeUnit:  str(v?.sizeUnit),
    depthCm:   str(v?.depthCm),
    lumens:    str(v?.lumens),
    preexisting: v?.preexisting === true,
    // 10.2.0: a failed line stays, marked with the time.
    failed: v?.failed === true,
    failedAt: instantOrNull(v?.failedAt),
    insertedAt: instantOrNull(v?.insertedAt),
    ...concept(concepts, "procedure", "LOSPOR_VASCULAR_ACCESS", str(v?.site)),
    source: SYNC_SOURCE,
    sourceVersion: SYNC_SOURCE_VERSION,
    ordinal: i,
  }))
}

function complicationRows(caseId: string, section: "intraop" | "postop", raw: unknown, concepts: Map<string, ConceptInfo>) {
  if (typeof raw !== "string" || !raw.trim()) return []
  const parts = raw.split(";").map(s => s.trim()).filter(Boolean)
  if (parts.length === 0) return []
  return parts.map((part, i) => {
    const dash = part.includes("—") ? "—" : part.includes(" - ") ? " - " : null
    const [labelRaw, noteRaw] = dash ? part.split(dash, 2).map(s => s.trim()) : [part, null]
    const label = labelRaw || "Unspecified complication"
    return {
      caseId,
      section,
      label,
      note: noteRaw ? noteRaw.slice(0, 500) : null,
      source: SYNC_SOURCE,
      ...concept(concepts, "observation", "LOSPOR_COMPLICATION", label),
      sourceVersion: SYNC_SOURCE_VERSION,
      ordinal: i,
    }
  })
}

/**
 * Timed complications (10.1.0): one row per complication event, with its time,
 * its end for an episode, and the event it came from. Mapped exactly as the
 * old text items are, through the curated LOSPOR_COMPLICATION concepts.
 */
function timedComplicationRows(
  caseId: string,
  events: { logicalId: string; metadataJson: unknown }[],
  concepts: Map<string, ConceptInfo>,
  ordinalFrom: number,
) {
  const timed = events
    .map(row => ({ id: row.logicalId, ev: row.metadataJson as { ts?: string; endTs?: string; label?: string; suggestion?: string } }))
    .filter(item => typeof item.ev?.label === "string" && item.ev.label.trim() && item.ev.ts && Number.isFinite(Date.parse(item.ev.ts)))
    .sort((a, b) => Date.parse(a.ev.ts!) - Date.parse(b.ev.ts!))
  return timed.map((item, i) => ({
    caseId,
    section: "intraop",
    label: item.ev.label!.trim().slice(0, 200),
    note: null,
    timestamp: new Date(item.ev.ts!),
    endTimestamp: item.ev.endTs && Number.isFinite(Date.parse(item.ev.endTs)) ? new Date(item.ev.endTs) : null,
    eventId: item.id,
    suggestion: typeof item.ev.suggestion === "string" ? item.ev.suggestion.slice(0, 240) : null,
    source: SYNC_SOURCE,
    ...concept(concepts, "observation", "LOSPOR_COMPLICATION", item.ev.label!.trim()),
    sourceVersion: SYNC_SOURCE_VERSION,
    ordinal: ordinalFrom + i,
  }))
}

/** The active version of each complication event in a case. */
async function activeComplicationEvents(db: Db, caseId: string) {
  const rows = await db.caseEvent.findMany({
    where: { caseId, status: "active", type: "complication" },
    select: { logicalId: true, version: true, metadataJson: true },
  })
  const latest = new Map<string, { logicalId: string; version: number; metadataJson: unknown }>()
  for (const row of rows) {
    const current = latest.get(row.logicalId)
    if (!current || row.version > current.version) latest.set(row.logicalId, row)
  }
  return [...latest.values()]
}

/**
 * A phase's premedication as coded drugs.
 *
 * Each entry reads back into the catalogue drug, its ATC code, dose, unit and
 * route (@lospor/core/premedication), so the drug maps through ATC to its
 * standard concept exactly as an intraoperative dose does. It used to be looked
 * up as the whole line of text ("Midazolam 7.5 mg PO"), which matched nothing,
 * and every premedication exported concept 0. An entry naming no catalogue drug
 * keeps its text and stays uncoded.
 */
function premedRows(intraopId: string, caseId: string, phase: PremedicationPhase, raw: unknown, concepts: Map<string, ConceptInfo>) {
  if (typeof raw !== "string" || !raw.trim()) return []
  return parsePremedicationEntries(raw, phase).map((item, i) => ({
    intraopId,
    caseId,
    phase: item.phase,
    nameRaw: item.entry,
    inn: item.drug,
    atcCode: item.atcCode,
    dose: item.dose != null && item.unit ? `${item.dose} ${item.unit}` : null,
    route: item.route,
    ...(item.atcCode
      ? concept(concepts, "drug", "ATC", item.atcCode)
      : concept(concepts, "drug", "LOSPOR_DRUG_RAW", item.drug ?? item.entry)),
    ...(namedDrugConcept(item.drug) ? { standardConceptId: namedDrugConcept(item.drug), mappingStatus: "MANUALLY_CURATED" as const } : {}),
    source: SYNC_SOURCE,
    sourceVersion: SYNC_SOURCE_VERSION,
    ordinal: i,
  }))
}

function selectionRows(caseId: string, section: string, category: string, json: unknown, concepts: Map<string, ConceptInfo>) {
  return arr(json)
    .map((v: JsonItem | string) => (typeof v === "string" ? v : v?.value ?? v?.label))
    .filter((v: unknown): v is string => typeof v === "string" && v.length > 0)
    .map((value: string, i: number) => ({
      caseId, section, category, value,
      ...concept(concepts, "observation", "LOSPOR_OPTION", `${category}:${value}`),
      source: SYNC_SOURCE,
      sourceVersion: SYNC_SOURCE_VERSION,
      ordinal: i,
    }))
}

function booleanSelectionRows(caseId: string, section: string, category: string, values: Record<string, boolean | null | undefined>, concepts: Map<string, ConceptInfo>) {
  return Object.entries(values)
    .filter(([, enabled]) => enabled === true)
    .map(([value], ordinal) => ({
      caseId, section, category, value,
      ...concept(concepts, "observation", "LOSPOR_OPTION", `${category}:${value}`),
      source: SYNC_SOURCE,
      sourceVersion: SYNC_SOURCE_VERSION,
      ordinal,
    }))
}

function presence(v: unknown): "PRESENT" | "ABSENT" | "UNKNOWN" | "NOT_APPLICABLE" | "NOT_DOCUMENTED" {
  if (v === true) return "PRESENT"
  if (v === false) return "ABSENT"
  if (Array.isArray(v)) return v.length > 0 ? "PRESENT" : "NOT_DOCUMENTED"
  if (typeof v === "string") {
    const value = v.trim().toLowerCase()
    if (value === "not-applicable") return "NOT_APPLICABLE"
    if (value === "unknown") return "UNKNOWN"
    return value ? "PRESENT" : "NOT_DOCUMENTED"
  }
  return v == null ? "NOT_DOCUMENTED" : "PRESENT"
}

function fieldStatus(caseId: string, section: string, fieldKey: string, value: unknown) {
  return {
    caseId,
    section,
    fieldKey,
    presence: presence(value),
    source: SYNC_SOURCE,
    sourceVersion: SYNC_SOURCE_VERSION,
  }
}

export async function syncCaseRelational(db: Db, caseId: string): Promise<void> {
  const caseRecord = await db.case.findUnique({
    where: { id: caseId },
    select: { status: true, clinicalMode: true, clinicalRulesVersion: true },
  })
  if (!caseRecord) return

  const preop = await db.preoperativeAssessment.findUnique({
    where: { caseId },
    select: {
      id: true,
      ageYears: true, ageValue: true, ageUnit: true, ageApproxDays: true,
      sex: true, heightCm: true, weightKg: true,
      bmi: true, bodySurfaceAreaM2: true, bloodType: true, rhFactor: true,
      diagnosesJson: true, proceduresJson: true, procedureUndetermined: true, comorbidities: true, labResults: true,
      currentMedications: true, allergies: true, allergyDetails: true, latexAllergy: true,
      familyAnesthesiaProblems: true, familyAnesthesiaDetails: true,
      unexplainedAnaesthesiaComplications: true, malignantHyperthermiaHistory: true,
      dentalProsthetics: true, looseTeeth: true,
      smoking: true, substanceAbuse: true, bpSystolic: true, bpDiastolic: true, heartRate: true, spO2: true,
      temperature: true, respiratoryRate: true, bpUnobtainable: true, heartRateUnobtainable: true,
      spO2Unobtainable: true, temperatureUnobtainable: true, respiratoryRateUnobtainable: true,
      mallampati: true, mouthOpeningCm: true, thyromental: true, neckMobility: true, upperLipBiteTest: true,
      retrognathia: true, prominentIncisors: true, facialHair: true, difficultAirwayHistory: true,
      anticipatedDifficultAirway: true,
      difficultAirwayNotes: true, cormackLehane: true, airwayUnobtainable: true, asaScore: true,
      elective: true, emergencySurgery: true, highRiskSurgery: true, rcriIschemicHeart: true, rcriCHF: true,
      rcriCVD: true, rcriInsulinDM: true, rcriCreatinine: true, rcriScore: true, gutaScore: true,
      apfelScore: true, apfelPONVHistory: true, apfelPostopOpioids: true, stopBangScore: true,
      stopbangSnoring: true, stopbangTired: true, stopbangObserved: true, stopbangBP: true, stopbangNeck: true,
      povocScore: true, povocRiskPercent: true, coldsApplicable: true, coldsScore: true,
      coldsCurrentSymptoms: true, coldsOnset: true, coldsLungDisease: true,
      coldsAirwayDevice: true, coldsSurgery: true, pediatricFasting: true,
      adultFasting: true, fastingIntake: true, fastingIntakeUnknown: true,
      teamNotes: true, physicalExamReport: true, notes: true, aiOptIn: true,
    },
  })
  const intraop = await db.intraoperativeRecord.findUnique({
    where: { caseId },
    select: {
      id: true, startedAt: true, endedAt: true, startTime: true, endTime: true, durationMinutes: true, monthYear: true,
      vascularAccesses: true, positions: true, techniques: true, airwayTools: true, airwayDevices: true, ventilationModes: true,
      airwayDevice: true, airwayNotes: true, cormackLehane: true, peepCmH2O: true, ippv: true, jetVentilation: true, fob: true,
      presentsIntubated: true, airwayNotApplicable: true,
      premedicationEvening: true, premedicationMorning: true, drugsAdministered: true,
      crystalloidsMl: true, colloidsMl: true, bloodMl: true, infusionsMl: true, bloodProductsNote: true, urineMl: true, bloodLossMl: true,
      timeSeriesData: true, keyEvents: true, labResults: true, complications: true,
      neuroMonitor: true, paCatheter: true, tee: true, bis: true, entropyMonitor: true,
      ecg: true, spO2Monitor: true, nbpMonitor: true, etco2Monitor: true, tempMonitor: true, invasiveBP: true, cvpMonitor: true,
      nirsMonitor: true, evokedPotentials: true, tofMonitor: true, urinaryCatheter: true, stomachTube: true,
    },
  })
  const postop = await db.postoperativeRecord.findUnique({
    where: { caseId },
    select: {
      id: true, aldreteActivity: true, aldreteRespiration: true, aldreteCirculation: true, aldreteConsciousness: true,
      aldreteSpO2: true, aldreteTotal: true, recoveryBpSystolic: true, recoveryBpDiastolic: true,
      stewardConsciousness: true, stewardAirway: true, stewardMovement: true, stewardTotal: true,
      flaccFace: true, flaccLegs: true, flaccActivity: true, flaccCry: true, flaccConsolability: true, flaccTotal: true, fpsrScore: true, nipsFacialExpression: true, nipsCry: true, nipsBreathing: true, nipsArms: true, nipsLegs: true, nipsArousal: true, nipsTotal: true, paedEyeContact: true, paedPurposeful: true, paedAware: true, paedRestless: true, paedInconsolable: true,
      recoveryHeartRate: true, recoverySpO2: true, temperatureCelsius: true, painScoreNRS: true,
      pediatricPainScale: true, pediatricPainScore: true, paedScore: true, ponv: true,
      recoveryBpUnobtainable: true, recoveryHeartRateUnobtainable: true, recoverySpO2Unobtainable: true,
      recoveryTemperatureUnobtainable: true, disposition: true, dispositionNotes: true, handoverItems: true, complications: true,
      performedProceduresJson: true,
    },
  })
  const loincMap = await getLoincMap(db)
  const concepts = await getConceptMap(db)
  const c = { ...caseRecord, preop, intraop, postop }
  const statuses: ReturnType<typeof fieldStatus>[] = [
    fieldStatus(caseId, "case", "status", c.status),
    fieldStatus(caseId, "case", "clinicalMode", c.clinicalMode),
    fieldStatus(caseId, "case", "clinicalRulesVersion", c.clinicalRulesVersion),
  ]

  if (c.preop) {
    const p = c.preop
    const medJson = parseDrugList(p.currentMedications)
    const allergyJson = parseDrugList(p.allergyDetails)

    const labData = await labRowsWithLoinc({ section: "preop", preopId: p.id }, caseId, p.labResults, loincMap, concepts)
    statuses.push(
      fieldStatus(caseId, "preop", "ageYears", p.ageYears),
      fieldStatus(caseId, "preop", "ageValue", p.ageValue),
      fieldStatus(caseId, "preop", "ageUnit", p.ageUnit),
      fieldStatus(caseId, "preop", "ageApproxDays", p.ageApproxDays),
      fieldStatus(caseId, "preop", "bodySurfaceAreaM2", p.bodySurfaceAreaM2),
      fieldStatus(caseId, "preop", "sex", p.sex),
      fieldStatus(caseId, "preop", "heightCm", p.heightCm),
      fieldStatus(caseId, "preop", "weightKg", p.weightKg),
      fieldStatus(caseId, "preop", "bmi", p.bmi),
      fieldStatus(caseId, "preop", "bloodType", p.bloodType),
      fieldStatus(caseId, "preop", "rhFactor", p.rhFactor),
      fieldStatus(caseId, "preop", "diagnoses", p.diagnosesJson),
      // A procedure planned as not yet known is UNKNOWN, not missing (10.0.0).
      fieldStatus(caseId, "preop", "procedures", p.procedureUndetermined ? "unknown" : p.proceduresJson),
      fieldStatus(caseId, "preop", "comorbidities", p.comorbidities),
      fieldStatus(caseId, "preop", "labResults", p.labResults),
      fieldStatus(caseId, "preop", "currentMedications", p.currentMedications),
      fieldStatus(caseId, "preop", "allergies", p.allergies),
      fieldStatus(caseId, "preop", "medicationAllergies", p.allergyDetails),
      fieldStatus(caseId, "preop", "latexAllergy", p.latexAllergy),
      fieldStatus(caseId, "preop", "familyAnesthesiaProblems", p.familyAnesthesiaProblems),
      fieldStatus(caseId, "preop", "familyAnesthesiaDetails", p.familyAnesthesiaProblems ? p.familyAnesthesiaDetails : null),
      fieldStatus(caseId, "preop", "unexplainedAnaesthesiaComplications", p.unexplainedAnaesthesiaComplications),
      fieldStatus(caseId, "preop", "malignantHyperthermiaHistory", p.malignantHyperthermiaHistory),
      fieldStatus(caseId, "preop", "dentalProsthetics", p.dentalProsthetics),
      fieldStatus(caseId, "preop", "looseTeeth", p.looseTeeth),
      fieldStatus(caseId, "preop", "smoking", p.smoking),
      fieldStatus(caseId, "preop", "substanceAbuse", p.substanceAbuse),
      fieldStatus(caseId, "preop", "bpSystolic", p.bpUnobtainable ? "not-applicable" : p.bpSystolic),
      fieldStatus(caseId, "preop", "bpDiastolic", p.bpUnobtainable ? "not-applicable" : p.bpDiastolic),
      fieldStatus(caseId, "preop", "heartRate", p.heartRateUnobtainable ? "not-applicable" : p.heartRate),
      fieldStatus(caseId, "preop", "spO2", p.spO2Unobtainable ? "not-applicable" : p.spO2),
      fieldStatus(caseId, "preop", "temperature", p.temperatureUnobtainable ? "not-applicable" : p.temperature),
      fieldStatus(caseId, "preop", "respiratoryRate", p.respiratoryRateUnobtainable ? "not-applicable" : p.respiratoryRate),
      fieldStatus(caseId, "preop", "mallampati", p.airwayUnobtainable ? "not-applicable" : p.mallampati),
      fieldStatus(caseId, "preop", "mouthOpeningCm", p.airwayUnobtainable ? "not-applicable" : p.mouthOpeningCm),
      fieldStatus(caseId, "preop", "thyromental", p.airwayUnobtainable ? "not-applicable" : p.thyromental),
      fieldStatus(caseId, "preop", "neckMobility", p.airwayUnobtainable ? "not-applicable" : p.neckMobility),
      fieldStatus(caseId, "preop", "upperLipBiteTest", p.airwayUnobtainable ? "not-applicable" : p.upperLipBiteTest),
      fieldStatus(caseId, "preop", "retrognathia", p.retrognathia),
      fieldStatus(caseId, "preop", "prominentIncisors", p.prominentIncisors),
      fieldStatus(caseId, "preop", "facialHair", p.facialHair),
      fieldStatus(caseId, "preop", "difficultAirwayHistory", p.difficultAirwayHistory),
      fieldStatus(caseId, "preop", "anticipatedDifficultAirway", p.anticipatedDifficultAirway),
      fieldStatus(caseId, "preop", "difficultAirwayNotes", p.difficultAirwayHistory ? p.difficultAirwayNotes : null),
      fieldStatus(caseId, "preop", "cormackLehane", p.cormackLehane),
      fieldStatus(caseId, "preop", "asaScore", p.asaScore),
      fieldStatus(caseId, "preop", "elective", p.elective),
      fieldStatus(caseId, "preop", "emergencySurgery", p.emergencySurgery),
      fieldStatus(caseId, "preop", "highRiskSurgery", p.highRiskSurgery),
      fieldStatus(caseId, "preop", "rcriScore", p.rcriScore),
      fieldStatus(caseId, "preop", "apfelScore", p.apfelScore),
      fieldStatus(caseId, "preop", "stopBangScore", p.stopBangScore),
      fieldStatus(caseId, "preop", "povocScore", p.povocScore),
      fieldStatus(caseId, "preop", "coldsApplicable", p.coldsApplicable),
      fieldStatus(caseId, "preop", "coldsScore", p.coldsScore),
      fieldStatus(caseId, "preop", "coldsComponents", p.coldsApplicable ? [p.coldsCurrentSymptoms, p.coldsOnset, p.coldsLungDisease, p.coldsAirwayDevice, p.coldsSurgery] : null),
      fieldStatus(caseId, "preop", "pediatricFasting", p.pediatricFasting),
      fieldStatus(caseId, "preop", "adultFasting", p.adultFasting),
      fieldStatus(caseId, "preop", "fastingIntake", p.fastingIntakeUnknown ? "UNKNOWN" : p.fastingIntake),
      fieldStatus(caseId, "preop", "teamNotes", p.teamNotes),
      fieldStatus(caseId, "preop", "physicalExamReport", p.physicalExamReport),
      fieldStatus(caseId, "preop", "notes", p.notes),
      fieldStatus(caseId, "preop", "aiOptIn", p.aiOptIn),
    )

    // Sequential writes — PgBouncer Transaction-mode (port 6543) cannot sustain
    // interactive $transaction([...]) calls → P2028. Atomicity is not required here
    // because this is a research mirror; the JSON columns stay authoritative.
    await db.preopDiagnosis.deleteMany({ where: { preopId: p.id } })
    await db.preopDiagnosis.createMany({ data: diagnosisRows(p.id, caseId, p.diagnosesJson, concepts) })
    await db.preopProcedure.deleteMany({ where: { preopId: p.id } })
    await db.preopProcedure.createMany({ data: procedureRows(p.id, caseId, p.proceduresJson, concepts) })
    await db.comorbidity.deleteMany({ where: { preopId: p.id } })
    await db.comorbidity.createMany({ data: comorbidityRows(p.id, caseId, p.comorbidities, concepts) })
    await db.labResult.deleteMany({ where: { preopId: p.id } })
    await db.labResult.createMany({ data: labData })
    await db.medication.deleteMany({ where: { preopId: p.id } })
    await db.medication.createMany({ data: [
      ...medicationRows(p.id, caseId, medJson, "CURRENT", concepts),
      ...medicationRows(p.id, caseId, allergyJson, "ALLERGY", concepts),
    ] })
  }

  if (c.intraop) {
    const it = c.intraop
    const monitoring = booleanSelectionRows(caseId, "intraop", "monitoring", {
      ecg: it.ecg,
      spO2Monitor: it.spO2Monitor,
      nbpMonitor: it.nbpMonitor,
      etco2Monitor: it.etco2Monitor,
      tempMonitor: it.tempMonitor,
      invasiveBP: it.invasiveBP,
      cvpMonitor: it.cvpMonitor,
      neuroMonitor: it.neuroMonitor,
      paCatheter: it.paCatheter,
      tee: it.tee,
      bis: it.bis,
      entropyMonitor: it.entropyMonitor,
      nirsMonitor: it.nirsMonitor,
      evokedPotentials: it.evokedPotentials,
      tofMonitor: it.tofMonitor,
      urinaryCatheter: it.urinaryCatheter,
      stomachTube: it.stomachTube,
    }, concepts)
    const selections = [
      ...selectionRows(caseId, "intraop", "position",        it.positions, concepts),
      ...selectionRows(caseId, "intraop", "technique",       it.techniques, concepts),
      ...selectionRows(caseId, "intraop", "airwayTool",      it.airwayTools, concepts),
      ...selectionRows(caseId, "intraop", "airwayDevice",    it.airwayDevices, concepts),
      ...selectionRows(caseId, "intraop", "ventilationMode", it.ventilationModes, concepts),
      ...monitoring,
    ]
    statuses.push(
      fieldStatus(caseId, "intraop", "startTime", it.startedAt ?? it.startTime),
      fieldStatus(caseId, "intraop", "endTime", it.endedAt ?? it.endTime),
      fieldStatus(caseId, "intraop", "durationMinutes", it.durationMinutes),
      fieldStatus(caseId, "intraop", "monthYear", it.monthYear),
      fieldStatus(caseId, "intraop", "vascularAccesses", it.vascularAccesses),
      fieldStatus(caseId, "intraop", "positions", it.positions),
      fieldStatus(caseId, "intraop", "techniques", it.techniques),
      fieldStatus(caseId, "intraop", "airwayTools", it.airwayTools),
      fieldStatus(caseId, "intraop", "airwayDevices", it.airwayDevices),
      fieldStatus(caseId, "intraop", "airwayDevice", it.airwayDevice),
      fieldStatus(caseId, "intraop", "airwayNotes", it.airwayNotes),
      fieldStatus(caseId, "intraop", "cormackLehane", it.cormackLehane),
      fieldStatus(caseId, "intraop", "peepCmH2O", it.peepCmH2O),
      fieldStatus(caseId, "intraop", "ippv", it.ippv),
      fieldStatus(caseId, "intraop", "jetVentilation", it.jetVentilation),
      fieldStatus(caseId, "intraop", "fob", it.fob),
      fieldStatus(caseId, "intraop", "presentsIntubated", it.presentsIntubated),
      fieldStatus(caseId, "intraop", "airwayNotApplicable", it.airwayNotApplicable),
      fieldStatus(caseId, "intraop", "ventilationModes", it.ventilationModes),
      fieldStatus(caseId, "intraop", "monitoring", monitoring),
      fieldStatus(caseId, "intraop", "premedicationEvening", it.premedicationEvening),
      fieldStatus(caseId, "intraop", "premedicationMorning", it.premedicationMorning),
      fieldStatus(caseId, "intraop", "drugsAdministered", it.drugsAdministered),
      fieldStatus(caseId, "intraop", "crystalloidsMl", it.crystalloidsMl),
      fieldStatus(caseId, "intraop", "colloidsMl", it.colloidsMl),
      fieldStatus(caseId, "intraop", "bloodMl", it.bloodMl),
      fieldStatus(caseId, "intraop", "infusionsMl", it.infusionsMl),
      fieldStatus(caseId, "intraop", "bloodProductsNote", it.bloodProductsNote),
      fieldStatus(caseId, "intraop", "urineMl", it.urineMl),
      fieldStatus(caseId, "intraop", "bloodLossMl", it.bloodLossMl),
      fieldStatus(caseId, "intraop", "timeSeriesData", it.timeSeriesData),
      fieldStatus(caseId, "intraop", "keyEvents", it.keyEvents),
      fieldStatus(caseId, "intraop", "labResults", it.labResults),
      fieldStatus(caseId, "intraop", "complications", it.complications),
    )
    // Scoped by intraopId, not by caseId+section: a case's preoperative rows
    // live in the same table and must not be swept by an intraoperative sync.
    await db.labResult.deleteMany({ where: { intraopId: it.id } })
    await db.labResult.createMany({
      data: await labRowsWithLoinc({ section: "intraop", intraopId: it.id }, caseId, it.labResults, loincMap, concepts),
    })
    await db.vascularAccess.deleteMany({ where: { intraopId: it.id } })
    await db.vascularAccess.createMany({ data: vascularRows(it.id, caseId, it.vascularAccesses, concepts) })
    await db.premedicationAdministration.deleteMany({ where: { intraopId: it.id } })
    await db.premedicationAdministration.createMany({ data: [
      ...premedRows(it.id, caseId, "DAY_BEFORE", it.premedicationEvening, concepts),
      ...premedRows(it.id, caseId, "MORNING", it.premedicationMorning, concepts),
    ] })
    await db.caseComplication.deleteMany({ where: { caseId, section: "intraop" } })
    const legacyComplications = complicationRows(caseId, "intraop", it.complications, concepts)
    await db.caseComplication.createMany({ data: [
      ...legacyComplications,
      ...timedComplicationRows(caseId, await activeComplicationEvents(db, caseId), concepts, legacyComplications.length),
    ] })
    await db.caseSelection.deleteMany({ where: { caseId, section: "intraop" } })
    await db.caseSelection.createMany({ data: selections })
  }

  if (c.postop) {
    const selections = selectionRows(caseId, "postop", "handoverItem", c.postop.handoverItems, concepts)
    statuses.push(
      fieldStatus(caseId, "postop", "aldreteActivity", c.postop.aldreteActivity),
      fieldStatus(caseId, "postop", "aldreteRespiration", c.postop.aldreteRespiration),
      fieldStatus(caseId, "postop", "aldreteCirculation", c.postop.aldreteCirculation),
      fieldStatus(caseId, "postop", "aldreteConsciousness", c.postop.aldreteConsciousness),
      fieldStatus(caseId, "postop", "aldreteSpO2", c.postop.aldreteSpO2),
      fieldStatus(caseId, "postop", "aldreteTotal", c.postop.aldreteTotal),
      fieldStatus(caseId, "postop", "stewardConsciousness", c.postop.stewardConsciousness),
      fieldStatus(caseId, "postop", "stewardAirway", c.postop.stewardAirway),
      fieldStatus(caseId, "postop", "stewardMovement", c.postop.stewardMovement),
      fieldStatus(caseId, "postop", "stewardTotal", c.postop.stewardTotal),
      fieldStatus(caseId, "postop", "flaccTotal", c.postop.flaccTotal),
      fieldStatus(caseId, "postop", "fpsrScore", c.postop.fpsrScore),
      fieldStatus(caseId, "postop", "nipsTotal", c.postop.nipsTotal),
      fieldStatus(caseId, "postop", "recoveryBpSystolic", c.postop.recoveryBpUnobtainable ? "not-applicable" : c.postop.recoveryBpSystolic),
      fieldStatus(caseId, "postop", "recoveryBpDiastolic", c.postop.recoveryBpUnobtainable ? "not-applicable" : c.postop.recoveryBpDiastolic),
      fieldStatus(caseId, "postop", "recoveryHeartRate", c.postop.recoveryHeartRateUnobtainable ? "not-applicable" : c.postop.recoveryHeartRate),
      fieldStatus(caseId, "postop", "recoverySpO2", c.postop.recoverySpO2Unobtainable ? "not-applicable" : c.postop.recoverySpO2),
      fieldStatus(caseId, "postop", "temperatureCelsius", c.postop.recoveryTemperatureUnobtainable ? "not-applicable" : c.postop.temperatureCelsius),
      fieldStatus(caseId, "postop", "painScoreNRS", c.postop.painScoreNRS),
      fieldStatus(caseId, "postop", "pediatricPainScale", c.postop.pediatricPainScale),
      fieldStatus(caseId, "postop", "pediatricPainScore", c.postop.pediatricPainScore),
      fieldStatus(caseId, "postop", "paedScore", c.postop.paedScore),
      fieldStatus(caseId, "postop", "ponv", c.postop.ponv),
      fieldStatus(caseId, "postop", "disposition", c.postop.disposition),
      fieldStatus(caseId, "postop", "dispositionNotes", c.postop.dispositionNotes),
      fieldStatus(caseId, "postop", "handoverItems", c.postop.handoverItems),
      fieldStatus(caseId, "postop", "complications", c.postop.complications),
    )
    await db.caseComplication.deleteMany({ where: { caseId, section: "postop" } })
    await db.caseComplication.createMany({ data: complicationRows(caseId, "postop", c.postop.complications, concepts) })
    await db.caseSelection.deleteMany({ where: { caseId, section: "postop" } })
    await db.caseSelection.createMany({ data: selections })
    statuses.push(fieldStatus(caseId, "postop", "performedProcedures", c.postop.performedProceduresJson))
    await db.performedProcedure.deleteMany({ where: { postopId: c.postop.id } })
    await db.performedProcedure.createMany({ data: performedProcedureRows(c.postop.id, caseId, c.postop.performedProceduresJson, concepts) })
  }

  await db.clinicalFieldStatus.deleteMany({ where: { caseId } })
  // skipDuplicates guards against two overlapping saves for the same case
  // both deleting then recreating this case's rows — without it, the second
  // createMany throws P2002 on the (caseId, section, fieldKey) unique
  // constraint. No $transaction here (see comment above) so this is the
  // available guard; a duplicate row is safe to skip since this table is a
  // rebuildable research mirror, not source-of-truth data.
  await db.clinicalFieldStatus.createMany({ data: statuses, skipDuplicates: true })
  await db.case.update({
    where: { id: caseId },
    data: { relationalRevision: { increment: 1 } },
  })
}

export async function syncCaseRelationalLocked(
  caseId: string,
  options: { allowCompleted?: boolean } = {},
): Promise<void> {
  await withLockedCaseTransaction(caseId, async tx => {
    const record = await tx.case.findUnique({
      where: { id: caseId },
      select: { status: true },
    })
    if (!record) return
    if (record.status === "COMPLETE" && !options.allowCompleted) return
    await syncCaseRelational(tx, caseId)
  })
}

export function syncCaseRelationalLockedSafe(
  caseId: string,
  userId?: string,
): Promise<void> {
  return syncCaseRelationalLocked(caseId).catch(err => {
    console.error("[relational-sync]", caseId, err)
    if (userId) {
      import("@/lib/audit").then(({ logAudit }) =>
        logAudit(userId, "RELATIONAL_SYNC_FAILED", caseId, { failureStage: "RELATIONAL_PROJECTION" })
      ).catch(() => {})
    }
  })
}

// userId is optional context for the audit trail only — sync itself is not
// scoped to a user. Passing it lets failures show up in the audit log
// (admin-visible drift signal) instead of only a server console line that's
// lost on the next deploy/restart and invisible across serverless instances.
export function syncCaseRelationalSafe(db: Db, caseId: string, userId?: string): Promise<void> {
  return syncCaseRelational(db, caseId).catch(err => {
    console.error("[relational-sync]", caseId, err)
    if (userId) {
      import("@/lib/audit").then(({ logAudit }) =>
        logAudit(userId, "RELATIONAL_SYNC_FAILED", caseId, { failureStage: "RELATIONAL_PROJECTION" })
      ).catch(() => {})
    }
  })
}

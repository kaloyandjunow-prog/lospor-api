import { describe, expect, it } from "vitest"
import { mapCasesToOmop } from "@/lib/omop-mapper"
import { losporConceptId } from "@/lib/omop-mapper/lospor-vocabulary"
import { BUNDLED_PREOP_QUESTIONS } from "@/lib/preop/catalog"
import labDrugOmop from "@/data/lab-drug-omop.json"
import { parsePremedicationEntries } from "@lospor/core/premedication"

/** 10.19.0: what still left the export at concept 0, and rates changed during the case. */

const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 8, minutes))
const event = (type: string, minutes: number, extra: Record<string, unknown> = {}, meta: Record<string, unknown> = {}) =>
  ({ type, timestamp: at(minutes), label: null, value: null, unit: null, metadataJson: { type, ...meta }, ...extra })

function bundle(over: { intraop?: Record<string, unknown>, postop?: Record<string, unknown>, preop?: Record<string, unknown>, events?: unknown[] }) {
  return mapCasesToOmop([{
    id: "c1", createdAt: at(0), updatedAt: at(0), status: "FINALIZED",
    preop: { ageValue: 40, ageUnit: "YEARS", sex: "MALE", ...over.preop },
    intraop: { startedAt: at(0), endedAt: at(120), monitoring: {}, ...over.intraop },
    postop: over.postop ?? null,
    events: over.events ?? [], selections: [], complications: [], labs: [],
  } as never])
}

describe("airway instruments and techniques", () => {
  const b = bundle({ intraop: { airwayDevices: ["ORAL_ETT", "SURGICAL_AIRWAY"], airwayTools: ["STYLET", "AWAKE", "RETROGRADE", "SUPRAGLOTTIC"] } })

  it("codes a stylet and a surgical airway tube as devices", () => {
    const devices = b.device_exposure.map(row => [row.device_source_value, row.device_concept_id])
    expect(devices).toContainEqual(["AIRWAY_TOOL:STYLET", 4141132])
    expect(devices).toContainEqual(["AIRWAY_DEVICE:SURGICAL_AIRWAY", 4231005])
  })

  it("exports a way of intubating as a procedure, never as a device", () => {
    const techniques = b.procedure_occurrence.filter(row => row.procedure_source_value?.startsWith("AIRWAY_TECHNIQUE:"))
    expect(techniques.map(row => [row.procedure_source_value, row.procedure_concept_id])).toEqual([
      ["AIRWAY_TECHNIQUE:AWAKE", 4119642], ["AIRWAY_TECHNIQUE:RETROGRADE", 4287921], ["AIRWAY_TECHNIQUE:SUPRAGLOTTIC", 4303945],
    ])
    expect(b.device_exposure.some(row => /AWAKE|RETROGRADE|SUPRAGLOTTIC/.test(row.device_source_value ?? ""))).toBe(false)
  })
})

describe("disposition", () => {
  it.each([["WARD", 4142136], ["ICU", 4138933], ["PACU", 4302267], ["DECEASED", 4306655]])("codes %s", (disposition, conceptId) => {
    const row = bundle({ postop: { disposition } }).observation.find(o => o.observation_source_value === "LOSPOR:DISPOSITION")
    expect(row).toMatchObject({ value_as_string: disposition, observation_concept_id: conceptId })
  })
})

describe("drugs their ATC code cannot name", () => {
  it("codes hypertonic saline by name, also in a case saved before, and leaves another drug to its own concept", () => {
    const b = bundle({ events: [
      event("drug", 5, { label: "Sodium chloride hypertonic (3%)", atcCode: "B05BB01", standardConceptId: null }, { dose: "100", unit: "mL" }),
      event("drug", 6, { label: "Propofol", atcCode: "N01AX10", standardConceptId: 753626 }, { dose: "100", unit: "mg" }),
    ] })
    expect(b.drug_exposure.map(row => row.drug_concept_id)).toEqual([42482740, 753626])
  })

  it("codes sodium citrate given and ordered, and leaves insulin of no named kind uncoded", () => {
    const given = (inn: string) => ({ phase: "MORNING", nameRaw: inn, inn, atcCode: null, standardConceptId: null, mappingStatus: "SOURCE_ONLY", dose: null, route: "PO", ordinal: 0 })
    const b = bundle({
      intraop: { premedicationRows: [given("Sodium citrate"), given("Insulin")] },
      preop: { premedicationOrders: [{ phase: "MORNING", entry: "Sodium citrate 30 mL PO", drug: "Sodium citrate", atcCode: null, dose: 30, unit: "mL", route: "PO", conceptId: null, createdAt: at(0) }] },
    })
    const conceptOf = (source: string) => b.drug_exposure.find(row => row.drug_source_value === source)?.drug_concept_id
    expect(conceptOf("PREMED:Sodium citrate")).toBe(977968)
    expect(conceptOf("PREMED:Insulin")).toBe(0)
    expect(conceptOf("PREMED_ORDER:Sodium citrate 30 mL PO")).toBe(977968)
  })
})

describe("insulin as a premedication (10.19.1)", () => {
  it("has a code that leads to insulin, regular, human", () => {
    const [entry] = parsePremedicationEntries("Regular insulin / Actrapid 8 units SC", "MORNING")
    expect(entry).toMatchObject({ atcCode: "A10AB01", dose: 8, unit: "units", route: "SC" })
    expect((labDrugOmop.atc as Record<string, number[]>)[entry.atcCode!]).toEqual([1596977])
  })
})

describe("a rate changed during the case", () => {
  const rows = (b: ReturnType<typeof bundle>, source: string) => b.observation
    .filter(row => row.observation_source_value === source)
    .map(row => [row.value_as_string, row.value_as_number, row.unit_source_value, row.observation_datetime])

  it("exports each change of an infusion beside the one drug row", () => {
    const b = bundle({ events: [
      event("infusion_start", 0, { label: "Noradrenaline", infId: "i", rate: "0.05", unit: "mcg/kg/min" }),
      event("infusion_rate", 10, { infId: "i", rate: "0.1", unit: "mcg/kg/min" }),
      event("infusion_rate", 20, { infId: "i", rate: "0" }),
      event("infusion_stop", 30, { infId: "i" }),
    ] })
    expect(b.drug_exposure).toHaveLength(1)
    expect(b.drug_exposure[0].dose_value).toBe(0.05)
    expect(rows(b, "LOSPOR:INFUSION_RATE")).toEqual([
      ["Noradrenaline", 0.1, "mcg/kg/min", "2026-06-01T08:10:00.000Z"],
      ["Noradrenaline", 0, "mcg/kg/min", "2026-06-01T08:20:00.000Z"],
    ])
  })

  it("keeps a TCI's targets as targets", () => {
    const b = bundle({ events: [
      event("infusion_start", 0, { label: "Propofol", infId: "t", rate: "4", unit: "mcg/mL" }, { tciModel: "SCHNIDER", tciSite: "EFFECT" }),
      event("infusion_rate", 10, { infId: "t", rate: "3" }),
    ] })
    expect(rows(b, "LOSPOR:INFUSION_RATE")).toEqual([])
    expect(rows(b, "LOSPOR:TCI_TARGET")).toHaveLength(2)
  })

  it("exports a fluid's rate from its start and at each change, and none for a fluid charted by volume", () => {
    const b = bundle({ events: [
      event("fluid_start", 0, { label: "Plasma-Lyte", fluidId: "f", volume: 500, rate: "100" }),
      event("fluid_rate", 15, { fluidId: "f", rate: "250" }),
      event("fluid_start", 20, { label: "Gelatin 4%", fluidId: "g", volume: 500 }),
    ] })
    expect(rows(b, "LOSPOR:FLUID_RATE_ML_PER_HOUR")).toEqual([
      ["Plasma-Lyte", 100, "mL/h", "2026-06-01T08:00:00.000Z"],
      ["Plasma-Lyte", 250, "mL/h", "2026-06-01T08:15:00.000Z"],
    ])
  })
})

describe("preoperative questions", () => {
  it("leaves none without a concept: a standard one, or LOSPOR's own", () => {
    const bare = BUNDLED_PREOP_QUESTIONS
      // Urgency is exported on the planned procedure.
      .filter(question => question.omopDomain !== "procedure_modifier")
      .filter(question => !question.omopConceptId && !losporConceptId(question.omopSourceCode))
      .map(question => question.stableKey)
    expect(bare).toEqual([])
  })

  it("never gives a question both", () => {
    const both = BUNDLED_PREOP_QUESTIONS.filter(question => question.omopConceptId && losporConceptId(question.omopSourceCode)).map(question => question.stableKey)
    expect(both).toEqual([])
  })
})

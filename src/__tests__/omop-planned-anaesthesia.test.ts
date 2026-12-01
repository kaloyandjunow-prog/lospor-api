import { describe, expect, it } from "vitest"
import { mapCasesToOmop } from "@/lib/omop-mapper"
import { techniqueConceptFor, vascularAccessConceptFor } from "@/lib/omop-mapper/concepts"
import { completeCaseFixture as completeCase } from "./fixtures/complete-case"

type Case = { preop: Record<string, unknown>; intraop: Record<string, unknown> }

function bundleWith(plan: unknown) {
  const c = completeCase() as unknown as Case
  c.preop.plannedAnaesthesia = plan
  return mapCasesToOmop([c as never])
}
const planned = (bundle: ReturnType<typeof bundleWith>) =>
  bundle.observation.filter(row => row.observation_source_value?.startsWith("LOSPOR:PLANNED_ANAESTHESIA:"))

describe("the planned anaesthesia in the OMOP export (10.10.0)", () => {
  const plan = {
    techniques: ["GENERAL_TIVA", "SPINAL"],
    airwayDevices: ["LMA"],
    airwayTools: ["VIDEO_LARY"],
    vascularAccesses: [{ site: "ART_RADIAL", siteLabel: "left wrist, typed by a person", size: "7777", sizeUnit: "Gzz" }, { site: "CVK_IJV" }],
    postopVentilation: true,
  }

  it("is one 'Planned procedure' observation per planned item, never a performed one", () => {
    const b = bundleWith(plan)
    const rows = planned(b)
    expect(rows.map(row => row.observation_source_value)).toEqual([
      "LOSPOR:PLANNED_ANAESTHESIA:TECHNIQUE:GENERAL_TIVA",
      "LOSPOR:PLANNED_ANAESTHESIA:TECHNIQUE:SPINAL",
      "LOSPOR:PLANNED_ANAESTHESIA:AIRWAY_DEVICE:LMA",
      "LOSPOR:PLANNED_ANAESTHESIA:AIRWAY_TOOL:VIDEO_LARY",
      "LOSPOR:PLANNED_ANAESTHESIA:VASCULAR_ACCESS:ART_RADIAL",
      "LOSPOR:PLANNED_ANAESTHESIA:VASCULAR_ACCESS:CVK_IJV",
      "LOSPOR:PLANNED_ANAESTHESIA:POSTOP_VENTILATION:YES",
    ])
    for (const row of rows) {
      expect(row.observation_concept_id).toBe(4226140)
      expect(row.observation_type_concept_id).toBe(32817)
      expect(row.visit_occurrence_id).toBe(b.visit_occurrence[0]!.visit_occurrence_id)
      expect(row.person_id).toBe(b.person[0]!.person_id)
    }
    // A plan adds nothing to what was performed: no procedure or device row carries a PLANNED source value.
    expect(b.procedure_occurrence.some(row => row.procedure_source_value?.includes("PLANNED"))).toBe(false)
    expect(b.device_exposure.some(row => row.device_source_value?.includes("PLANNED"))).toBe(false)
  })

  it("resolves each planned item to the same concept as the performed one, so the two can be compared", () => {
    const rows = planned(bundleWith(plan))
    const valueOf = (source: string) => rows.find(row => row.observation_source_value === source)?.value_as_concept_id
    expect(valueOf("LOSPOR:PLANNED_ANAESTHESIA:TECHNIQUE:GENERAL_TIVA")).toBe(techniqueConceptFor("GENERAL_TIVA"))
    expect(valueOf("LOSPOR:PLANNED_ANAESTHESIA:TECHNIQUE:SPINAL")).toBe(techniqueConceptFor("SPINAL"))
    expect(valueOf("LOSPOR:PLANNED_ANAESTHESIA:AIRWAY_DEVICE:LMA")).toBe(4106029)
    expect(valueOf("LOSPOR:PLANNED_ANAESTHESIA:AIRWAY_TOOL:VIDEO_LARY")).toBe(40492457)
    expect(valueOf("LOSPOR:PLANNED_ANAESTHESIA:VASCULAR_ACCESS:ART_RADIAL")).toBe(vascularAccessConceptFor("ART_RADIAL"))
    // SNOMED 40617009 "Artificial ventilation".
    expect(valueOf("LOSPOR:PLANNED_ANAESTHESIA:POSTOP_VENTILATION:YES")).toBe(4230167)
    expect(techniqueConceptFor("SPINAL")).not.toBe(0)
  })

  it("keeps no typed text: a hospital's own option leaves as the bare word OTHER with no concept, and a line's label and size never leave", () => {
    const b = bundleWith({ techniques: ["OTHER:Dr Ivanov's own mixture, patient Petrov"], vascularAccesses: plan.vascularAccesses })
    const rows = planned(b)
    const own = rows.find(row => row.observation_source_value === "LOSPOR:PLANNED_ANAESTHESIA:TECHNIQUE:OTHER")
    expect(own).toMatchObject({ value_as_string: null, value_as_concept_id: 0 })
    const everything = JSON.stringify(rows)
    for (const secret of ["Ivanov", "Petrov", "mixture", "left wrist", "typed by a person", "7777", "Gzz"]) expect(everything).not.toContain(secret)
  })

  it("says nothing when nothing was planned, and reads a malformed plan as nothing", () => {
    for (const nothing of [undefined, null, {}, [], "text", 7, { techniques: "SPINAL", postopVentilation: "yes" }]) {
      expect(planned(bundleWith(nothing)), JSON.stringify(nothing)).toEqual([])
    }
    // ventilation only when explicitly true
    expect(planned(bundleWith({ postopVentilation: false }))).toEqual([])
  })

  it("exports a plan for a cancelled case too: the plan was made, whether or not the operation happened", () => {
    const c = completeCase() as unknown as Case & { status: string }
    c.status = "CANCELLED"
    c.preop.plannedAnaesthesia = { techniques: ["SPINAL"] }
    expect(planned(mapCasesToOmop([c as never]))).toHaveLength(1)
  })
})

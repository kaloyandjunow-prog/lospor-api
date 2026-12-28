import { describe, expect, it } from "vitest"
import { caseEventWriteSchema } from "./case-event-schema"

const ts = "2026-12-27T08:30:00.000Z"
const accepts = (event: Record<string, unknown>) => caseEventWriteSchema.safeParse({ id: "e1", ts, ...event }).success
const bolus = { type: "fluid_start", fluidId: "f1", name: "Ringer", category: "Crystalloids", fluidEntryMode: "VOLUME", bagVolumeMl: 100, volume: "100", bolus: true }

describe("a fluid bolus and a total entered by hand, at the API", () => {
  it("accepts a bolus as a volume only", () => {
    expect(accepts(bolus)).toBe(true)
    expect(accepts({ ...bolus, fromRunningBag: true })).toBe(true)
    expect(accepts({ ...bolus, fluidEntryMode: "RATE", rate: "100", unit: "mL/h" })).toBe(false)
    expect(accepts({ ...bolus, bolus: undefined, fromRunningBag: true })).toBe(false)
    expect(accepts({ type: "drug", name: "Fentanyl", dose: "100", unit: "mcg", bolus: true })).toBe(false)
  })

  it("accepts a total only with its fluid and its volume, zero included", () => {
    expect(accepts({ type: "fluid_total", name: "Ringer", administeredVolumeMl: 750 })).toBe(true)
    expect(accepts({ type: "fluid_total", name: "Ringer", administeredVolumeMl: 0 })).toBe(true)
    expect(accepts({ type: "fluid_total", name: "Ringer" })).toBe(false)
    expect(accepts({ type: "fluid_total", administeredVolumeMl: 750 })).toBe(false)
    expect(accepts({ type: "fluid_total", name: "Ringer", administeredVolumeMl: -5 })).toBe(false)
  })
})

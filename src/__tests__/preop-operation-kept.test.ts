import { describe, expect, it } from "vitest"
import { mapPreopUpdate } from "@/app/v1/cases/_mappers"

const procedures = [{ code: "0DTJ4ZZ", label: "Appendectomy" }]

describe("the operation in a preoperative update", () => {
  it("stays when only the default of \"not yet known\" is sent", () => {
    // The web form, going on to the intraoperative chart, sends its defaults without what it has already saved.
    const update = mapPreopUpdate({ procedureUndetermined: false, asaScore: "II" })
    expect(update).not.toHaveProperty("proceduresJson")
    expect(update).not.toHaveProperty("plannedProcedure")
    expect(update.procedureUndetermined).toBe(false)
  })

  it("goes when it is marked not yet known, or removed by hand", () => {
    expect(mapPreopUpdate({ procedureUndetermined: true })).toHaveProperty("proceduresJson")
    expect(mapPreopUpdate({ procedureUndetermined: true, procedures }).proceduresJson).toEqual(mapPreopUpdate({ procedures: [] }).proceduresJson)
    expect(mapPreopUpdate({ procedures: [] })).toHaveProperty("plannedProcedure")
  })

  it("is saved when it is sent", () => {
    expect(JSON.stringify(mapPreopUpdate({ procedures, procedureUndetermined: false }).proceduresJson)).toContain("Appendectomy")
  })
})

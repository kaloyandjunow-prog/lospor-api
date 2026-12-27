import { describe, expect, it } from "vitest"
import { caseSearchKeys } from "./case-search-keys"

describe("caseSearchKeys", () => {
  it("gives the operation groups and diagnosis codes, and nothing for a record without them", () => {
    expect(caseSearchKeys({
      proceduresJson: [{ label: "Тонзилектомия", group: "Tonsilectomy and adenoidectomy" }, null],
      diagnosesJson: [{ code: "J35.1", label: "Хипертрофия на тонзилите" }, { label: "Свободен текст" }],
    })).toEqual({ procedureGroups: ["Tonsilectomy and adenoidectomy"], diagnosisCodes: ["J35.1"] })
    expect(caseSearchKeys({ proceduresJson: null })).toEqual({ procedureGroups: [], diagnosisCodes: [] })
  })
})

import { COMMON_ALLERGENS } from "@lospor/core/allergens"
import { describe, expect, it } from "vitest"
import { ALLERGEN_CONCEPTS, allergyConcepts } from "@/lib/omop-mapper/allergens"

/** Dictionary 4.17.0: an allergy leaves as what it is, whichever language it was picked in. */
describe("what an allergy is exported as", () => {
  const of = (nameRaw: string, more = {}) => allergyConcepts({ nameRaw, ...more })

  it("has a concept for every common allergen, and for nothing that is not one", () => {
    expect(Object.keys(ALLERGEN_CONCEPTS).sort()).toEqual(COMMON_ALLERGENS.map(item => item.code).sort())
    for (const { finding } of Object.values(ALLERGEN_CONCEPTS)) expect(finding).toBeGreaterThan(0)
  })

  it("is the same in both languages, with the substance as the answer", () => {
    const nuts = { finding: 43530807, substance: 36713251, source: "LOSPOR:ALLERGY", code: "TREE_NUTS" }
    expect(of("Ядки")).toEqual(nuts)
    expect(of("Tree nuts")).toEqual(nuts)
  })

  it("names a drug group itself, picked or typed", () => {
    const penicillins = { finding: 4240903, substance: 0, source: "LOSPOR:DRUG_ALLERGY", code: "PENICILLINS" }
    expect(of("Пеницилини")).toEqual(penicillins)
    expect(of("пеницилин")).toEqual(penicillins)
    expect(of("Muscle relaxants")).toEqual({ finding: 439224, substance: 2000000107, source: "LOSPOR:DRUG_ALLERGY", code: "MUSCLE_RELAXANTS" })
  })

  it("leaves a medicine from the list as an allergy to that medicine", () => {
    expect(of("Penicillin", { inn: "benzylpenicillin", atcCode: "J01CE01", standardConceptId: 1728416 }))
      .toEqual({ finding: 439224, substance: 1728416, source: "LOSPOR:DRUG_ALLERGY" })
  })

  it("says drug for typed text only when it names one", () => {
    expect(of("цефазолин")).toEqual({ finding: 439224, substance: 0, source: "LOSPOR:DRUG_ALLERGY" })
    expect(of("домати")).toEqual({ finding: 43530807, substance: 0, source: "LOSPOR:ALLERGY" })
  })
})

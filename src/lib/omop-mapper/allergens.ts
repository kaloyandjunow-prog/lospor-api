import { allergenNamed } from "@lospor/core/allergens"
import { namesMedicine } from "@lospor/core/allergy-drug-check"
import { losporConceptId } from "./lospor-vocabulary"

/**
 * What an allergy leaves as (dictionary 4.17.0): the finding, and the substance as its answer -- the row OHDSI's own
 * "Maps to" and "Maps to value" make of SNOMED's "Allergy to X".
 *
 * Until 4.17.0 every allergy was 439224, Allergy to drug, so eggs and pollen were exported as medicines, and none of the
 * common allergens (@lospor/core/allergens) had a concept for the substance.
 */

/** The vocabulary of @lospor/core/allergens' codes, as Medication.sourceVocabulary and in the exported text. */
export const ALLERGEN_VOCABULARY = "LOSPOR_ALLERGEN"

/** Allergic disposition: the finding for a substance that is not a medicine, or that nothing here can place. */
const ALLERGIC_DISPOSITION = 43530807
const ALLERGY_TO_DRUG = 439224

type AllergyConcepts = { finding: number; substance: number }
const to = (substance: number, finding = ALLERGIC_DISPOSITION): AllergyConcepts => ({ finding, substance })
/** A finding that already names the group: nothing is left for the answer to say. */
const group = (finding: number): AllergyConcepts => ({ finding, substance: 0 })

/**
 * Athena release of 13 Sep 2026; every concept standard and valid there. Four entries name more than one substance and
 * take the nearest single concept; the exact entry stays in the exported text.
 */
export const ALLERGEN_CONCEPTS: Readonly<Record<string, AllergyConcepts>> = Object.freeze({
  LATEX: to(42903913), // latex
  ADHESIVE_PLASTER: to(3661416), // Adhesive plaster
  EGGS: to(4123462), // Egg protein
  SOYA: to(4299784), // Soybean protein
  MILK: to(4139480), // Cow's milk protein
  PEANUTS: to(42538933), // Peanut
  TREE_NUTS: to(36713251), // Tree nut
  SESAME: to(4125389), // Sesame seed
  WHEAT_GLUTEN: to(4261709), // Wheat (nearest)
  FISH: to(42539493), // Fish
  SEAFOOD: to(4185721), // Seafood
  BANANA_AVOCADO_KIWI: to(4217045), // Fruit (nearest)
  STRAWBERRIES: to(4008942), // Strawberry
  HONEY_BEE_PRODUCTS: to(4028010), // Honey (nearest)
  GELATINE: to(19058092, ALLERGY_TO_DRUG), // gelatin
  IODINE: to(4238044), // Iodine compound
  IODINATED_CONTRAST: to(4141354), // Iodinated contrast media
  CHLORHEXIDINE: to(1790812, ALLERGY_TO_DRUG), // chlorhexidine
  NICKEL_METALS: group(607782), // Allergy to metal and/or metal compound
  BEE_WASP_STINGS: to(4054050), // Hymenoptera venom
  POLLEN: to(4116682), // Pollen
  HOUSE_DUST_MITES: to(36715175), // Dust mite protein (nearest)
  ANIMAL_HAIR: to(4077977), // Animal hair
  PENICILLINS: group(4240903), // Allergy to penicillin
  CEPHALOSPORINS: group(4165000), // Allergy to cephalosporin
  NSAIDS: group(4163066), // Allergy to non-steroidal anti-inflammatory agent
  LOCAL_ANAESTHETICS: group(4165659), // Allergy to local anesthetic
  OPIOIDS: group(761878), // Allergy to opiate agonist
  // No vocabulary has a standard concept for the class or for an allergy to it: LOSPOR's own.
  MUSCLE_RELAXANTS: to(losporConceptId("LOSPOR:DRUG_ALLERGY", "MUSCLE_RELAXANTS"), ALLERGY_TO_DRUG),
})

type RecordedAllergy = { nameRaw: string; inn?: string | null; atcCode?: string | null; standardConceptId?: number | null }

/** The common allergen a recorded allergy names; undefined for one picked from the medicine list, which has a code of its own. */
export function allergenOf({ nameRaw, inn, atcCode }: RecordedAllergy) {
  return inn || atcCode ? undefined : allergenNamed(nameRaw)
}

/** What a recorded allergy is exported as. Read from its name, so a case saved before 4.17.0 is coded too. */
export function allergyConcepts(allergy: RecordedAllergy): AllergyConcepts & { source: string; code?: string } {
  const code = allergenOf(allergy)?.code
  const known = code ? ALLERGEN_CONCEPTS[code] : undefined
  const concepts = known ?? {
    finding: namesMedicine({ label: allergy.nameRaw, inn: allergy.inn, atcCode: allergy.atcCode }) || allergy.inn ? ALLERGY_TO_DRUG : ALLERGIC_DISPOSITION,
    substance: allergy.standardConceptId ?? 0,
  }
  const drug = concepts.finding === ALLERGY_TO_DRUG || allergenOf(allergy)?.drugGroup === true
  return { ...concepts, source: drug ? "LOSPOR:DRUG_ALLERGY" : "LOSPOR:ALLERGY", ...(code ? { code } : {}) }
}

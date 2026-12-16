// Seed the LabLoinc table for the canonical 71-test lab library.
// Run: npx tsx scripts/seed-lab-loinc.ts
// Idempotent: upserts by canonical lab name.

import "dotenv/config"
import type { PrismaClient } from "../src/generated/prisma/client"
import { LAB_LIBRARY } from "../src/lib/labs"

const LOINC_CODES: Record<string, string> = {
  "Haemoglobin (Hb)": "718-7",
  "Haematocrit (Hct)": "4544-3",
  "Erythrocytes (RBC)": "789-8",
  "Leucocytes (WBC)": "6690-2",
  "Platelets": "777-3",
  "MCV": "787-2",
  "MCH": "785-6",
  "MCHC": "786-4",
  "Neutrophils": "770-8",
  "Lymphocytes": "736-9",
  // was 742-7: 742-7 is the absolute count; we store a percentage.
  "Monocytes": "5905-5",
  "Eosinophils": "713-8",
  // was 415-0: 415-0 is Pivampicillin susceptibility.
  "Reticulocytes": "17849-1",
  "Neutrophils (absolute)": "751-8",
  "Lymphocytes (absolute)": "731-0",
  "Monocytes (absolute)": "742-7",
  "Eosinophils (absolute)": "711-2",
  "PT (Prothrombin time)": "5902-2",
  "INR": "6301-6",
  // PT actual/normal: the code Quick % activity is reported under.
  "Prothrombin activity (Quick)": "5894-1",
  "aPTT": "3173-2",
  "Fibrinogen": "3255-7",
  // FEU, not 48066-5 (DDU). D-dimer is reported in two conventions that differ
  // by roughly a factor of two, and this register stores mg/L FEU -- it even has
  // a UCUM concept for it. Exporting an FEU value under the DDU code reads as
  // about double what it is to anyone pooling on the code, and the usual VTE
  // exclusion threshold sits in exactly that range. Both codes are
  // [Mass/volume], so a check on dimension alone cannot see this.
  "D-dimer": "48065-7",
  "Thrombin time (TT)": "3243-3",
  // "Anti-Xa" ships no code: 3179-9 is Bleeding time by Ivy method, and LOINC separates
  // unfractionated from low-molecular-weight assays where this field does not.
  // A wrong code would be read as a different drug's activity; an absent one
  // exports under the test's own name, which is what it is.
  "Sodium (Na⁺)": "2951-2",
  "Potassium (K⁺)": "2823-3",
  "Chloride (Cl⁻)": "2075-0",
  "Bicarbonate (HCO₃⁻)": "1963-8",
  // was 17861-6: mass per volume; we store mmol/L.
  "Calcium (Ca²⁺)": "2000-8",
  "Ionised Ca²⁺": "1994-3",
  "Magnesium (Mg²⁺)": "2601-3",
  // was 2777-1: mass per volume; we store mmol/L.
  "Phosphate": "14879-1",
  "Creatinine": "14682-9",
  "eGFR": "62238-1",
  // was 3094-0: mass per volume; we store mmol/L.
  "Urea (BUN)": "22664-7",
  // was 2345-7: mass per volume; we store mmol/L.
  "Glucose": "14749-6",
  "HbA1c": "4548-4",
  "Lactate": "2524-7",
  // was 3084-1: mass per volume; we store µmol/L.
  "Uric acid": "14933-6",
  "Total protein": "2885-2",
  "Albumin": "1751-7",
  "ALT (SGPT)": "1742-6",
  "AST (SGOT)": "1920-8",
  "ALP": "6768-6",
  "GGT": "2324-2",
  // was 1975-2: mass per volume; we store µmol/L.
  "Total bilirubin": "14631-6",
  // was 14631-6: 14631-6 is Bilirubin.total, which is now on the row above.
  "Direct bilirubin": "14629-0",
  // was 30239-8: 30239-8 is AST.
  "Total bile acids": "14628-2",
  "Troponin I (hs-cTnI)": "89579-7",
  "Troponin T (hs-cTnT)": "67151-1",
  "CK (Creatine kinase)": "2157-6",
  // was 12187-7: 12187-7 is in no vocabulary we ship.
  "CK-MB": "32673-6",
  "BNP": "42637-9",
  "NT-proBNP": "33762-6",
  // was 2154-3: 2154-3 is CK-MB.
  "Myoglobin": "2639-3",
  "pH": "2744-1",
  "PaO₂": "2703-7",
  "PaCO₂": "2019-8",
  "HCO₃⁻ (ABG)": "1960-4",
  "Base excess (BE)": "1925-7",
  "SaO₂": "2708-6",
  // 2518-9 is lactate in *arterial* blood, which is what a test named "(ABG)"
  // is. This was 32693-4, the unqualified blood measure -- so a hand-entered
  // arterial lactate exported as a less specific concept than the plain
  // "Lactate" above it, which carries the serum/plasma code. It also disagreed
  // with the EHR import map, which has always recognised 2518-9: the same
  // lactate split into two concepts depending on whether it was typed or
  // imported, and a query for arterial lactate silently missed every typed one.
  "Lactate (ABG)": "2518-9",
  "TSH": "3016-3",
  // was 3024-7: mass per volume; we store pmol/L.
  "Free T4 (fT4)": "14920-3",
  // was 3051-0: mass per volume; we store pmol/L.
  "Free T3 (fT3)": "14928-6",
  "CRP": "1988-5",
  "ESR": "4537-7",
  "Ferritin": "2276-4",
  "Procalcitonin (PCT)": "75241-0",
  "IL-6": "26881-3",
}

export const INTENTIONALLY_UNCODED: Readonly<Record<string, string>> = Object.freeze({
  "Anti-Xa": "The library does not distinguish unfractionated-heparin from low-molecular-weight-heparin assays.",
})

type LabLoincWriter = Pick<PrismaClient, "labLoinc">
type SeedLogger = Pick<Console, "log">

export async function seedLabLoinc(prisma: LabLoincWriter, logger: SeedLogger = console) {
  logger.log(`Seeding ${LAB_LIBRARY.length} LabLoinc entries...`)
  let coded = 0
  let intentionallyUncoded = 0
  for (const lab of LAB_LIBRARY) {
    const loincCode = LOINC_CODES[lab.name]
    if (!loincCode) {
      const reason = INTENTIONALLY_UNCODED[lab.name]
      if (!reason) throw new Error(`Missing LOINC code for ${lab.name}`)
      intentionallyUncoded++
      logger.log(`Intentionally uncoded: ${lab.name}. ${reason}`)
      continue
    }
    await prisma.labLoinc.upsert({
      where: { name: lab.name },
      update: {
        loincCode,
        unitCanon: lab.unit,
        referenceLow: lab.refLow ?? null,
        referenceHigh: lab.refHigh ?? null,
      },
      create: {
        name: lab.name,
        loincCode,
        unitCanon: lab.unit,
        referenceLow: lab.refLow ?? null,
        referenceHigh: lab.refHigh ?? null,
      },
    })
    coded++
  }
  logger.log(`Done. ${coded} coded, ${intentionallyUncoded} intentionally uncoded.`)
  return { coded, intentionallyUncoded }
}

async function main() {
  const { PrismaClient } = await import("../src/generated/prisma/client")
  const { PrismaPg } = await import("@prisma/adapter-pg")
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
  const prisma = new PrismaClient({
    adapter,
  } satisfies import("../src/generated/prisma/client").Prisma.PrismaClientOptions)
  try {
    await seedLabLoinc(prisma)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error)
    process.exit(1)
  })
}

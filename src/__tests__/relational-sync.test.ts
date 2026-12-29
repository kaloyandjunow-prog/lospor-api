import { beforeEach, describe, expect, it, vi } from "vitest"

const logAuditMock = vi.fn()

vi.mock("@/lib/audit", () => ({ logAudit: logAuditMock }))

type Delegate = {
  deleteMany: ReturnType<typeof vi.fn>
  createMany: ReturnType<typeof vi.fn>
}

function delegate(): Delegate {
  return {
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    createMany: vi.fn().mockResolvedValue({ count: 0 }),
  }
}

function makeDb(caseRow: Record<string, unknown>, complicationEvents: unknown[] = []) {
  const { preop, intraop, postop, ...caseRecord } = caseRow
  return {
    caseEvent: {
      findMany: vi.fn().mockResolvedValue(complicationEvents),
    },
    case: {
      findUnique: vi.fn().mockResolvedValue(caseRecord),
      update: vi.fn().mockResolvedValue({}),
    },
    preoperativeAssessment: {
      findUnique: vi.fn().mockResolvedValue(preop ?? null),
    },
    intraoperativeRecord: {
      findUnique: vi.fn().mockResolvedValue(intraop ?? null),
    },
    postoperativeRecord: {
      findUnique: vi.fn().mockResolvedValue(postop ?? null),
    },
    conceptMap: {
      findMany: vi.fn().mockResolvedValue([
        { domain: "condition", sourceVocabulary: "ICD10", sourceCode: "K35", standardConceptId: 12345, mappingStatus: "MAPPED" },
        { domain: "condition", sourceVocabulary: "ICD10", sourceCode: "E11.2", standardConceptId: null, standardConceptIds: [201826, 443731], mappingStatus: "MAPPED" },
        { domain: "procedure", sourceVocabulary: "LOSPOR_PROCEDURE", sourceCode: "APPY", standardConceptId: 23456, mappingStatus: "MAPPED" },
        { domain: "procedure", sourceVocabulary: "ICD10PCS", sourceCode: "0FT44ZZ", standardConceptId: 2753505, mappingStatus: "MAPPED" },
        { domain: "procedure", sourceVocabulary: "LOSPOR_PROCEDURE_GROUP", sourceCode: "Cholecystectomy", standardConceptId: null, mappingStatus: "SOURCE_ONLY" },
        { domain: "measurement", sourceVocabulary: "LOINC", sourceCode: "718-7", standardConceptId: 3000963, mappingStatus: "MAPPED" },
        { domain: "measurement", sourceVocabulary: "NHIS_CL024", sourceCode: "03-019-00", standardConceptId: 3019550, mappingStatus: "MANUALLY_CURATED" },
        { domain: "measurement", sourceVocabulary: "NHIS_CL024", sourceCode: "00-00E-00", standardConceptId: null, mappingStatus: "SOURCE_ONLY" },
        { domain: "drug", sourceVocabulary: "ATC", sourceCode: "N05BA01", standardConceptId: 19019905, mappingStatus: "MAPPED" },
        { domain: "drug", sourceVocabulary: "ATC", sourceCode: "N05CD08", standardConceptId: 708298, mappingStatus: "MAPPED" },
        // Combination products (9.13.3): C09DA03's own "Maps to" is valsartan only.
        { domain: "drug", sourceVocabulary: "ATC", sourceCode: "C09DA03", standardConceptId: 1308842, mappingStatus: "MAPPED" },
        { domain: "drug", sourceVocabulary: "LOSPOR_DRUG_COMBINATION", sourceCode: "C09DA03|hydrochlorothiazide+valsartan", standardConceptId: 40045128, mappingStatus: "MAPPED" },
        { domain: "drug", sourceVocabulary: "LOSPOR_DRUG_COMBINATION", sourceCode: "J01CR02|amoxicillin+clavulanic acid", standardConceptId: null, standardConceptIds: [1713332, 1759842], mappingStatus: "MAPPED" },
        { domain: "drug", sourceVocabulary: "LOSPOR_DRUG_COMBINATION", sourceCode: "C09DA03|indapamide+valsartan", standardConceptId: null, mappingStatus: "SOURCE_ONLY" },
        { domain: "drug", sourceVocabulary: "LOSPOR_DRUG_COMBINATION", sourceCode: "C09DA01|hydrochlorothiazide+losartan", standardConceptId: 99, mappingStatus: "REJECTED" },
        { domain: "drug", sourceVocabulary: "ATC", sourceCode: "C09DA01", standardConceptId: 1367500, mappingStatus: "MAPPED" },
        { domain: "procedure", sourceVocabulary: "LOSPOR_VASCULAR_ACCESS", sourceCode: "IJ", standardConceptId: 433590, mappingStatus: "MAPPED" },
      ]),
    },
    labLoinc: {
      findMany: vi.fn().mockResolvedValue([
        { name: "Hemoglobin", loincCode: "718-7", unitCanon: "g/L", referenceLow: 120, referenceHigh: 160 },
        { name: "D-dimer", loincCode: "48065-7", unitCanon: "mg/L FEU", referenceLow: null, referenceHigh: 0.5 },
      ]),
    },
    preopDiagnosis: delegate(),
    preopProcedure: delegate(),
    performedProcedure: delegate(),
    comorbidity: delegate(),
    labResult: delegate(),
    medication: delegate(),
    vascularAccess: delegate(),
    premedicationAdministration: delegate(),
    caseComplication: delegate(),
    caseSelection: delegate(),
    clinicalFieldStatus: delegate(),
  }
}

function makeCaseRow() {
  return {
    status: "IN_PROGRESS",
    preop: {
      id: "preop-1",
      ageYears: 14,
      sex: "MALE",
      heightCm: 165,
      weightKg: 60,
      bmi: 22,
      bloodType: "A",
      rhFactor: "POS",
      diagnosesJson: [
        { code: "K35", label: "Acute appendicitis", labelEn: "Acute appendicitis", labelBg: "Остър апендицит", system: "ICD10", source: "ai-scan" },
        { code: "Z99", label: "Source-only diagnosis" },
        { label: "Uncoded diagnosis" },
      ],
      proceduresJson: [
        { code: "APPY", group: "Appendectomy", domain: "LOSPOR_PROCEDURE", description: "Laparoscopic appendectomy", source: "manual" },
      ],
      comorbidities: [
        { code: "K35", label: "Appendicitis history", labelEn: "Appendicitis history", source: "import" },
      ],
      labResults: [
        { test: "Hemoglobin", value: "180", unit: "g/L", source: "scan", takenAt: "2026-08-01T09:00:00.000Z" },
        { test: "Unknown lab", value: "7", unit: "x", takenAt: "not-a-date" },
      ],
      currentMedications: JSON.stringify([
        { label: "Diazepam", inn: "diazepam", atc: "N05BA01", dose: "5 mg", route: "PO", frequency: "night", source: "ai-scan" },
      ]),
      allergies: true,
      allergyDetails: "Penicillin",
      latexAllergy: false,
      familyAnesthesiaProblems: false,
      familyAnesthesiaDetails: "ignore when false",
      dentalProsthetics: false,
      looseTeeth: false,
      smoking: false,
      substanceAbuse: false,
      bpSystolic: 126,
      bpDiastolic: 74,
      heartRate: 82,
      spO2: 99,
      temperature: 36.7,
      respiratoryRate: 14,
      bpUnobtainable: false,
      heartRateUnobtainable: false,
      spO2Unobtainable: false,
      temperatureUnobtainable: false,
      respiratoryRateUnobtainable: false,
      mallampati: "I",
      mouthOpeningCm: 4,
      thyromental: ">9",
      neckMobility: "normal",
      upperLipBiteTest: "I",
      retrognathia: false,
      prominentIncisors: false,
      facialHair: false,
      difficultAirwayHistory: false,
      difficultAirwayNotes: null,
      cormackLehane: null,
      airwayUnobtainable: false,
      asaScore: "I",
      elective: true,
      emergencySurgery: false,
      highRiskSurgery: false,
      rcriIschemicHeart: false,
      rcriCHF: false,
      rcriCVD: false,
      rcriInsulinDM: false,
      rcriCreatinine: false,
      rcriScore: 0,
      gutaScore: 0,
      apfelScore: 1,
      apfelPONVHistory: false,
      apfelPostopOpioids: true,
      stopBangScore: 1,
      stopbangSnoring: false,
      stopbangTired: false,
      stopbangObserved: false,
      stopbangBP: false,
      stopbangNeck: false,
      teamNotes: "",
      physicalExamReport: "",
      notes: "",
      aiOptIn: true,
    },
    intraop: {
      id: "intraop-1",
      startTime: new Date("2026-06-01T08:00:00Z"),
      endTime: new Date("2026-06-01T09:00:00Z"),
      durationMinutes: 60,
      monthYear: "2026-06",
      vascularAccesses: [
        { site: "IJ", siteLabel: "Internal jugular", size: "18", sizeUnit: "G", depthCm: "8", lumens: "2", preexisting: true },
      ],
      positions: ["supine"],
      techniques: ["general"],
      airwayTools: ["video"],
      airwayDevices: ["ett"],
      ventilationModes: ["ippv"],
      airwayDevice: "ett",
      airwayNotes: "",
      cormackLehane: "I",
      peepCmH2O: 5,
      ippv: true,
      labResults: [
        { test: "Hemoglobin", value: "88", unit: "g/L", takenAt: "2026-06-01T08:40:00.000Z", source: "manual" },
      ],
      jetVentilation: false,
      fob: false,
      premedicationEvening: "Midazolam 2 mg PO",
      premedicationMorning: "",
      drugsAdministered: [],
      crystalloidsMl: 500,
      colloidsMl: 0,
      bloodMl: 0,
      bloodProductsNote: "",
      urineMl: 100,
      timeSeriesData: [],
      keyEvents: {},
      complications: "Laryngospasm - brief desaturation",
      ecg: true,
      spO2Monitor: true,
      nbpMonitor: true,
      etco2Monitor: true,
      tempMonitor: true,
      invasiveBP: false,
      cvpMonitor: false,
      bloodGasMonitor: false,
      neuroMonitor: false,
      paCatheter: false,
      tee: false,
      bis: false,
      entropyMonitor: false,
      nirsMonitor: false,
      evokedPotentials: false,
      tofMonitor: false,
      urinaryCatheter: true,
      stomachTube: false,
    },
    postop: {
      id: "postop-1",
      aldreteActivity: 2,
      aldreteRespiration: 2,
      aldreteCirculation: 2,
      aldreteConsciousness: 2,
      aldreteSpO2: 2,
      aldreteTotal: 10,
      recoveryBpSystolic: 120,
      recoveryBpDiastolic: 70,
      recoveryHeartRate: 80,
      recoverySpO2: 98,
      temperatureCelsius: 36.8,
      painScoreNRS: 2,
      ponv: false,
      recoveryBpUnobtainable: false,
      recoveryHeartRateUnobtainable: false,
      recoverySpO2Unobtainable: false,
      recoveryTemperatureUnobtainable: false,
      disposition: "WARD",
      dispositionNotes: "",
      handoverItems: ["pain"],
      complications: "PONV",
    },
  }
}

describe("syncCaseRelational", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("mirrors canonical clinical JSON into mapped relational rows", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const db = makeDb(makeCaseRow())

    await syncCaseRelational(db as never, "case-1")

    expect(db.case.update).toHaveBeenCalledWith({
      where: { id: "case-1" },
      data: { relationalRevision: { increment: 1 } },
    })
    expect(db.preopDiagnosis.deleteMany).toHaveBeenCalledWith({ where: { preopId: "preop-1" } })
    expect(db.preopDiagnosis.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          code: "K35",
          label: "Acute appendicitis",
          sourceVocabulary: "ICD10",
          sourceCode: "K35",
          standardConceptId: 12345,
          mappingStatus: "MAPPED",
          ordinal: 0,
          // Clinical provenance of the diagnosis item, distinct from `source`
          // (sync-audit metadata, asserted below) which never varies per row.
          clinicalSource: "ai-scan",
        }),
        expect.objectContaining({
          code: "Z99",
          sourceVocabulary: "ICD10",
          sourceCode: "Z99",
          standardConceptId: null,
          mappingStatus: "SOURCE_ONLY",
          ordinal: 1,
          clinicalSource: null,
        }),
        expect.objectContaining({
          code: null,
          sourceVocabulary: null,
          sourceCode: null,
          standardConceptId: null,
          mappingStatus: "UNMAPPED",
          ordinal: 2,
          clinicalSource: null,
        }),
      ],
    })
    // source is sync-audit metadata (always "relational-sync") and must not
    // have been overwritten by wiring clinicalSource through.
    expect(db.preopDiagnosis.createMany.mock.calls[0][0].data.every(
      (row: { source: string }) => row.source === "relational-sync",
    )).toBe(true)
    expect(db.preopProcedure.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          code: "APPY",
          group: "Appendectomy",
          domain: "LOSPOR_PROCEDURE",
          sourceVocabulary: "LOSPOR_PROCEDURE",
          sourceCode: "APPY",
          standardConceptId: 23456,
          mappingStatus: "MAPPED",
          clinicalSource: "manual",
        }),
      ],
    })
    expect(db.comorbidity.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ code: "K35", label: "Appendicitis history", clinicalSource: "import" }),
      ],
    })
    expect(db.labResult.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          test: "Hemoglobin",
          valueNum: 180,
          unitCanon: "g/L",
          loincCode: "718-7",
          abnormalFlag: "high",
          standardConceptId: 3000963,
          mappingStatus: "MAPPED",
          source: "scan",
          takenAt: new Date("2026-08-01T09:00:00.000Z"),
        }),
        expect.objectContaining({
          test: "Unknown lab",
          loincCode: null,
          unitCanon: null,
          mappingStatus: "UNMAPPED",
          // An unparseable takenAt must resolve to null, never to the raw
          // string or a fabricated "now".
          takenAt: null,
        }),
      ],
    })
    expect(db.medication.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          kind: "CURRENT",
          nameRaw: "Diazepam",
          atcCode: "N05BA01",
          standardConceptId: 19019905,
          mappingStatus: "MAPPED",
          clinicalSource: "ai-scan",
        }),
        expect.objectContaining({
          kind: "ALLERGY",
          nameRaw: "Penicillin",
          // Typed, and read as the group (10.22.0).
          sourceVocabulary: "LOSPOR_ALLERGEN",
          sourceCode: "PENICILLINS",
          standardConceptId: 4240903,
          mappingStatus: "MANUALLY_CURATED",
          // No source on this allergy item in the fixture — must be null,
          // never defaulted to the sync-audit "relational-sync" value.
          clinicalSource: null,
        }),
      ]),
    })
    expect(db.vascularAccess.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          site: "IJ",
          siteLabel: "Internal jugular",
          depthCm: "8",
          lumens: "2",
          preexisting: true,
          standardConceptId: 433590,
          mappingStatus: "MAPPED",
        }),
      ],
    })
    expect(db.caseComplication.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ caseId: "case-1", section: "intraop", label: "Laryngospasm", note: "brief desaturation" }),
      ],
    })
    expect(db.caseComplication.createMany).toHaveBeenLastCalledWith({
      data: [
        expect.objectContaining({ caseId: "case-1", section: "postop", label: "PONV", note: null }),
      ],
    })
    expect(db.clinicalFieldStatus.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ caseId: "case-1", section: "preop", fieldKey: "ageYears", presence: "PRESENT" }),
        expect.objectContaining({ caseId: "case-1", section: "preop", fieldKey: "familyAnesthesiaDetails", presence: "NOT_DOCUMENTED" }),
        expect.objectContaining({ caseId: "case-1", section: "intraop", fieldKey: "monitoring", presence: "PRESENT" }),
      ]),
      skipDuplicates: true,
    })
    expect(db.preopDiagnosis.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(db.preopDiagnosis.createMany.mock.invocationCallOrder[0])
    expect(db.clinicalFieldStatus.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(db.clinicalFieldStatus.createMany.mock.invocationCallOrder[0])
  })

  it("persists both NHIS and LOINC identifiers without inventing one for source-only assays", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const row = makeCaseRow()
    ;(row.preop as unknown as { labResults: Record<string, unknown>[] }).labResults = [
      {
        test: "Sodium (Na⁺)", value: "140", unit: "mmol/L", source: "import",
        sourceVocabulary: "NHIS_CL024", sourceCode: "03-019-00", loincCode: "2951-2",
      },
      {
        test: "D-dimer", value: "7", unit: "ng/L", source: "import",
        sourceVocabulary: "NHIS_CL024", sourceCode: "00-00E-00", loincCode: null,
        unconverted: true,
      },
    ]
    row.intraop.labResults = []
    const db = makeDb(row)

    await syncCaseRelational(db as never, "case-1")

    expect(db.labResult.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          test: "Sodium (Na⁺)",
          sourceVocabulary: "NHIS_CL024",
          sourceCode: "03-019-00",
          loincCode: "2951-2",
          standardConceptId: 3019550,
          mappingStatus: "MANUALLY_CURATED",
        }),
        expect.objectContaining({
          test: "D-dimer",
          sourceVocabulary: "NHIS_CL024",
          sourceCode: "00-00E-00",
          loincCode: null,
          standardConceptId: null,
          mappingStatus: "SOURCE_ONLY",
          unitCanon: null,
        }),
      ],
    })
  })
  it("codes an exact operation by ICD-10-PCS, a group alone by its name, and an import by its vocabulary", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const row = makeCaseRow()
    row.preop.proceduresJson = [
      {
        label: "Cholecystectomy", code: "0FT44ZZ", system: "ICD-10-PCS", group: "Cholecystectomy",
        domain: "Hepatobiliary System and Pancreas", description: "Resection of Gallbladder, Percutaneous Endoscopic Approach",
        sub: "0FT44ZZ · Resection of Gallbladder, Percutaneous Endoscopic Approach", source: "manual",
      },
      { label: "Cholecystectomy", code: "Cholecystectomy", system: "LOSPOR_PROCEDURE_GROUP", group: "Cholecystectomy", source: "manual" },
      {
        label: "Cholecystectomy", group: "Cholecystectomy", code: "30445-00", system: "urn:bg:ksmp", sourceVocabulary: "KSMP",
        sourceLabel: "Лапароскопска холецистектомия", suggestedCodes: ["0FB44ZZ", "0FT44ZZ"], source: "import",
      },
    ] as never
    const db = makeDb(row)

    await syncCaseRelational(db as never, "case-1")

    expect(db.preopProcedure.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          code: "0FT44ZZ", group: "Cholecystectomy",
          description: "Resection of Gallbladder, Percutaneous Endoscopic Approach",
          sourceVocabulary: "ICD10PCS", sourceCode: "0FT44ZZ", standardConceptId: 2753505, mappingStatus: "MAPPED",
        }),
        expect.objectContaining({
          code: "Cholecystectomy", group: "Cholecystectomy",
          sourceVocabulary: "LOSPOR_PROCEDURE_GROUP", sourceCode: "Cholecystectomy", standardConceptId: null, mappingStatus: "SOURCE_ONLY",
        }),
        // An imported КСМП code is filed as КСМП, with the group it was crosswalked to.
        expect.objectContaining({
          code: "30445-00", group: "Cholecystectomy", clinicalSource: "import",
          sourceVocabulary: "KSMP", sourceCode: "30445-00", standardConceptId: null, mappingStatus: "SOURCE_ONLY",
        }),
      ],
    })
  })

  it("keeps every concept of a diagnosis OMOP decomposes, and none for a plain one", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const row = makeCaseRow()
    row.preop.diagnosesJson = [
      { code: "E11.2", label: "Type 2 diabetes with kidney complications", system: "ICD-10" },
      { code: "K35", label: "Acute appendicitis", system: "ICD10" },
    ] as never
    const db = makeDb(row)

    await syncCaseRelational(db as never, "case-1")

    expect(db.preopDiagnosis.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ sourceCode: "E11.2", standardConceptId: null, standardConceptIds: [201826, 443731], mappingStatus: "MAPPED" }),
        expect.objectContaining({ sourceCode: "K35", standardConceptId: 12345, standardConceptIds: [] }),
      ],
    })
  })

  it("maps a combination product to its combination concept or its ingredients, never to one ingredient", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const row = makeCaseRow()
    row.preop.currentMedications = JSON.stringify([
      { label: "Valsartan, Hydrochlorothiazide 160 mg/12,5 mg", inn: "Valsartan, Hydrochlorothiazide", atcCode: "C09DA03" },
      { label: "Amoxicillin/Clavulanic acid", inn: "Amoxicillin/ Clavulanic acid", atcCode: "j01cr02" },
      { label: "Valomindo", inn: "Valsartan, Indapamide", atcCode: "C09DA03" },
      { label: "Valsartan 80 mg", inn: "Valsartan", atcCode: "C09DA03" },
      { label: "Lorista H", inn: "Losartan, Hydrochlorothiazide", atcCode: "C09DA01" },
    ]) as never
    const db = makeDb(row)

    await syncCaseRelational(db as never, "case-1")

    const saved = db.medication.createMany.mock.calls[0][0].data.filter((m: { kind: string }) => m.kind === "CURRENT")
    expect(saved.map((m: Record<string, unknown>) => [m.sourceVocabulary, m.sourceCode, m.standardConceptId, m.standardConceptIds, m.mappingStatus])).toEqual([
      // Its own Clinical Drug Form, with the ATC code still the source.
      ["ATC", "C09DA03", 40045128, [], "MAPPED"],
      // No combination concept fits: every ingredient, one export row each.
      ["ATC", "J01CR02", null, [1713332, 1759842], "MAPPED"],
      // Only part of it named: concept 0, not valsartan alone.
      ["ATC", "C09DA03", null, [], "SOURCE_ONLY"],
      // A single substance is not a combination: its ATC code decides.
      ["ATC", "C09DA03", 1308842, [], "MAPPED"],
      // A rejected combination mapping is never applied; the ATC code decides.
      ["ATC", "C09DA01", 1367500, [], "MAPPED"],
    ])
  })

  it("codes each premedication as its drug, under the day it was given", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const row = makeCaseRow()
    row.intraop.premedicationEvening = "N/A"
    row.intraop.premedicationMorning = "Midazolam 7.5 mg Buccal; Sodium citrate 30 mL PO" as never
    const db = makeDb(row)

    await syncCaseRelational(db as never, "case-1")

    expect(db.premedicationAdministration.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          phase: "MORNING", nameRaw: "Midazolam 7.5 mg Buccal", inn: "Midazolam", atcCode: "N05CD08",
          dose: "7.5 mg", route: "Buccal", sourceVocabulary: "ATC", sourceCode: "N05CD08", standardConceptId: 708298, mappingStatus: "MAPPED",
        }),
        // Coded by name: its only ATC code is an irrigation solution.
        expect.objectContaining({
          phase: "MORNING", inn: "Sodium citrate", atcCode: null, dose: "30 mL", route: "PO",
          sourceVocabulary: "LOSPOR_DRUG_RAW", sourceCode: "Sodium citrate", standardConceptId: 977968, mappingStatus: "MANUALLY_CURATED",
        }),
      ],
    })
  })

  it("does not append stale rows when sections are empty", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const row = makeCaseRow()
    row.preop.diagnosesJson = []
    row.preop.proceduresJson = []
    row.preop.comorbidities = []
    row.preop.labResults = []
    row.preop.currentMedications = ""
    row.preop.allergyDetails = ""
    row.intraop.vascularAccesses = []
    row.intraop.complications = ""
    row.postop.complications = ""
    const db = makeDb(row)

    await syncCaseRelational(db as never, "case-1")

    expect(db.preopDiagnosis.createMany).toHaveBeenCalledWith({ data: [] })
    expect(db.preopProcedure.createMany).toHaveBeenCalledWith({ data: [] })
    expect(db.comorbidity.createMany).toHaveBeenCalledWith({ data: [] })
    expect(db.labResult.createMany).toHaveBeenCalledWith({ data: [] })
    expect(db.medication.createMany).toHaveBeenCalledWith({ data: [] })
    expect(db.vascularAccess.createMany).toHaveBeenCalledWith({ data: [] })
    expect(db.caseComplication.createMany).toHaveBeenNthCalledWith(1, { data: [] })
    expect(db.caseComplication.createMany).toHaveBeenNthCalledWith(2, { data: [] })
  })

  it("records an audit event when best-effort sync fails", async () => {
    const { syncCaseRelationalSafe } = await import("@/lib/relational-sync")
    const db = makeDb(makeCaseRow())
    db.case.findUnique.mockRejectedValue(new Error("database unavailable"))

    await syncCaseRelationalSafe(db as never, "case-1", "user-1")
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(logAuditMock).toHaveBeenCalledWith(
      "user-1",
      "RELATIONAL_SYNC_FAILED",
      "case-1",
      { failureStage: "RELATIONAL_PROJECTION" },
    )
    expect(logAuditMock.mock.calls[0]?.[3]).not.toHaveProperty("error")
  })
})

describe("concept mapping provenance", () => {
  // getConceptMap caches the whole map in module scope, so each case needs a
  // fresh module or it resolves against whatever a previous test loaded.
  beforeEach(() => { vi.resetModules() })

  const db = (rows: Record<string, unknown>[]) => ({
    conceptMap: { findMany: vi.fn().mockResolvedValue(rows) },
  }) as never

  it("applies a mapping a human curated, like any other mapping", async () => {
    const { resolveDrugConcept } = await import("@/lib/relational-sync")
    const resolved = await resolveDrugConcept(db([
      { domain: "drug", sourceVocabulary: "ATC", sourceCode: "N01AH01", standardConceptId: 1154029, mappingStatus: "MANUALLY_CURATED" },
    ]), "N01AH01", null, "Fentanyl")
    // The concept applies either way. What changes is that the export can now
    // say a clinician chose it, instead of presenting a string-similarity
    // match and a signed-off mapping as the same claim.
    expect(resolved.standardConceptId).toBe(1154029)
    expect(resolved.mappingStatus).toBe("MANUALLY_CURATED")
  })

  it("never applies the concept named by a rejected mapping", async () => {
    const { resolveDrugConcept } = await import("@/lib/relational-sync")
    const resolved = await resolveDrugConcept(db([
      { domain: "drug", sourceVocabulary: "ATC", sourceCode: "N01AH01", standardConceptId: 999999, mappingStatus: "REJECTED" },
    ]), "N01AH01", null, "Fentanyl")
    // The row is kept so the rejection is remembered and the same candidate is
    // not proposed again on the next review pass -- but applying the concept
    // would defeat the entire point of having rejected it.
    expect(resolved.standardConceptId).toBeNull()
    expect(resolved.mappingStatus).toBe("REJECTED")
  })

  it("keeps rejected distinct from never-looked-at", async () => {
    const { resolveDrugConcept } = await import("@/lib/relational-sync")
    const unseen = await resolveDrugConcept(db([]), "N01AH01", null, "Fentanyl")
    // Both end with no concept, but they are different states of the work: one
    // is a decision, the other is a backlog item.
    expect(unseen.mappingStatus).toBe("SOURCE_ONLY")
  })
})

describe("laboratory draws taken during a case", () => {
  it("mirrors them under the intraoperative record, not the preoperative one", async () => {
    // The two sections share the LabResult table, so the sweep before each
    // write has to be scoped by parent. Scoping it by caseId would delete the
    // patient's preoperative labs every time an intraoperative draw was saved.
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const caseRow = makeCaseRow()
    const db = makeDb(caseRow)

    await syncCaseRelational(db as never, "case-1")

    expect(db.labResult.deleteMany).toHaveBeenCalledWith({ where: { intraopId: "intraop-1" } })
    expect(db.labResult.deleteMany).toHaveBeenCalledWith({ where: { preopId: "preop-1" } })

    const intraopWrite = db.labResult.createMany.mock.calls
      .map((call: unknown[]) => (call[0] as { data: Record<string, unknown>[] }).data)
      .find((rows: Record<string, unknown>[]) => rows.some(row => row.section === "intraop"))

    expect(intraopWrite, "an intraoperative draw must be mirrored").toBeDefined()
    expect(intraopWrite![0]).toEqual(expect.objectContaining({
      section: "intraop",
      intraopId: "intraop-1",
      // Null, not the preop id: a result belongs to one parent or the other.
      preopId: null,
      test: "Hemoglobin",
      valueNum: 88,
      // The draw time survives, which is the whole point of intraop labs.
      takenAt: new Date("2026-06-01T08:40:00.000Z"),
    }))
  })
})

describe("timed complications (10.1.0)", () => {
  it("mirror each complication event with its time, its episode end and its event, after the old text items", async () => {
    const { syncCaseRelational } = await import("@/lib/relational-sync")
    const caseRow = makeCaseRow()
    const db = makeDb(caseRow, [
      { logicalId: "c-2", version: 1, metadataJson: { id: "c-2", type: "complication", label: "Bradycardia", ts: "2026-06-01T09:30:00.000Z" } },
      { logicalId: "c-1", version: 1, metadataJson: { id: "c-1", type: "complication", label: "Hypotension", ts: "2026-06-01T09:00:00.000Z", endTs: "2026-06-01T09:20:00.000Z" } },
      { logicalId: "c-1", version: 2, metadataJson: { id: "c-1", type: "complication", label: "Hypotension", ts: "2026-06-01T09:00:00.000Z", endTs: "2026-06-01T09:25:00.000Z" } },
    ])

    await syncCaseRelational(db as never, "case-1")

    expect(db.caseEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { caseId: "case-1", status: "active", type: "complication" },
    }))
    const rows = db.caseComplication.createMany.mock.calls
      .map((call: unknown[]) => (call[0] as { data: Record<string, unknown>[] }).data)
      .find((data: Record<string, unknown>[]) => data.some(row => row.section === "intraop"))!
    const timed = rows.filter(row => row.eventId)
    expect(timed.map(row => [row.label, row.eventId])).toEqual([["Hypotension", "c-1"], ["Bradycardia", "c-2"]])
    expect(timed[0]).toEqual(expect.objectContaining({
      timestamp: new Date("2026-06-01T09:00:00.000Z"),
      endTimestamp: new Date("2026-06-01T09:25:00.000Z"),
      sourceVocabulary: "LOSPOR_COMPLICATION",
      sourceCode: "Hypotension",
    }))
    expect(timed[1].endTimestamp).toBeNull()
    const legacy = rows.filter(row => !row.eventId)
    expect(legacy.length).toBeGreaterThan(0)
    expect(Number(timed[0].ordinal)).toBe(legacy.length)
  })
})

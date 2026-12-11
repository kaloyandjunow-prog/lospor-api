import { startsWithKnownMedicine } from "@lospor/core/medications"
import { medicationRows } from "@lospor/core/vocabulary/medications"
import type { Prisma } from "@/generated/prisma/client"
import { EVENT_FREE_TEXT_KEYS } from "@/lib/clinical-pii"
import { redactText } from "@/lib/pii-check"
import { isTypedMedication } from "@lospor/core/preop-orders"

type ExportRow = Prisma.CaseGetPayload<{ select: typeof CASE_SELECT }>

// Redacts the free-text fields this export actually selects — scalar String
// fields a clinician can type into directly, plus the freeform keyEvents
// JSON blob and each CaseEvent's label/value. Coded fields (comorbidities,
// diagnosesJson, proceduresJson, labRows) are left untouched: they're
// structured vocabulary entries, and blanket-redacting them would corrupt
// legitimate two-word diagnosis/institution labels via the name-pattern check.
//
// That reasoning was right but was applied only to the JSON columns. The
// scalar columns below hold the *same* clinical vocabulary, and they were
// going through the full name-pattern check — so a register received
// "[REDACTED]" where a diagnosis belonged ("Acute Cholecystitis" and
// "Sodium Chloride" both read as names). They now use nameHeuristic: false,
// which keeps every structural check — EGN, long numbers, dates, email — and
// drops only the two-capitalised-words guess that cannot tell a disease from
// a patient. Genuine prose keeps the guess on.
//
// 9.14.2: free text only. Coded fields now pass through as they are: the
// structural checks still ran on them, and a diagnosis or drug name is not where
// a patient's identity is written. Every free-text field keeps every rule, the
// name rule included -- on a hospital appliance identifying text is no longer
// refused at save, so this is where it is cleaned.
export function redactExportRow(c: ExportRow) {
  return {
    ...c,
    preop: c.preop ? {
      ...c.preop,
      // Coded clinical vocabulary (diagnosis, procedure, allergy and medication
      // lists, medication names picked from the drug list) passes through.
      // Free prose written by a clinician, so it goes through the same
      // redaction as every other note before it can leave.
      familyAnesthesiaDetails: c.preop.familyAnesthesiaDetails ? redactText(c.preop.familyAnesthesiaDetails) : c.preop.familyAnesthesiaDetails,
      difficultAirwayNotes: c.preop.difficultAirwayNotes ? redactText(c.preop.difficultAirwayNotes) : c.preop.difficultAirwayNotes,
      // A typed answer to a catalogue question leaves as the observation's
      // value. The server accepts any string for it, so it is prose as far as
      // this export can tell, and it was the one written field that left
      // uncleaned. Option keys and states are coded and pass through.
      assessmentAnswers: (c.preop.assessmentAnswers ?? []).map(answer => ({
        ...answer,
        valueText: answer.valueText ? redactText(answer.valueText) : answer.valueText,
      })),
      // A medication picked from the drug list is a drug name. One typed as
      // written (10.6.0) -- no ATC code, no INN -- can say anything, so it is
      // cleaned of ЕГН, long numbers, dates and email. The name guess (two
      // capitalised words) would also erase a trade name -- "Prestarium Neo"
      // -- so it stands down when the text starts with a medicine the list
      // knows, and stays on for anything else ("Ivan Petrov").
      medications: (c.preop.medications ?? []).map(row => isTypedMedication(row) && row.nameRaw
        ? { ...row, nameRaw: redactText(row.nameRaw, { nameHeuristic: !startsWithKnownMedicine(medicationRows(), row.nameRaw) }) }
        : row),
      // A diagnosis or comorbidity typed as written (10.9.0) has no code and can say anything, a name or an ЕГН included: it is
      // cleaned the same way. A coded one is vocabulary and passes through.
      diagnoses: (c.preop.diagnoses ?? []).map(row => isTypedCondition(row) ? redactConditionLabels(row) : row),
      comorbidityRows: (c.preop.comorbidityRows ?? []).map(row => isTypedCondition(row) ? redactConditionLabels(row) : row),
    } : c.preop,
    events: (c.events ?? []).map(e => ({
      ...e,
      // label is the coded event/drug name and passes through; value is
      // whatever was recorded against it.
      value: e.value ? redactText(e.value) : e.value,
    })),
    complications: (c.complications ?? []).map(comp => ({
      ...comp,
      note: comp.note ? redactText(comp.note) : comp.note,
    })),
    intraop: c.intraop ? {
      ...c.intraop,
      complications: c.intraop.complications ? redactText(c.intraop.complications) : c.intraop.complications,
      premedicationEvening: c.intraop.premedicationEvening ? redactText(c.intraop.premedicationEvening) : c.intraop.premedicationEvening,
      premedicationMorning: c.intraop.premedicationMorning ? redactText(c.intraop.premedicationMorning) : c.intraop.premedicationMorning,
      keyEvents: redactEventFreeText(c.intraop.keyEvents),
    } : c.intraop,
  }
}

/** A diagnosis or comorbidity with no code of any kind: typed as written. */
function isTypedCondition(row: { code?: unknown; sourceCode?: unknown; icd10Code?: unknown }): boolean {
  const filled = (value: unknown) => typeof value === "string" && value.trim() !== ""
  return !filled(row.code) && !filled(row.sourceCode) && !filled(row.icd10Code)
}

function redactConditionLabels<T extends { label?: string | null; labelEn?: string | null; labelBg?: string | null }>(row: T): T {
  const clean = (text: string | null | undefined) => (text ? redactText(text) : text)
  return { ...row, label: clean(row.label), labelEn: clean(row.labelEn), labelBg: clean(row.labelBg) }
}

/**
 * The intraop event log with only its typed parts cleaned. Scrubbing every
 * string in it also scrubbed drug names, event labels and units (9.14.2).
 */
export function redactEventFreeText<T>(keyEvents: T): T {
  const clean = (event: unknown): unknown => {
    if (!event || typeof event !== "object" || Array.isArray(event)) return event
    const out: Record<string, unknown> = { ...(event as Record<string, unknown>) }
    for (const key of EVENT_FREE_TEXT_KEYS) {
      if (typeof out[key] === "string" && out[key]) out[key] = redactText(out[key] as string)
    }
    return out
  }
  if (Array.isArray(keyEvents)) return keyEvents.map(clean) as T
  if (keyEvents && typeof keyEvents === "object" && Array.isArray((keyEvents as { log?: unknown }).log)) {
    return { ...(keyEvents as object), log: (keyEvents as unknown as { log: unknown[] }).log.map(clean) } as T
  }
  return keyEvents
}

export const CASE_SELECT = {
  id: true, researchId: true, createdAt: true, status: true, clinicalMode: true, clinicalRulesVersion: true,
  institutionId: true,
  // A cancelled procedure (10.0.0): exported with its cancellation.
  cancelledAt: true, cancellationReason: true,
  user: { select: { institution: { select: { name: true } } } },
  fieldStatuses: {
    select: { section: true, fieldKey: true, presence: true },
  },
  selections: {
    select: { section: true, category: true, value: true, ordinal: true, sourceVocabulary: true, sourceCode: true, standardConceptId: true, mappingStatus: true, },
    orderBy: [{ section: "asc" }, { category: "asc" }, { ordinal: "asc" }],
  },
  complications: {
    select: { section: true, label: true, note: true, timestamp: true, endTimestamp: true, source: true, suggestion: true, ordinal: true, sourceVocabulary: true, sourceCode: true, standardConceptId: true, mappingStatus: true, },
    orderBy: [{ section: "asc" }, { ordinal: "asc" }],
  },
  events: {
    where: { status: "active" },
    select: {
      type: true,
      timestamp: true,
      label: true,
      value: true,
      unit: true,
      systolic: true,
      diastolic: true,
      heartRate: true,
      spO2: true,
      etco2: true,
      temp: true,
      bis: true,
      tofRatio: true,
      cvp: true,
      ibpSystolic: true,
      ibpDiastolic: true,
      ibpMap: true,
      nibpMap: true,
      fgfLitersPerMin: true,
      carrierGas: true,
      fio2Percent: true,
      fiAirPercent: true,
      fiN2OPercent: true,
      atcCode: true,
      drugId: true,
      inn: true,
      drugRoute: true,
      standardConceptId: true,
      mappingStatus: true,
      rate: true,
      concentration: true,
      concentrationValue: true,
      concentrationUnit: true,
      formulation: true,
      calculationBasis: true,
      calculationWeightKg: true,
      calculationMethod: true,
      clinicalRuleKey: true,
      clinicalRuleVersion: true,
      clinicalRuleSourceIds: true,
      clinicalPresetId: true,
      clinicalPresetVersion: true,
      clinicalPresetScope: true,
      infId: true,
      fluidId: true,
      volume: true,
      fluidCategory: true,
      agentPercent: true,
      clinicalEventCode: true,
      metadataJson: true,
    },
  },
  preop: {
    select: {
      ageYears: true, ageValue: true, ageUnit: true, ageApproxDays: true,
      sex: true, heightCm: true, weightKg: true, bodySurfaceAreaM2: true,
      bpSystolic: true, bpDiastolic: true, heartRate: true, spO2: true,
      temperature: true, respiratoryRate: true,
      // The unobtainable flags travel with the values they qualify. Without
      // them the export cannot tell a measurement nobody attempted from one
      // that was attempted and could not be obtained — and the second is a
      // finding about the patient, not a gap in the paperwork.
      bpUnobtainable: true, heartRateUnobtainable: true, spO2Unobtainable: true,
      temperatureUnobtainable: true, respiratoryRateUnobtainable: true,
      airwayUnobtainable: true,
      diagnosis: true, diagnosesJson: true, plannedProcedure: true, proceduresJson: true, procedureUndetermined: true,
      // The planned anaesthesia is menu codes only; the mapper drops typed text (10.10.0).
      plannedAnaesthesia: true,
      comorbidities: true, asaScore: true, emergencySurgery: true, highRiskSurgery: true,
      allergies: true, allergyDetails: true, smoking: true, substanceAbuse: true,
      // Clinical detail that was read into the mapper's row types but never
      // written to any table, so it left the appliance nowhere.
      bmi: true, bloodType: true, rhFactor: true, gutaScore: true,
      latexAllergy: true, familyAnesthesiaProblems: true, familyAnesthesiaDetails: true,
      dentalProsthetics: true, looseTeeth: true, heartArrhythmia: true,
      // The airway examination, as distinct from the difficult-airway history.
      mouthOpeningCm: true, thyromental: true, neckMobility: true, upperLipBiteTest: true,
      retrognathia: true, prominentIncisors: true, facialHair: true,
      difficultAirwayNotes: true, anticipatedDifficultAirway: true,
      // The two anaesthesia-history questions that are about this patient
      // rather than their family.
      malignantHyperthermiaHistory: true, unexplainedAnaesthesiaComplications: true,
      currentMedications: true, rcriScore: true, apfelScore: true, stopBangScore: true,
      povocScore: true, povocRiskPercent: true, coldsScore: true, pediatricFasting: true,
      adultFasting: true, fastingIntake: true, fastingIntakeUnknown: true, aspirationRiskFactors: true,
      // The COLDS factors, for the same reason as the risk factors above: the
      // score alone does not say whether a child was postponed for a two-week
      // coryza or for the airway the operation needed.
      coldsApplicable: true, coldsCurrentSymptoms: true, coldsOnset: true,
      coldsLungDisease: true, coldsAirwayDevice: true, coldsSurgery: true,
      difficultAirwayHistory: true, mallampati: true, labResults: true,
      labRows: {
        select: {
          test: true, valueNum: true, value: true, unitCanon: true, loincCode: true, abnormalFlag: true,
          // A result the lab reported as text, and the range it was judged
          // against. Without the range, "high" is an assertion the export
          // cannot support; without the text, a qualitative result vanished.
          referenceLow: true, referenceHigh: true,
          standardConceptId: true, mappingStatus: true,
        },
      },
      diagnoses: {
        select: {
          code: true, label: true, labelEn: true, labelBg: true,
          sourceVocabulary: true, sourceCode: true, standardConceptId: true, standardConceptIds: true, mappingStatus: true, ordinal: true,
        },
        orderBy: { ordinal: "asc" },
      },
      procedureRows: {
        select: {
          code: true, group: true, domain: true, description: true,
          sourceVocabulary: true, sourceCode: true, standardConceptId: true, mappingStatus: true, ordinal: true,
        },
        orderBy: { ordinal: "asc" },
      },
      comorbidityRows: {
        select: {
          label: true, labelEn: true, labelBg: true, code: true, icd10Code: true,
          sourceVocabulary: true, sourceCode: true, standardConceptId: true, standardConceptIds: true, mappingStatus: true, ordinal: true,
        },
        orderBy: { ordinal: "asc" },
      },
      medications: {
        select: {
          kind: true, nameRaw: true, inn: true, atcCode: true, dose: true, route: true,
          sourceVocabulary: true, sourceCode: true, standardConceptId: true, standardConceptIds: true, mappingStatus: true, ordinal: true,
        },
        orderBy: [{ kind: "asc" }, { ordinal: "asc" }],
      },
      assessmentAnswers: {
        select: {
          state: true,
          optionKey: true,
          valueText: true,
          valueNumber: true,
          profileVersion: true,
          source: true,
          provenance: true,
          question: { select: { stableKey: true, omopDomain: true, omopConceptId: true, omopSourceCode: true } },
          option: { select: { omopConceptId: true } },
        },
        orderBy: { questionId: "asc" },
      },
      wardOrders: {
        where: { status: "ACTIVE" },
        select: {
          optionKey: true, kind: true, labelEn: true, labelBg: true, conceptId: true,
          specialtyKey: true, specialtyLabelEn: true, specialtyLabelBg: true,
          labTest: true, labLoinc: true, labConceptId: true, createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      medicationInstructions: {
        where: { status: "ACTIVE" },
        select: {
          optionKey: true, conceptId: true, medicationLabel: true, medicationInn: true,
          medicationAtc: true, hoursBefore: true, createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      premedicationOrders: {
        where: { status: "ACTIVE" },
        select: { phase: true, entry: true, atcCode: true, dose: true, unit: true, route: true, conceptId: true, createdAt: true },
        orderBy: [{ phase: "asc" }, { ordinal: "asc" }],
      },
    },
  },
  intraop: {
    select: {
      startedAt: true, endedAt: true, timezone: true,
      startTime: true, endTime: true, durationMinutes: true, monthYear: true,
      techniques: true, keyEvents: true, airwayDevice: true,
      // Airway management detail. None of this used to leave the appliance, so
      // an export could say a tube was placed but never which one, what size,
      // whether it was cuffed, or how hard the laryngoscopy was -- the part a
      // difficult-airway study is actually about.
      airwayDevices: true, airwayDeviceEntries: true, techniqueSides: true, cormackLehane: true, airwayTools: true, fob: true,
      lmaSize: true,
      oralTubeSize: true, oralCuffed: true, nasalTubeSize: true, nasalCuffed: true,
      dltType: true, dltSide: true, dltSize: true, endobronchialSize: true,
      // Legacy single-device columns, still the only size on older rows.
      tubeSize: true, cuffed: true,
      ventilationModes: true, ippv: true, jetVentilation: true, peepCmH2O: true,
      crystalloidsMl: true, colloidsMl: true, bloodMl: true, infusionsMl: true, urineMl: true, bloodLossMl: true,
      complications: true, premedicationEvening: true, premedicationMorning: true,
      vascularAccessRows: {
        select: { site: true, siteLabel: true, size: true, sizeUnit: true, depthCm: true, lumens: true, preexisting: true, failed: true, failedAt: true, insertedAt: true, ordinal: true, sourceVocabulary: true, sourceCode: true, standardConceptId: true, mappingStatus: true, },
        orderBy: { ordinal: "asc" },
      },
      premedicationRows: {
        select: {
          phase: true, nameRaw: true, inn: true, atcCode: true, dose: true, route: true,
          sourceVocabulary: true, sourceCode: true, standardConceptId: true, mappingStatus: true, ordinal: true,
        },
        orderBy: [{ phase: "asc" }, { ordinal: "asc" }],
      },
    },
  },
  postop: {
    select: {
      aldreteActivity: true, aldreteRespiration: true, aldreteCirculation: true, aldreteConsciousness: true, aldreteSpO2: true,
      aldreteTotal: true, painScoreNRS: true, pediatricPainScale: true,
      stewardConsciousness: true, stewardAirway: true, stewardMovement: true, stewardTotal: true,
      flaccFace: true, flaccLegs: true, flaccActivity: true, flaccCry: true, flaccConsolability: true, flaccTotal: true, fpsrScore: true, nipsFacialExpression: true, nipsCry: true, nipsBreathing: true, nipsArms: true, nipsLegs: true, nipsArousal: true, nipsTotal: true, paedEyeContact: true, paedPurposeful: true, paedAware: true, paedRestless: true, paedInconsolable: true,
      pediatricPainScore: true, paedScore: true, ponv: true, disposition: true,
      recoveryBpSystolic: true, recoveryBpDiastolic: true, recoveryHeartRate: true, recoverySpO2: true, temperatureCelsius: true,
      recoveryBpUnobtainable: true, recoveryHeartRateUnobtainable: true,
      recoverySpO2Unobtainable: true, recoveryTemperatureUnobtainable: true,
      complications: true,
      // The procedure done (10.0.0), coded: what the export takes as performed.
      performedProcedureRows: {
        select: { code: true, group: true, domain: true, description: true, sourceVocabulary: true, sourceCode: true, standardConceptId: true, mappingStatus: true, ordinal: true },
        orderBy: { ordinal: "asc" },
      },
    },
  },
  finalizations: {
    orderBy: { sequence: "desc" as const },
    take: 1,
    select: { id: true },
  },
  updatedAt:   true,
  finalizedAt: true,
} satisfies Prisma.CaseSelect

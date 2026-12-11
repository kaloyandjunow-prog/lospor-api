import { z } from "zod"
import { INTRAOP_END_CORRECTION_REASONS } from "@lospor/core/intraop-end-correction"
import {
  CLINICAL_NUMBER_RULES,
  validateIntraopPatch,
  validatePostopPatch,
  validatePreopPatch,
  type ClinicalSection,
  type ClinicalValidationResult,
} from "@lospor/core/clinical-validation"

// Three distinct inputs that must stay distinct — collapsing any pair of them
// has already cost stored clinical data once:
//
//   undefined  → the client did not mention this field. Leave the stored value
//                alone. (Returning null here made every field-level PATCH wipe
//                the fields it did not mention.)
//   null / ""  → the user actively cleared the field. Store null.
//   "12abc"    → a typo. Must FAIL validation so the field is reported back in
//                `rejectedFields`. Returning null here silently overwrote a
//                real measurement with "cleared" and told nobody — the same
//                failure mode as the undefined case, one step further along.
//
// Unparseable input is therefore passed through untouched: `z.number()` then
// rejects it, which is exactly what we want it to do.
const numPreprocess = (v: unknown): unknown => {
  if (v === undefined) return undefined
  if (v === "" || v === null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : v
}
const intPreprocess = (v: unknown): unknown => {
  const n = numPreprocess(v)
  return typeof n === "number" ? Math.round(n) : n
}


// Range-bounded variants — used for fields where physically impossible values should be rejected
const numberRule = (section: ClinicalSection, field: string) => {
  const rule = CLINICAL_NUMBER_RULES[section][field]
  if (!rule) throw new Error(`Missing Core number rule for ${section}.${field}`)
  return rule
}
const cNum = (section: ClinicalSection, field: string) => {
  const { min, max } = numberRule(section, field)
  return z.preprocess(numPreprocess, z.number().min(min).max(max).nullable().optional())
}
const cInt = (section: ClinicalSection, field: string) => {
  const { min, max } = numberRule(section, field)
  return z.preprocess(intPreprocess, z.number().int().min(min).max(max).nullable().optional())
}

function addCoreIssues(result: ClinicalValidationResult, ctx: z.RefinementCtx): void {
  for (const issue of result.issues) {
    ctx.addIssue({
      code: "custom",
      path: issue.path,
      message: issue.code,
    })
  }
}

// Item 26: Canonical format for diagnoses/procedures — { label, code?, sub?, system? }
const labelledItem = z.object({
  label:  z.string(),
  code:   z.string().optional(),
  sub:    z.string().optional(),
  system: z.string().optional(),
}).passthrough()

/**
 * Laboratory results, in the one shape both records that hold them use.
 *
 * Preoperatively this is a snapshot; intraoperatively it is repeated draws
 * distinguished by `takenAt`. The validation is identical either way, so it is
 * written once -- two copies of a clinical shape is how the two drift.
 */
const labResultsSchema = z.array(z.object({
  id:    z.string().max(200).optional(),
  test:  z.string(),
  value: z.string(),
  unit:  z.string().optional(),
  flag:  z.string().optional(),
  source: z.enum(["manual", "ai-scan", "import"]).optional(),
  takenAt: z.string().nullable().optional(),
  reportedTest: z.string().optional(),
  reportedValue: z.string().optional(),
  reportedUnit: z.string().optional(),
  sourceVocabulary: z.string().optional(),
  sourceCode: z.string().optional(),
  loincCode: z.string().nullable().optional(),
  refLow: z.number().optional(),
  refHigh: z.number().optional(),
  criticalLow: z.number().optional(),
  criticalHigh: z.number().optional(),
  unconverted: z.literal(true).optional(),
  unsupported: z.literal(true).optional(),
})).optional()

export const preopSchema = z.object({
  ageYears:  cInt("preop", "ageYears"),
  ageValue:  cInt("preop", "ageValue"),
  ageUnit:   z.enum(["DAYS", "MONTHS", "YEARS"]).nullable().optional(),
  sex:       z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]).optional(),
  heightCm:  cNum("preop", "heightCm"),
  weightKg:  cNum("preop", "weightKg"),
  bmi:       cNum("preop", "bmi"),
  bodySurfaceAreaM2: cNum("preop", "bodySurfaceAreaM2"),
  bloodType: z.enum(["A", "B", "AB", "O"]).nullable().optional(),
  rhFactor:  z.enum(["POSITIVE", "NEGATIVE"]).nullable().optional(),

  diagnosis:            z.string().max(1000).optional(),
  diagnoses:            z.array(labelledItem).optional(),
  plannedProcedure:     z.string().max(1000).optional(),
  procedures:           z.array(labelledItem).optional(),
  // The planned procedure is not yet known (10.0.0); ticked, it replaces the procedures.
  procedureUndetermined: z.boolean().optional(),
  icdCode:              z.string().max(20).nullable().optional(),
  teamNotes:            z.string().max(500).nullable().optional(),
  physicalExamReport:   z.string().max(500).nullable().optional(),
  notes:                z.string().max(2000).nullable().optional(),
  aiOptIn:              z.boolean().optional(),

  comorbidities: z.array(labelledItem).optional(),

  allergies:                z.boolean().nullable().optional(),
  allergyDetails:           z.union([z.string(), z.array(labelledItem)]).optional(),
  latexAllergy:             z.boolean().nullable().optional(),
  currentMedications:       z.union([z.string(), z.array(labelledItem)]).optional(),
  familyAnesthesiaProblems: z.boolean().nullable().optional(),
  familyAnesthesiaDetails:  z.string().max(500).nullable().optional(),
  unexplainedAnaesthesiaComplications: z.boolean().nullable().optional(),
  malignantHyperthermiaHistory:        z.boolean().nullable().optional(),
  anticipatedDifficultAirway:          z.boolean().nullable().optional(),
  dentalProsthetics:        z.boolean().nullable().optional(),
  looseTeeth:               z.boolean().nullable().optional(),
  smoking:                  z.boolean().nullable().optional(),
  substanceAbuse:           z.boolean().nullable().optional(),

  bpSystolic:      cInt("preop", "bpSystolic"),
  bpDiastolic:     cInt("preop", "bpDiastolic"),
  heartRate:       cInt("preop", "heartRate"),
  heartArrhythmia: z.boolean().nullable().optional(),
  spO2:            cNum("preop", "spO2"),
  temperature:     cNum("preop", "temperature"),
  respiratoryRate: cInt("preop", "respiratoryRate"),
  bpUnobtainable:          z.boolean().optional(),
  heartRateUnobtainable:   z.boolean().optional(),
  spO2Unobtainable:        z.boolean().optional(),
  temperatureUnobtainable: z.boolean().optional(),
  respiratoryRateUnobtainable: z.boolean().optional(),

  mallampati:             z.enum(["I", "II", "III", "IV"]).nullable().optional(),
  mouthOpeningCm:         cNum("preop", "mouthOpeningCm"),
  thyromental:            cNum("preop", "thyromental"),
  neckMobility:           z.enum(["FULL", "LIMITED", "FIXED"]).nullable().optional(),
  upperLipBiteTest:       z.enum(["CLASS_I", "CLASS_II", "CLASS_III"]).nullable().optional(),
  retrognathia:           z.boolean().nullable().optional(),
  prominentIncisors:      z.boolean().nullable().optional(),
  facialHair:             z.boolean().nullable().optional(),
  difficultAirwayHistory: z.boolean().nullable().optional(),
  difficultAirwayNotes:   z.string().max(500).nullable().optional(),
  cormackLehane:          z.enum(["I", "IIa", "IIb", "III", "IV"]).nullable().optional(),
  airwayUnobtainable:     z.boolean().optional(),

  asaScore:        z.enum(["I", "II", "III", "IV", "V", "VI"]).nullable().optional(),
  elective:         z.boolean().optional(),
  emergencySurgery: z.boolean().optional(),
  rcriScore:       cInt("preop", "rcriScore"),
  gutaScore:       cNum("preop", "gutaScore"),
  apfelScore:      cInt("preop", "apfelScore"),
  stopBangScore:   cInt("preop", "stopBangScore"),

  povocScore:                   cInt("preop", "povocScore"),
  povocRiskPercent:             cNum("preop", "povocRiskPercent"),
  povocSurgeryAtLeast30Minutes: z.boolean().nullable().optional(),
  povocAgeAtLeast3Years:        z.boolean().nullable().optional(),
  povocStrabismusSurgery:       z.boolean().nullable().optional(),
  povocHistory:                 z.boolean().nullable().optional(),

  coldsApplicable:      z.boolean().optional(),
  coldsScore:           cInt("preop", "coldsScore"),
  coldsCurrentSymptoms: z.enum(["NONE", "MILD", "MODERATE_OR_SEVERE"]).nullable().optional(),
  coldsOnset:           z.enum(["MORE_THAN_4_WEEKS", "TWO_TO_4_WEEKS", "LESS_THAN_2_WEEKS"]).nullable().optional(),
  coldsLungDisease:     z.enum(["NONE", "MILD", "MODERATE_OR_SEVERE"]).nullable().optional(),
  coldsAirwayDevice:    z.enum(["FACE_MASK_OR_NONE", "SUPRAGLOTTIC", "TRACHEAL_TUBE"]).nullable().optional(),
  coldsSurgery:         z.enum(["NON_AIRWAY", "MINOR_AIRWAY", "MAJOR_AIRWAY"]).nullable().optional(),

  // The anaesthesia planned at the preop visit (optional), in the intraoperative
  // record's menus: option codes, and lines in the intraop access shape.
  plannedAnaesthesia: z.object({
    techniques: z.array(z.string().min(1).max(200)).max(20).optional(),
    airwayDevices: z.array(z.string().min(1).max(100)).max(20).optional(),
    airwayTools: z.array(z.string().min(1).max(100)).max(20).optional(),
    vascularAccesses: z.array(z.object({ site: z.string().min(1).max(100) }).passthrough()).max(20).optional(),
    postopVentilation: z.boolean().optional(),
  }).optional(),

  // Nil-by-mouth assignments: stop each intake so many hours before surgery.
  pediatricFasting: z.array(z.object({
    category: z.enum(["CLEAR_FLUIDS", "BREAST_MILK", "INFANT_FORMULA_UNDER_1_YEAR", "SOLID_FOOD_OR_COW_MILK"]),
    hoursBefore: z.number().min(0).max(24),
    policyId: z.string().min(1),
    policyVersion: z.string().min(1),
  })).optional(),

  // An adult's assignment (10.14.0), the same shape with the adult intakes.
  adultFasting: z.array(z.object({
    category: z.enum(["CLEAR_FLUIDS", "NON_HUMAN_MILK", "LIGHT_MEAL", "FATTY_MEAL"]),
    hoursBefore: z.number().min(0).max(24),
    policyId: z.string().min(1).max(60),
    policyVersion: z.string().min(1).max(20),
  })).max(4).optional(),
  // An emergency's last intakes (10.14.0): when, per kind, in either population.
  fastingIntake: z.array(z.object({
    category: z.enum(["CLEAR_FLUIDS", "BREAST_MILK", "INFANT_FORMULA_UNDER_1_YEAR", "SOLID_FOOD_OR_COW_MILK", "NON_HUMAN_MILK", "LIGHT_MEAL", "FATTY_MEAL"]),
    lastAt: z.string().datetime({ offset: true }),
  })).max(7).optional(),
  fastingIntakeUnknown: z.boolean().nullable().optional(),
  aspirationRiskFactors: z.array(z.string().max(40)).max(10).optional(),

  // Answers to the catalogue questions without their own form control. When
  // present it is the form's complete set: a question it no longer holds was
  // cleared. Baseline questions are answered through their fields above.
  preopAnswers: z.array(z.object({
    stableKey: z.string().min(1).max(160),
    state: z.enum(["YES", "NO", "UNKNOWN", "NOT_APPLICABLE"]),
    optionKey: z.string().min(1).max(80).nullable().optional(),
    valueText: z.string().max(2000).nullable().optional(),
    valueNumber: z.number().finite().nullable().optional(),
    valueDate: z.string().datetime().nullable().optional(),
  })).optional(),

  // Orders for the preoperative ward and medication instructions (9.16.0).
  // When present each is the form's complete list: an order it no longer
  // holds is cancelled. Checked against the hospital's rows in the save.
  preopWardOrders: z.array(z.object({
    optionKey: z.string().min(1).max(80),
    specialtyKey: z.string().min(1).max(20).nullable().optional(),
    labTest: z.string().min(1).max(120).nullable().optional(),
  })).max(60).optional(),
  preopMedicationInstructions: z.array(z.object({
    id: z.string().min(1).max(64),
    optionKey: z.string().min(1).max(80),
    medicationLabel: z.string().max(200),
    medicationInn: z.string().max(200).nullable().optional(),
    medicationAtc: z.string().max(20).nullable().optional(),
    hoursBefore: z.number().int().nullable().optional(),
  })).max(60).optional(),
  // Premedication ordered at the preop visit (1.7.0), each phase in the
  // picker's words; a phase left out is left as it is.
  preopPremedicationOrders: z.object({
    DAY_BEFORE: z.string().max(5000).nullable().optional(),
    MORNING: z.string().max(5000).nullable().optional(),
  }).strict().optional(),

  // Item 27: Strict lab result shape matching the lab scan extractor output
  //
  // This object is closed (no .passthrough()), and the outer preopSchema's
  // .passthrough() does not reach inside nested array items — Zod only
  // widens the object it is called on. `source`/`takenAt` were dropped
  // silently here for that reason: LabResult.source and .takenAt already
  // exist as DB columns and relational-sync already reads them, but every
  // request arrived with them already stripped, so AI-scanned labs were
  // indistinguishable from manually typed ones in the data.
  labResults: labResultsSchema,
}).passthrough().superRefine((data, ctx) => addCoreIssues(validatePreopPatch(data), ctx))

export const intraopSchema = z.object({
  monthYear:       z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  // 10.1.0: why the end of a case that had ended is being changed. Required
  // for that change, never stored on the record; it goes to the audit log.
  endCorrectionReason: z.enum(INTRAOP_END_CORRECTION_REASONS).optional(),
  durationMinutes: cInt("intraop", "durationMinutes"),
  startTime: z.string().optional(),
  endTime:   z.string().nullable().optional(),

  positions:  z.array(z.unknown()).optional(),
  techniques: z.array(z.unknown()).optional(),

  airwayDevice:   z.enum(["FACE_MASK", "LMA", "ORAL_ETT", "NASAL_ETT", "SURGICAL_AIRWAY"]).nullable().optional(),
  tubeSize:       cNum("intraop", "tubeSize"),
  cuffed:         z.boolean().nullable().optional(),
  peepCmH2O:      cNum("intraop", "peepCmH2O"),
  ippv:           z.boolean().optional(),
  jetVentilation: z.boolean().optional(),
  fob:            z.boolean().optional(),
  // Why this case has no airway device of its own. See the schema comment on
  // IntraoperativeRecord: both were web-only React state until now, so a case
  // that arrived intubated looked identical to one whose airway section was
  // never filled in.
  presentsIntubated:   z.boolean().optional(),
  airwayNotApplicable: z.boolean().optional(),
  airwayTools:      z.array(z.unknown()).optional(),
  airwayNotes:      z.string().max(2000).nullable().optional(),
  cormackLehane:    z.enum(["I", "IIa", "IIb", "III", "IV"]).nullable().optional(),
  airwayDevices:    z.array(z.unknown()).optional(),
  airwayDeviceEntries: z.array(z.unknown()).max(40).optional(),
  // Smart Equipment preparation markers are not clinical use records.
  equipmentPrepared: z.record(z.string().max(200), z.boolean()).optional(),
  techniqueSides: z.record(z.string().max(200), z.string().max(10)).optional().refine(value => value == null || Object.keys(value).length <= 20, "At most 20 sides"),
  ventilationModes: z.array(z.unknown()).optional(),
  lmaSize:          cNum("intraop", "lmaSize"),
  oralTubeSize:     cNum("intraop", "oralTubeSize"),
  oralCuffed:       z.boolean().nullable().optional(),
  nasalTubeSize:    cNum("intraop", "nasalTubeSize"),
  nasalCuffed:      z.boolean().nullable().optional(),
  dltType:          z.string().max(50).nullable().optional(),
  dltSide:          z.string().max(20).nullable().optional(),
  dltSize:          cNum("intraop", "dltSize"),
  endobronchialSize: cNum("intraop", "endobronchialSize"),

  volatileAgent:   z.enum(["SEVOFLURANE", "DESFLURANE", "ISOFLURANE"]).nullable().optional(),


  ecg: z.boolean().optional(), urinaryCatheter: z.boolean().optional(), stomachTube: z.boolean().optional(),
  spO2Monitor: z.boolean().optional(), invasiveBP: z.boolean().optional(), cvpMonitor: z.boolean().optional(),
  nbpMonitor: z.boolean().optional(), etco2Monitor: z.boolean().optional(), tempMonitor: z.boolean().optional(),
  paCatheter: z.boolean().optional(), tee: z.boolean().optional(), bis: z.boolean().optional(),
  entropyMonitor: z.boolean().optional(), nirsMonitor: z.boolean().optional(), evokedPotentials: z.boolean().optional(),
  tofMonitor: z.boolean().optional(),
  neuroMonitor: z.boolean().optional(),

  // The three monitoring values. Bound to the flags above and cleared with
  // them, so a stored reading always has a monitor behind it.

  vascularAccesses:     z.array(z.unknown()).optional(),
  // 10.8.0: an airway or vascular event deleted from the chart takes its device or line off the section.
  // Only on an event's attached change; the merge removes entries pointing at these events.
  removedSourceEventIds: z.array(z.string().min(1).max(100)).max(50).optional(),
  premedicationEvening: z.string().max(500).nullable().optional(),
  premedicationMorning: z.string().max(500).nullable().optional(),
  drugsAdministered:    z.array(z.unknown()).optional(),

  crystalloidsMl:    cInt("intraop", "crystalloidsMl"),
  colloidsMl:        cInt("intraop", "colloidsMl"),
  bloodMl:           cInt("intraop", "bloodMl"),
  infusionsMl:       cInt("intraop", "infusionsMl"),
  bloodProductsNote: z.string().max(1000).nullable().optional(),
  urineMl:           cInt("intraop", "urineMl"),
  bloodLossMl:       cInt("intraop", "bloodLossMl"),

  timeSeriesData: z.array(z.unknown()).optional(),
  keyEvents:      z.array(z.unknown()).optional(),
  // Draws taken during the case. Same shape as preop's, deliberately: see
  // labResultsSchema.
  labResults:     labResultsSchema,
  complications:  z.string().max(2000).nullable().optional(),
}).passthrough().superRefine((data, ctx) => addCoreIssues(validateIntraopPatch(data), ctx))

export const postopSchema = z.object({
  aldreteActivity:      cInt("postop", "aldreteActivity"),
  aldreteRespiration:   cInt("postop", "aldreteRespiration"),
  aldreteCirculation:   cInt("postop", "aldreteCirculation"),
  aldreteConsciousness: cInt("postop", "aldreteConsciousness"),
  aldreteSpO2:          cInt("postop", "aldreteSpO2"),
  aldreteTotal:         cInt("postop", "aldreteTotal"),
  stewardConsciousness: cInt("postop", "stewardConsciousness"),
  stewardAirway:        cInt("postop", "stewardAirway"),
  stewardMovement:      cInt("postop", "stewardMovement"),
  stewardTotal:         cInt("postop", "stewardTotal"),

  recoveryBpSystolic:  cInt("postop", "recoveryBpSystolic"),
  recoveryBpDiastolic: cInt("postop", "recoveryBpDiastolic"),
  recoveryHeartRate:   cInt("postop", "recoveryHeartRate"),
  recoverySpO2:        cNum("postop", "recoverySpO2"),
  painScoreNRS:        cInt("postop", "painScoreNRS"),
  pediatricPainScale:  z.enum(["FLACC", "FPS_R", "NRS"]).nullable().optional(),
  pediatricPainScore:  cInt("postop", "pediatricPainScore"),
  paedScore:           cInt("postop", "paedScore"),
  flaccFace:           cInt("postop", "flaccFace"),
  flaccLegs:           cInt("postop", "flaccLegs"),
  flaccActivity:       cInt("postop", "flaccActivity"),
  flaccCry:            cInt("postop", "flaccCry"),
  flaccConsolability:  cInt("postop", "flaccConsolability"),
  fpsrScore:           cInt("postop", "fpsrScore"),
  nipsFacialExpression:cInt("postop", "nipsFacialExpression"),
  nipsCry:             cInt("postop", "nipsCry"),
  nipsBreathing:       cInt("postop", "nipsBreathing"),
  nipsArms:            cInt("postop", "nipsArms"),
  nipsLegs:            cInt("postop", "nipsLegs"),
  nipsArousal:         cInt("postop", "nipsArousal"),
  paedEyeContact:      cInt("postop", "paedEyeContact"),
  paedPurposeful:      cInt("postop", "paedPurposeful"),
  paedAware:           cInt("postop", "paedAware"),
  paedRestless:        cInt("postop", "paedRestless"),
  paedInconsolable:    cInt("postop", "paedInconsolable"),
  flaccTotal:          cInt("postop", "flaccTotal"),
  nipsTotal:           cInt("postop", "nipsTotal"),
  ponv:               z.boolean().nullable().optional(),
  temperatureCelsius: cNum("postop", "temperatureCelsius"),
  recoveryBpUnobtainable:          z.boolean().optional(),
  recoveryHeartRateUnobtainable:   z.boolean().optional(),
  recoverySpO2Unobtainable:        z.boolean().optional(),
  recoveryTemperatureUnobtainable: z.boolean().optional(),

  complications:    z.string().max(2000).nullable().optional(),
  disposition:      z.enum(["WARD", "PACU", "ICU", "DECEASED"]).nullable().optional(),
  dispositionNotes: z.string().max(1000).nullable().optional(),
  handoverItems:    z.array(z.unknown()).optional(),
  // The procedure done (10.0.0), kept as the planned procedures are.
  performedProcedures: z.array(labelledItem).max(20).optional(),
}).passthrough().superRefine((data, ctx) => addCoreIssues(validatePostopPatch(data), ctx))

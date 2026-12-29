/**
 * LOSPOR's own OMOP vocabulary (exchange contract 2.9.0).
 *
 * Some of what an anaesthetic record holds has no concept anywhere in the OHDSI
 * vocabularies: the Aldrete items one by one, Apfel, POVOC, COLDS, the Steward
 * and PAED scales, a TCI model, the strength of a syringe. Until 2.9.0 those rows
 * left as concept 0 -- "nowhere standard to put this" -- and a researcher saw a
 * column of zeros with only the source value to go by.
 *
 * OHDSI's convention for a site's own codes is a concept id at or above
 * 2,000,000,000, in a vocabulary of its own. That is what this is: each row a
 * concept with a name, a domain and a class, published as a CONCEPT table
 * (`losporVocabularyConceptRows`) so it loads beside the OHDSI vocabularies.
 *
 * Ids are permanent. A concept, once published, keeps its id forever -- research
 * databases hold it -- so a code that leaves the export keeps its row here marked
 * `retired`, and a new code takes the next free id. Never renumber, never reuse;
 * the test pins every id.
 *
 * A row is only for something the vocabularies do not have. Where a standard
 * concept exists the mapper uses it, and this table must not shadow it.
 */

export const LOSPOR_VOCABULARY_ID = "LOSPOR"
export const LOSPOR_VOCABULARY_VERSION = "2026-12-30"

export type LosporConcept = {
  conceptId: number
  /** The observation/measurement source value it names; `source=value` for one answer of a selection. */
  code: string
  name: string
  domain: "Observation" | "Measurement"
  conceptClass: "Clinical Observation" | "Staging / Scales" | "Observable Entity"
  retired?: true
}

const c = (conceptId: number, code: string, name: string, domain: LosporConcept["domain"] = "Observation",
  conceptClass: LosporConcept["conceptClass"] = "Clinical Observation"): LosporConcept =>
  ({ conceptId, code, name, domain, conceptClass })

export const LOSPOR_CONCEPTS: readonly LosporConcept[] = Object.freeze([
  // Airway
  c(2000000001, "LOSPOR:LMA_SIZE", "Laryngeal mask airway size"),
  c(2000000002, "LOSPOR:DLT_TYPE", "Double-lumen tube type"),
  c(2000000003, "LOSPOR:DLT_SIDE", "Double-lumen tube side"),
  c(2000000004, "LOSPOR:DLT_SIZE", "Double-lumen tube size"),
  c(2000000005, "LOSPOR:ENDOBRONCHIAL_TUBE_SIZE", "Endobronchial tube size"),
  c(2000000006, "LOSPOR:DIFFICULT_AIRWAY_NOTES", "Difficult airway note"),
  c(2000000007, "LOSPOR:UPPER_LIP_BITE_TEST", "Upper lip bite test class", "Observation", "Staging / Scales"),
  c(2000000008, "LOSPOR:FACIAL_HAIR", "Facial hair present"),
  // Gases
  c(2000000009, "LOSPOR:CARRIER_GAS", "Carrier gas"),
  c(2000000010, "LOSPOR:FIAIR_PERCENT", "Fraction of inspired air", "Measurement"),
  // Fluids and blood
  c(2000000011, "LOSPOR:CRYSTALLOIDS_ML", "Intraoperative crystalloid volume, case total"),
  c(2000000012, "LOSPOR:COLLOIDS_ML", "Intraoperative colloid volume, case total"),
  c(2000000013, "LOSPOR:BLOOD_PRODUCTS_ML", "Intraoperative blood product volume, case total"),
  c(2000000014, "LOSPOR:DRUG_INFUSIONS_ML", "Intraoperative drug infusion volume, case total"),
  c(2000000015, "LOSPOR:BLOOD_PRODUCT_UNIT_ML", "Blood product unit volume"),
  // Infusions, TCI and how a drug was given
  c(2000000016, "LOSPOR:INFUSION_PUMP_RATE_ML_PER_HOUR", "Infusion pump rate"),
  c(2000000017, "LOSPOR:INFUSION_STRENGTH", "Infusion syringe strength"),
  c(2000000018, "LOSPOR:TCI_MODEL", "Target-controlled infusion model"),
  c(2000000019, "LOSPOR:TCI_SITE", "Target-controlled infusion target site"),
  c(2000000020, "LOSPOR:TCI_WITH_OPIOIDS", "Target-controlled infusion with opioid interaction"),
  c(2000000021, "LOSPOR:TCI_TARGET", "Target-controlled infusion target concentration"),
  c(2000000022, "LOSPOR:TCI_TOTAL_CALCULATED", "Target-controlled infusion total dose, calculated"),
  c(2000000023, "LOSPOR:TCI_TOTAL_PUMP", "Target-controlled infusion total dose, from the pump"),
  c(2000000024, "LOSPOR:TCI_TOTAL_PUMP_ML", "Target-controlled infusion total volume, from the pump"),
  c(2000000025, "LOSPOR:DRUG_CONCENTRATION", "Drug concentration as given"),
  c(2000000026, "LOSPOR:DRUG_FORMULATION", "Drug formulation baricity"),
  c(2000000027, "LOSPOR:DOSE_CALCULATION_WEIGHT_KG", "Weight used for dose calculation", "Measurement"),
  c(2000000028, "LOSPOR:PREMEDICATION_PHASE", "Premedication phase"),
  c(2000000029, "LOSPOR:PREMEDICATION_ORDER_PHASE", "Premedication order phase"),
  // Vascular access
  c(2000000030, "LOSPOR:VASCULAR_ACCESS_DEPTH_CM", "Vascular access insertion depth"),
  c(2000000031, "LOSPOR:VASCULAR_ACCESS_LUMENS", "Vascular access lumen count"),
  c(2000000032, "LOSPOR:VASCULAR_ACCESS_PREEXISTING", "Vascular access present on arrival"),
  c(2000000033, "LOSPOR:VASCULAR_ACCESS_FAILED", "Vascular access attempt failed"),
  // Monitoring modalities the vocabularies name only as the value measured
  c(2000000034, "LOSPOR:INTRAOP_MONITORING=bis", "Bispectral index monitoring"),
  c(2000000035, "LOSPOR:INTRAOP_MONITORING=entropyMonitor", "Spectral entropy monitoring"),
  c(2000000036, "LOSPOR:INTRAOP_MONITORING=etco2Monitor", "End-tidal carbon dioxide monitoring"),
  // Recovery scales
  c(2000000037, "LOSPOR:ALDRETE_ACTIVITY", "Aldrete activity score", "Observation", "Staging / Scales"),
  c(2000000038, "LOSPOR:ALDRETE_RESPIRATION", "Aldrete respiration score", "Observation", "Staging / Scales"),
  c(2000000039, "LOSPOR:ALDRETE_CIRCULATION", "Aldrete circulation score", "Observation", "Staging / Scales"),
  c(2000000040, "LOSPOR:ALDRETE_CONSCIOUSNESS", "Aldrete consciousness score", "Observation", "Staging / Scales"),
  c(2000000041, "LOSPOR:ALDRETE_SPO2", "Aldrete oxygen saturation score", "Observation", "Staging / Scales"),
  c(2000000042, "LOSPOR:STEWARD_CONSCIOUSNESS", "Steward consciousness score", "Observation", "Staging / Scales"),
  c(2000000043, "LOSPOR:STEWARD_AIRWAY", "Steward airway score", "Observation", "Staging / Scales"),
  c(2000000044, "LOSPOR:STEWARD_MOVEMENT", "Steward movement score", "Observation", "Staging / Scales"),
  c(2000000045, "LOSPOR:STEWARD_TOTAL", "Steward recovery score", "Observation", "Staging / Scales"),
  c(2000000046, "LOSPOR:PAED_SCORE", "Pediatric Anesthesia Emergence Delirium score", "Observation", "Staging / Scales"),
  c(2000000047, "LOSPOR:PAED_EYE_CONTACT", "PAED eye contact item", "Observation", "Staging / Scales"),
  c(2000000048, "LOSPOR:PAED_PURPOSEFUL", "PAED purposeful actions item", "Observation", "Staging / Scales"),
  c(2000000049, "LOSPOR:PAED_AWARE", "PAED awareness of surroundings item", "Observation", "Staging / Scales"),
  c(2000000050, "LOSPOR:PAED_RESTLESS", "PAED restlessness item", "Observation", "Staging / Scales"),
  c(2000000051, "LOSPOR:PAED_INCONSOLABLE", "PAED inconsolability item", "Observation", "Staging / Scales"),
  c(2000000052, "LOSPOR:NIPS_FACIAL_EXPRESSION", "NIPS facial expression item", "Observation", "Staging / Scales"),
  c(2000000053, "LOSPOR:NIPS_CRY", "NIPS cry item", "Observation", "Staging / Scales"),
  c(2000000054, "LOSPOR:NIPS_BREATHING", "NIPS breathing pattern item", "Observation", "Staging / Scales"),
  c(2000000055, "LOSPOR:NIPS_ARMS", "NIPS arms item", "Observation", "Staging / Scales"),
  c(2000000056, "LOSPOR:NIPS_LEGS", "NIPS legs item", "Observation", "Staging / Scales"),
  c(2000000057, "LOSPOR:NIPS_AROUSAL", "NIPS state of arousal item", "Observation", "Staging / Scales"),
  // Preoperative risk
  c(2000000058, "LOSPOR:APFEL", "Apfel postoperative nausea and vomiting risk score", "Observation", "Staging / Scales"),
  c(2000000059, "LOSPOR:POVOC_SCORE", "Postoperative vomiting in children score", "Observation", "Staging / Scales"),
  c(2000000060, "LOSPOR:POVOC_RISK_PERCENT", "Postoperative vomiting in children risk"),
  c(2000000061, "LOSPOR:POVOC_AGE_3_YEARS", "POVOC age 3 years or older"),
  c(2000000062, "LOSPOR:COLDS_SCORE", "COLDS respiratory risk score", "Observation", "Staging / Scales"),
  c(2000000063, "LOSPOR:COLDS_CURRENT_SYMPTOMS", "COLDS current symptoms item", "Observation", "Staging / Scales"),
  c(2000000064, "LOSPOR:COLDS_ONSET", "COLDS onset of symptoms item", "Observation", "Staging / Scales"),
  c(2000000065, "LOSPOR:COLDS_LUNG_DISEASE", "COLDS lung disease item", "Observation", "Staging / Scales"),
  c(2000000066, "LOSPOR:COLDS_AIRWAY_DEVICE", "COLDS airway device item", "Observation", "Staging / Scales"),
  c(2000000067, "LOSPOR:COLDS_SURGERY", "COLDS surgery item", "Observation", "Staging / Scales"),
  c(2000000068, "LOSPOR:GUPTA_MICA_RISK_PERCENT", "Gupta perioperative myocardial infarction or cardiac arrest risk"),
  c(2000000069, "LOSPOR:PEDIATRIC_NPO_HOURS", "Pediatric preoperative fasting time"),
  c(2000000070, "LOSPOR:FAMILY_ANAESTHESIA_DETAILS", "Family history of anaesthetic problems, details"),
  c(2000000071, "LOSPOR:ALLERGY_DETAILS", "Allergy details"),
  c(2000000072, "LOSPOR:LAB_ABNORMAL_FLAG", "Laboratory abnormal flag"),
  // Complication notes
  c(2000000073, "LOSPOR:PREOP_COMPLICATION_NOTE", "Preoperative complication note"),
  c(2000000074, "LOSPOR:INTRAOP_COMPLICATION_NOTE", "Intraoperative complication note"),
  c(2000000075, "LOSPOR:POSTOP_COMPLICATION_NOTE", "Postoperative complication note"),
  c(2000000076, "LOSPOR:DEFIBRILLATION_ENERGY_J", "Defibrillation energy delivered", "Measurement"),
  // 10.9.0: a dose given during a cardiac arrest at a time not charted exactly; its drug_exposure spans the arrest.
  c(2000000077, "LOSPOR:DRUG_TIME_APPROXIMATE", "Drug given at an approximate time, within a cardiac arrest"),
  // 10.14.0: an adult's nil-by-mouth assignment, as the children's.
  c(2000000078, "LOSPOR:ADULT_NPO_HOURS", "Adult preoperative fasting time"),
  // 10.19.0: preoperative questions no vocabulary asks: "this or that" questions, thresholds and plans.
  c(2000000079, "LOSPOR:RCRI_CREATININE", "Preoperative creatinine above 2 mg/dL (RCRI factor)"),
  c(2000000080, "LOSPOR:APFEL_PONV_HISTORY", "History of postoperative nausea and vomiting or motion sickness (Apfel factor)"),
  c(2000000081, "LOSPOR:APFEL_POSTOP_OPIOIDS", "Postoperative opioids planned (Apfel factor)"),
  c(2000000082, "LOSPOR:STOPBANG_NECK", "Neck circumference over 40 cm (STOP-Bang factor)"),
  c(2000000083, "LOSPOR:POVOC_SURGERY_30_MIN", "Surgery expected to last at least 30 minutes (POVOC factor)"),
  c(2000000084, "LOSPOR:POVOC_HISTORY", "Patient or family history of postoperative vomiting (POVOC factor)"),
  c(2000000085, "LOSPOR:PEDIATRIC_NPO_ASSIGNMENT", "Pediatric nil-by-mouth assignment"),
  c(2000000086, "LOSPOR:PREOP_A1_RECENT_INFECTION", "Recent fever, cold or respiratory infection"),
  c(2000000087, "LOSPOR:PREOP_A1_RECENT_INFECTION_TWO_WEEKS", "Fever, cold or respiratory infection in the past two weeks"),
  c(2000000088, "LOSPOR:PREOP_A2_CAN_CLIMB_TWO_FLIGHTS", "Able to climb two flights of stairs without stopping"),
  c(2000000089, "LOSPOR:PREOP_A6_POST_ANAESTHESIA_CONFUSION", "History of confusion or memory problems after anesthesia"),
  c(2000000090, "LOSPOR:PREOP_A8_ABNORMAL_BLEEDING", "History of abnormal bleeding, personal or family"),
  c(2000000091, "LOSPOR:PREOP_A8_FAMILY_BLEEDING", "Family history of abnormal bleeding"),
  c(2000000092, "LOSPOR:PREOP_A9_TRANSFUSION_HISTORY", "History of blood transfusion or transfusion reaction"),
  c(2000000093, "LOSPOR:PREOP_A9_BLOOD_ANTIBODIES", "Known blood antibodies or difficult crossmatch"),
  c(2000000094, "LOSPOR:PREOP_A11_DYSPHAGIA_ASPIRATION", "History of dysphagia or aspiration"),
  c(2000000095, "LOSPOR:PREOP_A12_PACEMAKER_ICD", "Pacemaker or implantable cardioverter-defibrillator present"),
  c(2000000096, "LOSPOR:PREOP_A13_GESTATIONAL_AGE_KNOWN", "Gestational age of current pregnancy known"),
  c(2000000097, "LOSPOR:PREOP_A14_CONTINUE_BREASTFEEDING", "Intends to continue breastfeeding after anesthesia"),
  c(2000000098, "LOSPOR:PREOP_A16_GUPTA_PROCEDURE_TYPE", "Procedure type for the Gupta cardiac risk"),
  c(2000000099, "LOSPOR:PREOP_P1_PREMATURITY_NICU", "History of prematurity or neonatal intensive care"),
  c(2000000100, "LOSPOR:PREOP_P1_GESTATIONAL_AGE_KNOWN", "Gestational age at birth known"),
  c(2000000101, "LOSPOR:PREOP_P2_HOME_OXYGEN_NIV", "Home oxygen or non-invasive ventilation"),
  c(2000000102, "LOSPOR:PREOP_P3_FEEDING_SWALLOWING", "Feeding or swallowing difficulty"),
  c(2000000103, "LOSPOR:PREOP_P4_SLEEP_DISORDERED_BREATHING", "Sleep-disordered breathing"),
  c(2000000104, "LOSPOR:PREOP_P10_FAMILY_CHILD_UNEXPLAINED_DEATH", "Death of a child in the family from an unknown cause"),
  // 10.19.0: the rate of an infusion or a fluid as it was changed during the case.
  c(2000000105, "LOSPOR:INFUSION_RATE", "Infusion dose rate after a change"),
  c(2000000106, "LOSPOR:FLUID_RATE_ML_PER_HOUR", "Intravenous fluid rate"),
  // 10.22.0: the answer of an allergy to the class; no vocabulary has a standard concept for it.
  c(2000000107, "LOSPOR:DRUG_ALLERGY=MUSCLE_RELAXANTS", "Neuromuscular blocking agents"),
])

const BY_CODE = new Map(LOSPOR_CONCEPTS.filter(row => !row.retired).map(row => [row.code, row.conceptId]))

/**
 * The code a row is looked up by. Several sources carry a variable part that is
 * not a different idea: the fasting category, the line that failed, the shock.
 */
function codeOf(source: string): string {
  if (/^LOSPOR:PEDIATRIC_NPO_.+_HOURS$/.test(source)) return "LOSPOR:PEDIATRIC_NPO_HOURS"
  if (/^LOSPOR:ADULT_NPO_.+_HOURS$/.test(source)) return "LOSPOR:ADULT_NPO_HOURS"
  if (/^VASCULAR_ACCESS:.+:failed$/.test(source)) return "LOSPOR:VASCULAR_ACCESS_FAILED"
  if (/^INTRAOP_EVENT:(Defibrillation|Cardioversion):energy$/.test(source)) return "LOSPOR:DEFIBRILLATION_ENERGY_J"
  return source
}

/** LOSPOR's concept for a source value (and, for a selection, its answer); 0 when it has none. */
export function losporConceptId(source: string | null | undefined, value?: string | null): number {
  if (!source) return 0
  const code = codeOf(source)
  return (value != null ? BY_CODE.get(`${code}=${value}`) : undefined) ?? BY_CODE.get(code) ?? 0
}

/** The vocabulary as OMOP CONCEPT rows, to load beside the OHDSI vocabularies. */
export function losporVocabularyConceptRows() {
  return LOSPOR_CONCEPTS.map(row => ({
    concept_id: row.conceptId,
    concept_name: row.name,
    domain_id: row.domain,
    vocabulary_id: LOSPOR_VOCABULARY_ID,
    concept_class_id: row.conceptClass,
    standard_concept: row.retired ? null : "S",
    concept_code: row.code,
    valid_start_date: "2026-11-15",
    valid_end_date: row.retired ? "2026-11-15" : "2099-12-31",
    invalid_reason: row.retired ? "D" : null,
  }))
}

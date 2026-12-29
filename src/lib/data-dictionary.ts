// 4.15.0 (10.14.0) adds nil by mouth for adults and for emergencies. An
// adult's assignment leaves as the children's does, under LOSPOR:ADULT_NPO_*
// (concept LOSPOR:ADULT_NPO_HOURS). An emergency records the last intake of
// each kind instead of an order: LOINC 67517-3 at the moment of the intake,
// or the answer Unknown. The aspiration-risk factors are read from the record
// (medications, diagnoses, pregnancy) and are not stored or exported. Additive:
// no earlier case holds any of them.
//
// 4.13.0 (10.6.0) changes no column. A hospital can now make the preoperative
// blood pressure, heart rate and respiratory rate optional before theatre --
// the whole vitals section or one reading, for adults or children separately --
// so a reading nobody recorded can be the site's routine rather than a gap.
// The missingness rules of those four entries say so. A current medication
// not in the drug list can also be typed as written, where the hospital
// allows it: concept 0, and its name cleaned like a note.
//
// 4.17.0 (10.22.0) codes allergies as what they are. Every named allergy left as
// Allergy to drug (439224), eggs and pollen included, and a common allergen
// had no concept for the substance. Now the finding is Allergic disposition
// (43530807) for what is not a medicine, under its own source value
// LOSPOR:ALLERGY; the substance is the answer; and a drug group ("penicillins")
// is the SNOMED allergy to it. Cases saved earlier are coded the same way.
// 2000000107 is new. A query on LOSPOR:DRUG_ALLERGY no longer finds foods.
//
// 4.16.0 (10.19.0) codes what still left at concept 0: a stylet and a surgical
// airway tube as devices, awake, retrograde and supraglottic-guided intubation
// as procedures, a stay in recovery and a death as dispositions, hypertonic
// saline and sodium citrate. Every preoperative question now has a concept: a
// standard one where one says the same, else LOSPOR's own (2000000079 to
// 2000000104). Each change of an infusion's or a fluid's rate is exported.
//
// 4.9.0 exports a plan as a plan. The planned operation is an observation
// (Planned procedure, 4226140) with its urgency as qualifier_concept_id, and
// a procedure_occurrence only once the timeline shows the operation started.
// It adds the preoperative ward orders and medication instructions, each an
// observation typed 32833 (EHR order), the premedication ordered at the preop
// visit as drug_exposure typed 32833 (PREMED_ORDER:), and the observation table's standard
// qualifier and unit columns (0 and empty on every other row). Nothing has
// been exported for research yet, so no dataset needs migrating.
//
// 4.8.0 records target-controlled infusions: the model and site, each target
// (TCI_TARGET), and the amount -- the pump's own total when entered on the
// stop, else the model's calculation -- as the drug_exposure dose. Both totals
// are kept beside it. Additive: no earlier event is a TCI infusion.
// It also dates and times every row on the theatre's clock: *_date is the
// local calendar date in the case's zone (IntraoperativeRecord.timezone) and
// *_datetime the local time with its offset ("2026-06-02T01:30:00+03:00"),
// the same instant as before. A case begun between midnight and the UTC
// offset used to be dated the day before. A case with no recorded zone keeps
// UTC. Nothing has been exported for research yet, so no dataset needs
// migrating.
//
// 4.7.0 records both rates of a drug infusion: the dose rate as before, and
// the pump rate in mL/h worked out from the syringe strength, with the
// strength itself. Their millilitres count in the fluid balance as
// infusionsMl. Additive: older events simply have no pump rate.
//
// 4.6.0 records paediatric fasting as nil-by-mouth assignments in hours before
// surgery, one row per intake, rather than a last-intake time judged against
// the moment of the preop visit. No case holds the old shape: no appliance
// has been released.
//
// 4.5.0 keeps scores as their raw inputs and counts. GUTA_SCORE, never filled
// in, is replaced by GUPTA_MICA_RISK_PERCENT, derived at export from its stored
// inputs; POVOC_RISK_PERCENT is now derived from the POVOC count rather than
// read from a stored column, so older and newer cases export the same value.
//
// 4.4.0 adds what three monitors read, rather than only that they were on. The
// sixteen monitoring flags are yes/no for the whole case, so a BIS that sat at
// 55 and one that dropped to 22 for twenty minutes were the same record, as
// were a train-of-four of 0.9 and one of 0.4 at extubation. Depth of
// anaesthesia and adequacy of reversal are what these monitors exist to answer.
// Each value is bound to its flag and cleared with it, so a reading never
// outlives the monitor that produced it. CVP is stored and exported in mmHg
// whatever unit was typed: the entry unit is a per-user display preference and
// a column following it could not be pooled.
//
// 4.11.0 (10.2.0) adds suggestion_source_value to the six clinical tables (the
// rule an entry was made from, null for one charted by hand), the DEATH table
// for a death in theatre, the resuscitation and front-of-neck events, jet
// ventilation with its pressure and rate, each airway device as its own row
// with its state (and a placement procedure per entry at its own time), a vascular
// line dated at the time it went in, every tourniquet with its site and side, and a
// failed vascular line as its own observation, the moment of every drug dose and
// the standard route concept beside the route as written.
//
// 4.10.0 adds the intraoperative shock (a procedure with its energy beside
// it) and gives a complication charted on the timeline its exact date: the
// timed complications of 10.1.0 reach the same rows the old text items did,
// mapped the same way. CONDITION_OCCURRENCE gains the CDM's start and end
// date-times, so a complication carries its instant and an episode logged
// from the vitals questions its end.
//
// 4.3.0 documents what the traceability pass found: the risk-score and COLDS
// factors, which exported their totals and not one component; the allergy flag,
// whose absence made a documented "no known allergies" identical to an unasked
// question; and the superseded storage -- JSON blobs and free-text columns a
// mirror table now carries -- which is marked rather than deleted, because an
// empty column called complications reads as "no complications".
//
// 4.2.0 adds bloodLossMl, the first intraoperative quantity a clinician enters
// that is not derivable from the fluid events. Crystalloids, colloids and blood
// products are projections of what was actually given; blood lost is an
// observation only the anaesthetist can make. NULL means not recorded, which is
// deliberately distinct from a recorded 0 mL.
//
// 4.1.0 points the entries at columns that exist. Twenty-six entries declared
// observation.value_as_number, a column the export did not have until
// source_version 3.7.0 added it; five more named a column by a name the export
// has never used (visit_start_datetime, visit_end_datetime, route_concept_id,
// and the anaesthesia techniques, which are procedure rows rather than
// observations). Every numeric allowed range is now the one the validator in
// @lospor/core enforces, rather than the narrower range that felt plausible
// when the entry was written: the dictionary said height 50-250 cm and weight
// 1-300 kg while the app has always accepted 20-280 and 0.1-700, so every
// neonate on file sat outside its own documented range and would have read as
// a data-quality problem. A test holds the two together from now on. Nothing
// has been exported under 4.0.0, so no dataset needs migrating.
//
// 4.0.0 renamed every source value to NAMESPACE:CODE and added height and
// weight, which were documented but never exported. Nothing had been exported
// under 3.x, so no dataset needs migrating.
export const DICTIONARY_VERSION = "4.17.0"

export interface DictionaryEntry {
  name: string
  /**
   * Where the value lands in the export, as "table.column (SOURCE_CODE)".
   *
   * For an entry marked `exported: false` this describes where it *would* go
   * and is not a claim that anything arrives -- see that field.
   */
  exportName: string
  meaning: string
  unit?: string
  type: "integer" | "float" | "string" | "boolean" | "datetime" | "enum" | "concept_id" | "json"
  allowedValues?: string
  missingnessRule: string
  derivationRule?: string
  sourceTable: string
  sourceColumn: string
  /**
   * False when the field is collected and deliberately never leaves.
   *
   * Silence is the wrong way to record that. A researcher who cannot find a
   * field in the dictionary does not conclude it is withheld -- they conclude
   * the dictionary is incomplete, go looking, and eventually ask somebody. And
   * the hospital has no written statement of which free text stays inside it,
   * which is the question a DPO asks first.
   *
   * Absent means exported, which is true of all but a handful of entries.
   */
  exported?: false
  versionIntroduced: string
}

export const DATA_DICTIONARY: DictionaryEntry[] = [
  // ── Visit occurrence ──────────────────────────────────────────────────────────
  {
    name: "visit_occurrence_id",
    exportName: "visit_occurrence.visit_occurrence_id",
    meaning: "Unique identifier for the perioperative visit",
    type: "integer",
    missingnessRule: "Always present",
    derivationRule: "Deterministic hash of case.id, truncated to 53-bit safe integer",
    sourceTable: "Case", sourceColumn: "id",
    versionIntroduced: "3.0.0",
  },
  {
    name: "person_id",
    exportName: "visit_occurrence.person_id",
    meaning: "Pseudonymised patient identifier — not reversible without source DB",
    type: "integer",
    missingnessRule: "Always present",
    derivationRule: "SHA-256 hash of case.id → 53-bit safe integer",
    sourceTable: "Case", sourceColumn: "id",
    versionIntroduced: "3.0.0",
  },
  {
    name: "visit_start_date",
    exportName: "visit_occurrence.visit_start_date",
    meaning: "Day of the anaesthetic. A date, not an instant — the exact start time is not exported at visit level, only on the individual intraoperative events",
    type: "datetime",
    missingnessRule: "NULL only if the case carries no usable date at all; a case with no recorded start falls back to the day it was created",
    derivationRule: "intraop.startedAt, else the legacy startTime when it carries a real date, else case.createdAt. The legacy wall-clock columns sit on a dummy 2000-01-01 date and are never exported as the day of surgery",
    sourceTable: "IntraoperativeRecord", sourceColumn: "startedAt / startTime",
    versionIntroduced: "3.0.0",
  },
  {
    name: "visit_end_date",
    exportName: "visit_occurrence.visit_end_date",
    meaning: "Day the anaesthetic ended, which for an overnight case is not the day it started",
    type: "datetime",
    missingnessRule: "NULL only if the case carries no usable date at all",
    derivationRule: "intraop.endedAt, else the legacy endTime when it carries a real date, else the start date",
    sourceTable: "IntraoperativeRecord", sourceColumn: "endedAt / endTime",
    versionIntroduced: "3.0.0",
  },
  // ── Preop demographics ────────────────────────────────────────────────────────
  {
    name: "ageYears",
    exportName: "measurement.value_as_number (LOSPOR:AGE_YEARS)",
    meaning: "Patient age at time of anaesthesia, in whole years, as SNOMED "
      + "4314456 (Current chronological age) in UCUM years (unit 9448). OMOP "
      + "tooling normally derives age from person.year_of_birth and a visit "
      + "date; this register coarsens the birth year deliberately, so the "
      + "recorded age is the more precise of the two.",
    unit: "years",
    type: "integer",
    allowedValues: "0–149",
    missingnessRule: "NULL = not recorded by clinician",
    sourceTable: "PreoperativeAssessment", sourceColumn: "ageYears",
    versionIntroduced: "3.0.0",
  },
  {
    name: "sex",
    exportName: "person.gender_concept_id",
    meaning: "Biological sex at birth",
    type: "enum",
    allowedValues: "'MALE' | 'FEMALE'",
    missingnessRule: "NULL = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "sex",
    versionIntroduced: "3.0.0",
  },
  {
    name: "heightCm",
    exportName: "measurement.value_as_number (LOINC:8302-2)",
    meaning: "Patient height",
    unit: "cm",
    type: "float",
    // The range the app actually enforces (clinical-validation in @lospor/core).
    // The dictionary previously said 50–250, which excludes every neonate the
    // paediatric mode exists to record: a researcher would have read a real
    // 34 cm preterm height as out-of-range noise.
    allowedValues: "20–280",
    missingnessRule: "NULL = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "heightCm",
    versionIntroduced: "3.0.0",
  },
  {
    name: "weightKg",
    exportName: "measurement.value_as_number (LOINC:29463-7)",
    meaning: "Patient weight",
    unit: "kg",
    type: "float",
    // As enforced by clinical-validation in @lospor/core. The lower bound
    // matters: a 0.6 kg preterm infant is a real weight and every dose on that
    // chart was calculated from it.
    allowedValues: "0.1–700",
    missingnessRule: "NULL = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "weightKg",
    versionIntroduced: "3.0.0",
  },
  {
    name: "bpSystolic",
    exportName: "measurement.value_as_number (LOINC:8480-6)",
    meaning: "Preoperative systolic blood pressure",
    unit: "mmHg",
    type: "integer",
    allowedValues: "10–300",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained, which is a finding about the patient. Blank with an empty value_as_concept_id = nobody recorded it. These are different statements and must not be pooled: unobtainable readings cluster in shocked, arrhythmic and peripherally shut-down patients, so excluding them as missing data drops the sickest cases and makes the cohort look healthier than it was. Since 4.13.0 a hospital can make this reading optional before theatre (the whole vitals section or this reading alone, for adults or children separately), so at such a site a reading nobody recorded is routine rather than a gap, typically on paediatric lists",
    sourceTable: "PreoperativeAssessment", sourceColumn: "bpSystolic",
    versionIntroduced: "3.0.0",
  },
  {
    name: "bpDiastolic",
    exportName: "measurement.value_as_number (LOINC:8462-4)",
    meaning: "Preoperative diastolic blood pressure",
    unit: "mmHg",
    type: "integer",
    allowedValues: "5–200",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained, which is a finding about the patient. Blank with an empty value_as_concept_id = nobody recorded it. These are different statements and must not be pooled: unobtainable readings cluster in shocked, arrhythmic and peripherally shut-down patients, so excluding them as missing data drops the sickest cases and makes the cohort look healthier than it was. Since 4.13.0 a hospital can make this reading optional before theatre (the whole vitals section or this reading alone, for adults or children separately), so at such a site a reading nobody recorded is routine rather than a gap, typically on paediatric lists",
    sourceTable: "PreoperativeAssessment", sourceColumn: "bpDiastolic",
    versionIntroduced: "3.0.0",
  },
  {
    name: "heartRate",
    exportName: "measurement.value_as_number (LOINC:8867-4)",
    meaning: "Preoperative heart rate",
    unit: "bpm",
    type: "integer",
    allowedValues: "10–350",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained, which is a finding about the patient. Blank with an empty value_as_concept_id = nobody recorded it. These are different statements and must not be pooled: unobtainable readings cluster in shocked, arrhythmic and peripherally shut-down patients, so excluding them as missing data drops the sickest cases and makes the cohort look healthier than it was. Since 4.13.0 a hospital can make this reading optional before theatre (the whole vitals section or this reading alone, for adults or children separately), so at such a site a reading nobody recorded is routine rather than a gap, typically on paediatric lists",
    sourceTable: "PreoperativeAssessment", sourceColumn: "heartRate",
    versionIntroduced: "3.0.0",
  },
  {
    name: "spO2",
    exportName: "measurement.value_as_number (LOINC:59408-5)",
    meaning: "Preoperative peripheral oxygen saturation",
    unit: "%",
    type: "integer",
    allowedValues: "0–100",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained, which is a finding about the patient. Blank with an empty value_as_concept_id = nobody recorded it. These are different statements and must not be pooled: unobtainable readings cluster in shocked, arrhythmic and peripherally shut-down patients, so excluding them as missing data drops the sickest cases and makes the cohort look healthier than it was",
    sourceTable: "PreoperativeAssessment", sourceColumn: "spO2",
    versionIntroduced: "3.0.0",
  },
  {
    name: "temperature",
    exportName: "measurement.value_as_number (LOINC:8310-5)",
    meaning: "Preoperative body temperature",
    unit: "°C",
    type: "float",
    allowedValues: "25–45",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained, which is a finding about the patient. Blank with an empty value_as_concept_id = nobody recorded it. These are different statements and must not be pooled: unobtainable readings cluster in shocked, arrhythmic and peripherally shut-down patients, so excluding them as missing data drops the sickest cases and makes the cohort look healthier than it was",
    sourceTable: "PreoperativeAssessment", sourceColumn: "temperature",
    versionIntroduced: "3.0.0",
  },
  {
    name: "respiratoryRate",
    exportName: "measurement.value_as_number (LOINC:9279-1)",
    meaning: "Preoperative respiratory rate",
    unit: "breaths/min",
    type: "integer",
    allowedValues: "0–150",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained, which is a finding about the patient. Blank with an empty value_as_concept_id = nobody recorded it. These are different statements and must not be pooled: unobtainable readings cluster in shocked, arrhythmic and peripherally shut-down patients, so excluding them as missing data drops the sickest cases and makes the cohort look healthier than it was. Since 4.13.0 a hospital can make this reading optional before theatre (the whole vitals section or this reading alone, for adults or children separately), so at such a site a reading nobody recorded is routine rather than a gap, typically on paediatric lists",
    sourceTable: "PreoperativeAssessment", sourceColumn: "respiratoryRate",
    versionIntroduced: "3.0.0",
  },
  // ── Preop scores ──────────────────────────────────────────────────────────────
  {
    name: "asaScore",
    exportName: "measurement.value_as_concept_id (LOSPOR:ASA_CLASS)",
    meaning: "ASA Physical Status Classification, as SNOMED concept 4199571 with "
      + "the class in value_as_concept_id (1=4186042, 2=4184967, 3=4186043, "
      + "4=4211334, 5=4186044, 6=4186045). The reported string, including any E "
      + "suffix, stays in value_source_value; urgency itself is carried by "
      + "emergencySurgery, as there is no ASA-with-E concept.",
    type: "concept_id",
    allowedValues: "'1'|'2'|'3'|'4'|'5'|'6', optionally suffixed 'E' in value_source_value",
    missingnessRule: "Absent row = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "asaScore",
    versionIntroduced: "3.0.0",
  },
  {
    name: "rcriIschemicHeart",
    exportName: "observation.value_as_concept_id (LOSPOR:RCRI_ISCHEMIC_HEART)",
    meaning: "Ischaemic heart disease, as a Revised Cardiac Risk Index factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rcriIschemicHeart",
    versionIntroduced: "4.3.0",
  },
  {
    name: "rcriCHF",
    exportName: "observation.value_as_concept_id (LOSPOR:RCRI_CHF)",
    meaning: "Congestive heart failure, as an RCRI factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rcriCHF",
    versionIntroduced: "4.3.0",
  },
  {
    name: "rcriCVD",
    exportName: "observation.value_as_concept_id (LOSPOR:RCRI_CVD)",
    meaning: "Cerebrovascular disease, as an RCRI factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rcriCVD",
    versionIntroduced: "4.3.0",
  },
  {
    name: "rcriInsulinDM",
    exportName: "observation.value_as_concept_id (LOSPOR:RCRI_INSULIN_DM)",
    meaning: "Insulin-treated diabetes, as an RCRI factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rcriInsulinDM",
    versionIntroduced: "4.3.0",
  },
  {
    name: "rcriCreatinine",
    exportName: "observation.value_as_concept_id (LOSPOR:RCRI_CREATININE)",
    meaning: "Creatinine above the RCRI threshold, as an RCRI factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rcriCreatinine",
    versionIntroduced: "4.3.0",
  },
  {
    name: "apfelPONVHistory",
    exportName: "observation.value_as_concept_id (LOSPOR:APFEL_PONV_HISTORY)",
    meaning: "History of postoperative nausea and vomiting or motion sickness, as an Apfel factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "apfelPONVHistory",
    versionIntroduced: "4.3.0",
  },
  {
    name: "apfelPostopOpioids",
    exportName: "observation.value_as_concept_id (LOSPOR:APFEL_POSTOP_OPIOIDS)",
    meaning: "Expected postoperative opioids, as an Apfel factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "apfelPostopOpioids",
    versionIntroduced: "4.3.0",
  },
  {
    name: "stopbangSnoring",
    exportName: "observation.value_as_concept_id (LOSPOR:STOPBANG_SNORING)",
    meaning: "Loud snoring, as a STOP-BANG factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "stopbangSnoring",
    versionIntroduced: "4.3.0",
  },
  {
    name: "stopbangTired",
    exportName: "observation.value_as_concept_id (LOSPOR:STOPBANG_TIRED)",
    meaning: "Daytime tiredness, as a STOP-BANG factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "stopbangTired",
    versionIntroduced: "4.3.0",
  },
  {
    name: "stopbangObserved",
    exportName: "observation.value_as_concept_id (LOSPOR:STOPBANG_OBSERVED_APNOEA)",
    meaning: "Observed apnoea, as a STOP-BANG factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "stopbangObserved",
    versionIntroduced: "4.3.0",
  },
  {
    name: "stopbangBP",
    exportName: "observation.value_as_concept_id (LOSPOR:STOPBANG_BP)",
    meaning: "Treated hypertension, as a STOP-BANG factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "stopbangBP",
    versionIntroduced: "4.3.0",
  },
  {
    name: "stopbangNeck",
    exportName: "observation.value_as_concept_id (LOSPOR:STOPBANG_NECK)",
    meaning: "Neck circumference above the threshold, as a STOP-BANG factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "stopbangNeck",
    versionIntroduced: "4.3.0",
  },
  {
    name: "povocSurgeryAtLeast30Minutes",
    exportName: "observation.value_as_concept_id (LOSPOR:POVOC_SURGERY_30_MIN)",
    meaning: "Surgery lasting at least 30 minutes, as a POVOC factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "povocSurgeryAtLeast30Minutes",
    versionIntroduced: "4.3.0",
  },
  {
    name: "povocAgeAtLeast3Years",
    exportName: "observation.value_as_concept_id (LOSPOR:POVOC_AGE_3_YEARS)",
    meaning: "Age at least three years, as a POVOC factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "povocAgeAtLeast3Years",
    versionIntroduced: "4.3.0",
  },
  {
    name: "povocStrabismusSurgery",
    exportName: "observation.value_as_concept_id (LOSPOR:POVOC_STRABISMUS)",
    meaning: "Strabismus surgery, as a POVOC factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "povocStrabismusSurgery",
    versionIntroduced: "4.3.0",
  },
  {
    name: "povocHistory",
    exportName: "observation.value_as_concept_id (LOSPOR:POVOC_HISTORY)",
    meaning: "Patient or family history of postoperative vomiting, as a POVOC factor. Answered 4188539 (Yes) or 4188540 (No). The score totals exported and the factors did not, so an RCRI of 3 never said which three -- and for validating or recalibrating a risk model the factors are the data and the total is the derivation.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked. The column is nullable, so a recorded false is exported as No and is a different statement from silence",
    sourceTable: "PreoperativeAssessment", sourceColumn: "povocHistory",
    versionIntroduced: "4.3.0",
  },
  {
    name: "rcriScore",
    exportName: "measurement.value_as_number (LOSPOR:RCRI)",
    meaning: "Revised Cardiac Risk Index score",
    type: "integer",
    allowedValues: "0–6",
    missingnessRule: "NULL = not computed (missing inputs)",
    derivationRule: "Sum of 6 binary risk factors selected by clinician",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rcriScore",
    versionIntroduced: "3.0.0",
  },
  {
    name: "apfelScore",
    exportName: "observation.value_as_number (LOSPOR:APFEL)",
    meaning: "Apfel score for PONV risk",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "NULL = not computed",
    derivationRule: "Sum of 4 binary risk factors",
    sourceTable: "PreoperativeAssessment", sourceColumn: "apfelScore",
    versionIntroduced: "3.0.0",
  },
  {
    name: "stopBangScore",
    exportName: "measurement.value_as_number (LOSPOR:STOP_BANG)",
    meaning: "STOP-BANG obstructive sleep apnoea screening score",
    type: "integer",
    allowedValues: "0–8",
    missingnessRule: "NULL = not computed",
    derivationRule: "Sum of 8 binary screening items",
    sourceTable: "PreoperativeAssessment", sourceColumn: "stopBangScore",
    versionIntroduced: "3.0.0",
  },
  {
    name: "emergencySurgery",
    exportName: "observation.qualifier_concept_id (planned operation) + procedure_occurrence.modifier_concept_id (operation performed)",
    meaning: "Whether the operation was booked as an emergency. A qualifier, "
      + "never a row of its own: on the planned-operation observation as "
      + "qualifier_concept_id, and on the operation performed (when the "
      + "timeline shows it started) as procedure_occurrence.modifier_concept_id, "
      + "using SNOMED Qualifier Values: 4093606 (Emergency) against 4013731 "
      + "(Elective). One operation still counts as one in either table. The two are one toggle in the form and cannot both be "
      + "true; a case recorded before the field existed carries modifier 0. "
      + "There used to be a LOSPOR:EMERGENCY_SURGERY observation carrying the "
      + "same fact at concept 0; it was removed, because a query counting both "
      + "counted every emergency case twice.",
    type: "boolean",
    missingnessRule: "NULL = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "emergencySurgery",
    versionIntroduced: "3.0.0",
  },
  {
    name: "highRiskSurgery",
    exportName: "observation.value_as_string (LOSPOR:HIGH_RISK_SURGERY)",
    meaning: "Whether the procedure was classified as high-risk. Carries SNOMED "
      + "4250613 (At increased risk for perioperative injury), which is an "
      + "approximation and should be read as one: RCRI defines high-risk by "
      + "operation type — intraperitoneal, intrathoracic, suprainguinal "
      + "vascular — and no concept exists for that category. Anyone pooling on "
      + "4250613 across sites is pooling this operation-type flag with other "
      + "sites' patient-risk assessments. The operation itself is exported with "
      + "its own concept, so the category can be derived from it instead.",
    type: "boolean",
    missingnessRule: "NULL = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "highRiskSurgery",
    versionIntroduced: "3.0.0",
  },
  {
    name: "elective",
    exportName: "observation.qualifier_concept_id + procedure_occurrence.modifier_concept_id (LOSPOR:ELECTIVE_SURGERY)",
    meaning: "An elective case, as SNOMED Qualifier Value 4013731 on the "
      + "planned operation and on the operation performed. Derived from emergencySurgery being false rather than "
      + "stored separately: the form records one urgency toggle. Until 4.3.0 "
      + "this left the building nowhere at all — only emergency did, so an "
      + "elective case was indistinguishable from one where urgency was never "
      + "recorded.",
    type: "concept_id",
    missingnessRule: "Modifier 0 = urgency not recorded, which is a case predating the field",
    sourceTable: "PreoperativeAssessment", sourceColumn: "emergencySurgery",
    versionIntroduced: "4.3.0",
  },
  {
    name: "difficultAirwayHistory",
    exportName: "observation.value_as_concept_id (LOSPOR:DIFFICULT_AIRWAY_HISTORY)",
    meaning: "History of difficult airway, as SNOMED 37397718 (Difficult "
      + "intubation) answered with 4188539 (Yes) or 4188540 (No). The "
      + "vocabulary's own history shape — question 1340204 (History of event) "
      + "with this concept as the value — is deliberately not used: it can only "
      + "state that a difficult intubation happened, and a documented 'no known "
      + "difficult airway' would then be expressed by an absent row, which "
      + "cannot be told apart from never having asked. A previous difficult "
      + "intubation outweighs every bedside test, so the denial is itself a "
      + "finding another anaesthetist relies on.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "difficultAirwayHistory",
    versionIntroduced: "3.0.0",
  },
  {
    name: "mallampati",
    exportName: "measurement.value_as_concept_id (LOSPOR:MALLAMPATI)",
    meaning: "Mallampati airway classification",
    type: "enum",
    allowedValues: "'I'|'II'|'III'|'IV'",
    missingnessRule: "NULL = not assessed",
    sourceTable: "PreoperativeAssessment", sourceColumn: "mallampati",
    versionIntroduced: "3.0.0",
  },
  // ── Intraop ───────────────────────────────────────────────────────────────────
  {
    name: "durationMinutes",
    exportName: "observation.value_as_number (LOSPOR:ANAESTHESIA_DURATION_MIN)",
    meaning: "Total anaesthesia duration",
    unit: "minutes",
    type: "float",
    allowedValues: "0–1440",
    missingnessRule: "NULL = start or end time not recorded",
    derivationRule: "Derived from intraop.startTime and intraop.endTime if both present, else stored value",
    sourceTable: "IntraoperativeRecord", sourceColumn: "durationMinutes",
    versionIntroduced: "3.0.0",
  },
  {
    name: "techniques",
    // One procedure row per technique, not one observation carrying a list.
    // The dictionary named an observation code that has never been emitted, so
    // a researcher filtering observations for LOSPOR:ANAESTHESIA_TECHNIQUE got
    // nothing back and would have read that as "no technique recorded".
    exportName: "procedure_occurrence.procedure_concept_id",
    meaning: "Anaesthesia techniques used (multi-select), one procedure row per "
      + "technique, each source value prefixed ANAESTHESIA_TECHNIQUE:. Coded as "
      + "SNOMED: 4174669 (Administration of general anesthetic), 40490493 "
      + "(Target controlled total intravenous anesthesia), 4332593 "
      + "(Spinal anesthesia), 4078199 (Epidural anesthesia), 4219502 "
      + "(Sedation). GENERAL is 4174669 rather than 4171773 (Operative general "
      + "anesthesia), which looked like the obvious parent and is not one: "
      + "4171773 is a sibling of GENERAL_INHALATION and GENERAL_TIVA under "
      + "4174669, not their ancestor, so a cohort built on 4171773 and its "
      + "descendants misses every inhalational and every TIVA case -- the "
      + "opposite of what a general-anaesthetic filter should return. 4174669 "
      + "is verified, against CONCEPT_ANCESTOR, as the true parent of all three "
      + "maintenance routes, and its descendant set stops at general "
      + "anaesthesia: sedation sits elsewhere, under 4249997, so this does not "
      + "also sweep in sedation cases. "
      + "The technique tree is deeper than the vocabulary, so a node below a "
      + "coded one takes its nearest coded ancestor -- SPINAL_SINGLE_LUMBAR is "
      + "coded as spinal anaesthesia -- and the exact node stays in "
      + "procedure_source_value, so nothing is flattened away. A node with no "
      + "coded ancestor is 0. The block regions are coded from the matching "
      + "SNOMED family -- 4140397 (Local anesthetic nerve block), 4332443 "
      + "(upper limb), 4333960 (lower limb), 4125199 (trunk) -- so most named "
      + "blocks inherit something true. Beneath GENERAL, the three maintenance "
      + "routes are coded individually: 4118897 (Inhalation general "
      + "anesthesia) or 4086418 (Total intravenous anesthesia). A balanced "
      + "anaesthetic stays at 4171773 (Operative general anesthesia) on "
      + "purpose rather than inheriting GENERAL's own concept: TIVA means "
      + "total intravenous, so a case running a volatile is not TIVA, and it "
      + "is not inhalation-only either, so neither sibling is true of it and "
      + "4171773 is the correct answer rather than a fallback. The drug rows "
      + "distinguish maintenance "
      + "route more precisely in any case, including a case that switched "
      + "mid-operation, which no single technique code expresses. "
      + "The neuraxial family carries 4228322 "
      + "(Neuraxial nerve block), 4335024 (combined spinal-epidural) and "
      + "37159083 (dural puncture epidural), each its own concept rather than a "
      + "neighbour. The eye blocks are coded per leaf -- 4123785 peribulbar, "
      + "4123784 retrobulbar, 4335044 topical -- because the umbrella that "
      + "would cover them, 4123783 (Ocular infiltration), is false for the "
      + "topical case. Sub-Tenon block has no concept in any vocabulary here "
      + "and inherits the peripheral umbrella; that is a gap in the vocabulary, "
      + "not an omission. Named peripheral leaves are being mapped in batches: "
      + "so far TAP (44783705, the international SNOMED concept rather than "
      + "the UK national extension 44808433 for the same procedure), femoral "
      + "(4336456), adductor canal (4333280, coded as the saphenous nerve "
      + "block it procedurally is -- no 'adductor canal block' procedure "
      + "concept exists in this vocabulary) and interscalene (4333843). "
      + "BLOCK_SCIATIC carries 4215528, Local anesthetic sciatic nerve block; "
      + "lateral approach, by product decision rather than derived fact: "
      + "SNOMED splits the sciatic block by approach with no unqualified "
      + "concept, and the form does not record which approach was used, so "
      + "this states one specific approach for every case. Revisit if the form "
      + "gains an approach field. The remaining three brachial plexus "
      + "approaches are also mapped: 4332444 supraclavicular, 4332445 "
      + "infraclavicular, 4336448 axillary. Intercostal carries 4332575. "
      + "Ilioinguinal/iliohypogastric is the same shape of gap as the sciatic "
      + "approach: the form has one checkbox for both nerves and SNOMED has two "
      + "concepts with no combined one, so 4333290 (ilioinguinal) is coded and "
      + "the iliohypogastric half (4332577) is not, by product decision. "
      + "PECS I carries 37017575, Local anesthetic pectoral compartment nerve "
      + "block: no concept is literally named PECS I, but 37017575 is the "
      + "vocabulary's own parent of PECS II (37397715), one level up, mirroring "
      + "the clinical relationship between the two techniques rather than "
      + "standing in for a missing name. Serratus plane carries 37018762. ESP "
      + "carries 37311663, the only ESP concept here, which names ultrasound "
      + "guidance the form does not record -- accepted because ESP is not a "
      + "landmark technique in current practice. Paravertebral carries 4205280, "
      + "unqualified, rather than the thoracic or lumbar variants, because the "
      + "form does not ask which level. Wrist (4332447), elbow (4332446, "
      + "unqualified rather than ulnar/radial/median-at-elbow) and digital "
      + "(4333956, the hand-specific concept, scoped correctly since this leaf "
      + "sits under Upper extremity) complete the named upper-limb blocks. "
      + "Bier block carries 4117443, Local anesthetic intravenous regional "
      + "block: there is no concept literally named Bier block, and IVRA is "
      + "the technical term this maps to exactly. "
      + "LOCAL carries 4124873, Wound infiltration of local anesthetic, and "
      + "not 4303995 (Local anesthesia): that concept looked like the obvious "
      + "umbrella and is verified, against CONCEPT_ANCESTOR, as the parent of "
      + "the entire nerve block family too, so using it would give a plain "
      + "wound infiltration the same lineage as a spinal or a TAP block. "
      + "Popliteal is coded the same way and for the same reason as sciatic: "
      + "4215528 (lateral approach), since a popliteal block is a sciatic "
      + "block at the popliteal fossa with no procedure concept of its own. "
      + "REGIONAL now carries 4100052, mapped only once the tree beneath it "
      + "was finished so mapping it would not silently mark undecided work as "
      + "done. Three nodes still resolve to 0 before reaching it: BLOCK_QL "
      + "(quadratus lumborum) and BLOCK_RECTUS (rectus sheath) have no "
      + "procedure concept anywhere in this vocabulary, only anatomy and, for "
      + "QL, a syndrome; BLOCK_SUB_TENONS has nothing at all, since the only "
      + "matches for 'tenon' are drug names and orbital inflammation. All "
      + "three are confirmed gaps in the vocabulary rather than undecided "
      + "work, and they inherit their nearer region ancestor rather than "
      + "REGIONAL itself. There is no plain "
      + "General anesthesia concept in this vocabulary; the ones that exist are "
      + "CIEL, MeSH, SUS and NDFRT, which do not ship here.",
    type: "string",
    allowedValues: "ANAESTHESIA_TECHNIQUE:<technique>",
    missingnessRule: "No row = no technique recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "techniques",
    versionIntroduced: "3.0.0",
  },
  {
    name: "medications",
    exportName: "drug_exposure.drug_concept_id (via ATC→OMOP map)",
    meaning: "A medication the patient reported taking at home, coded where "
      + "an ATC code resolves one. drug_type_concept_id is 32865, Patient "
      + "self-report -- this is what was told to the assessor, not something "
      + "witnessed being given, which is what separates it from the same drug "
      + "recorded as a premedication or an intraop dose (both 32818, EHR "
      + "administration record; see event.atcCode). An allergy is not "
      + "included here: Medication.kind ALLERGY is the opposite claim and is "
      + "exported as an observation instead, so it can never be read as a dose. "
      + "A combination product (9.13.3) takes its own RxNorm Clinical Drug Form "
      + "where one matches every product of those ingredients in the list; "
      + "otherwise it is one row per ingredient, each with the product in "
      + "drug_source_value and no dose, since the recorded dose is the "
      + "product's; and concept 0 when RxNorm names only some of its ingredients. "
      + "The ATC code alone is not used for a combination, since its \"Maps to\" "
      + "can name one ingredient of several. "
      + "Since 4.13.0 a hospital can let a medication not in the list be typed "
      + "as written: it has no ATC code and no INN, exports as concept 0 with "
      + "drug_source_value MEDICATION:<name>, and that name is cleaned like a "
      + "free-text note, since it is not a catalogue drug name.",
    type: "concept_id",
    missingnessRule: "No row = no current medications recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "medications",
    versionIntroduced: "3.0.0",
  },
  {
    name: "preopWardOrders",
    exportName: "observation.value_as_concept_id (PREOP_WARD_ORDER)",
    meaning: "An order the anaesthetist left for the preoperative ward, one "
      + "observation each, typed 32833 (EHR order) and dated the day it was "
      + "placed. A plan, so never a procedure or measurement row: the ward's "
      + "own record of doing it would be that. A correction is Planned "
      + "procedure (4226140) with what is to be done as value_as_concept_id -- "
      + "Electrolyte regulation 4171615, Fluid balance regulation 4175359, "
      + "Acid-base balance regulation 4303565, or 0 for anaemia, "
      + "hypoproteinaemia and a hospital's own rows, which no standard concept "
      + "states -- and its English name as value_as_string. A consultation is "
      + "Patient referral to specialist (4304361) with the specialty's English "
      + "name and its NHIS CL006 code in the source value "
      + "(PREOP_WARD_ORDER:CONSULTATION:NHIS_CL006:<key>). A laboratory test is "
      + "Laboratory test requested (4013385) with the test's own concept as "
      + "the value and its LOINC code in the source value; the morning glucose "
      + "is serum glucose, LOINC 14749-6 (3013826). \"No additional orders\" is "
      + "concept 0 with source PREOP_WARD_ORDER:NO_ADDITIONAL_ORDERS: the ward "
      + "was told nothing more, which is not the same as no orders recorded. An "
      + "order unticked before the case was finalised was cancelled and is not "
      + "exported; its row stays in the database.",
    type: "concept_id",
    missingnessRule: "No row = no ward orders recorded (the section may be switched off at the site)",
    sourceTable: "PreopWardOrder", sourceColumn: "conceptId",
    versionIntroduced: "4.9.0",
  },
  {
    name: "preopMedicationInstructions",
    exportName: "observation.value_as_number (PREOP_MEDICATION_INSTRUCTION)",
    meaning: "An instruction about one of the patient's current medications, "
      + "one observation each, typed 32833 (EHR order). \"Stop taking\" is "
      + "Planned procedure (4226140) with Recommendation to discontinue "
      + "medication (764611) as the value and the hours before surgery as "
      + "value_as_number, unit_concept_id 8505 (hour). \"Don't stop taking\" "
      + "and a hospital's own rows are concept 0, since no standard concept "
      + "says them. value_as_string is the drug in the form drug_source_value "
      + "takes (ATC:<code> - <name>, INN:<inn> - <name>, or MEDICATION:<name>), "
      + "so the instruction can be matched to the drug it is about.",
    type: "integer",
    unit: "h",
    missingnessRule: "No row = no medication instructions recorded (the section may be switched off at the site)",
    sourceTable: "PreopMedicationInstruction", sourceColumn: "hoursBefore",
    versionIntroduced: "4.9.0",
  },
  {
    name: "intraopDefibrillation",
    exportName: "procedure_occurrence.procedure_concept_id (INTRAOP_EVENT:Defibrillation / Cardioversion)",
    meaning: "A shock charted during the case, one procedure_occurrence each, "
      + "timed to the minute it was given: Direct current defibrillation "
      + "(4204802) when not synchronised, Direct current cardioversion "
      + "(4078793) when synchronised. Repeated shocks are repeated rows.",
    type: "concept_id",
    missingnessRule: "No row = no shock charted",
    sourceTable: "CaseEvent", sourceColumn: "label",
    versionIntroduced: "4.10.0",
  },
  {
    name: "intraopDefibrillationEnergy",
    exportName: "measurement.value_as_number (INTRAOP_EVENT:<Defibrillation|Cardioversion>:energy)",
    meaning: "The energy of one shock, in joules (unit_concept_id 9522, J), as a "
      + "measurement at the same instant as its procedure and with its source "
      + "value plus \":energy\". measurement_concept_id is 0: no standard concept "
      + "means energy delivered (LOINC 88667-1 is a device's maximum, a different fact).",
    type: "integer",
    unit: "J",
    allowedValues: "1-360",
    missingnessRule: "No row = no shock charted",
    sourceTable: "CaseEvent", sourceColumn: "value",
    versionIntroduced: "4.10.0",
  },
  {
    name: "intraopComplicationStart",
    exportName: "condition_occurrence.condition_start_datetime (LOSPOR_COMPLICATION)",
    meaning: "The instant a complication with a reviewed concept began, in the "
      + "theatre's local time with its offset: when it was charted on the timeline, "
      + "or the reading a question from the vitals was answered for.",
    type: "datetime",
    missingnessRule: "Blank = a complication from the old line of text, which has no time (its date is the case start)",
    sourceTable: "CaseComplication", sourceColumn: "timestamp",
    versionIntroduced: "4.10.0",
  },
  {
    name: "intraopComplicationEnd",
    exportName: "condition_occurrence.condition_end_date / condition_end_datetime (LOSPOR_COMPLICATION)",
    meaning: "The end of an episode logged from the vitals questions: the first "
      + "reading back inside both the fixed and the statistical limits, or the "
      + "case end when the readings never came back. A moment logged with "
      + "continued logging switched off ends at its own start.",
    type: "datetime",
    missingnessRule: "Blank = a complication charted as a moment on the timeline, or one from the old line of text; never an episode still open, since an open episode is closed at the case end before finalisation",
    sourceTable: "CaseComplication", sourceColumn: "endTimestamp",
    versionIntroduced: "4.10.0",
  },
  {
    name: "fromSuggestion",
    exportName: "drug_exposure.suggestion_source_value (the same column on condition_occurrence, measurement, procedure_occurrence, device_exposure and observation)",
    meaning: "The intraoperative suggestion an entry was made from: a treatment card row (card:Hypotension:ephedrine), a reverse question (reverse:lipid), a reading, lab or reminder question. Non-empty means the entry came from a suggestion the clinician accepted.",
    type: "string",
    missingnessRule: "Blank = charted by hand, or a row that does not come from an intraoperative entry",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.11.0",
  },
  {
    name: "deathInTheatre",
    exportName: "observation.observation_concept_id (4306655 Death, at the Death event; and one row in DEATH: death_date, death_datetime)",
    meaning: "A death charted in theatre, at the first Death event. The cause is not recorded (cause_concept_id 0).",
    type: "datetime",
    missingnessRule: "No row = no death charted in theatre; deaths after the case are outside this register",
    sourceTable: "CaseEvent", sourceColumn: "timestamp",
    versionIntroduced: "4.11.0",
  },
  {
    name: "resuscitationEvents",
    exportName: "procedure_occurrence.procedure_concept_id (CPR started 4232320, Reintubation 4013354, Cricothyrotomy 37206251, Needle cricothyrotomy 37205949, Active cooling started 4086433, Charcoal filters fitted 0); condition_occurrence 44791216 (ROSC); observation 0 (ROSB)",
    meaning: "Each resuscitation, airway rescue and malignant hyperthermia action charted, one row per occurrence at its own time.",
    type: "datetime",
    missingnessRule: "No row = not charted",
    sourceTable: "CaseEvent", sourceColumn: "timestamp",
    versionIntroduced: "4.11.0",
  },
  {
    name: "jetVentilationSettings",
    exportName: "measurement.value_as_number (driving pressure in bar 9464 and rate per minute 8541, concept 0; the procedure 4168475 Jet ventilation at each start)",
    meaning: "Jet ventilation: the procedure at each start, and the driving pressure and rate at the start and every change. No standard concept names either setting.",
    type: "float",
    allowedValues: "pressure 0-6 bar; rate 1-600 /min",
    missingnessRule: "No row = no jet ventilation charted",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.11.0",
  },
  {
    name: "tourniquet",
    exportName: "procedure_occurrence.procedure_concept_id (INTRAOP_EVENT:Tourniquet on = 4049036 Application of tourniquet, INTRAOP_EVENT:Tourniquet off = 4084008 Tourniquet cuff deflation)",
    meaning: "Every tourniquet inflation and release, each its own procedure at its own time, so two limbs or a cuff let down and inflated again are all counted. From 10.2.0 the site (a thigh, a forearm and so on) is the modifier source value (SITE:<code>, for example SITE:lThigh) and its side the modifier concept (Left 4300877, Right 4080761); a tourniquet charted without a site has neither.",
    type: "string",
    allowedValues: "SITE:<l|r><limb> | empty",
    missingnessRule: "No row = no tourniquet charted",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.11.0",
  },
  {
    name: "airwayDeviceEntries",
    exportName: "device_exposure.device_source_value (AIRWAY_DEVICE:<code>[:failed|:replaced])",
    meaning: "Each airway device its own row from 10.2.0, with the time it went in and came out; a device that failed or was replaced is marked in the source value, so a reintubation counts two tubes. From 10.18.0 the entry of an oral or nasal tube can also hold its depth (tubeDepthCm, in cm, optional); it is not exported.",
    type: "string",
    missingnessRule: "Cases before 10.2.0 have one row per kind of device, with no state",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayDeviceEntries",
    versionIntroduced: "4.11.0",
  },
  {
    name: "techniqueSides",
    exportName: "procedure_occurrence.modifier_concept_id (SNOMED 7771000 Left, 24028007 Right, 51440002 Right and left) and modifier_source_value (SIDE:LEFT|RIGHT|BOTH)",
    meaning: "The side of a peripheral block or of a unilateral spinal, on that technique's procedure row; techniques without a side keep modifier 0.",
    type: "string",
    allowedValues: "LEFT, RIGHT, BOTH",
    missingnessRule: "Cases before 10.2.0 have no side; the technique row carries modifier 0",
    sourceTable: "IntraoperativeRecord", sourceColumn: "techniqueSides",
    versionIntroduced: "4.11.0",
  },
  {
    name: "vascularLineFailed",
    exportName: "observation.observation_source_value (the line source value with :failed)",
    meaning: "A vascular line that failed during the case, at the time it failed. The insertion row of the line stands.",
    type: "boolean",
    missingnessRule: "No row = the line did not fail, or the case predates 10.2.0",
    sourceTable: "VascularAccess", sourceColumn: "failed / failedAt",
    versionIntroduced: "4.11.0",
  },
  {
    name: "preopPremedicationOrders",
    exportName: "drug_exposure.drug_concept_id (PREMED_ORDER)",
    meaning: "A premedication drug ordered at the preop visit, one drug_exposure "
      + "each, typed 32833 (EHR order): ordered, not given. What was given is the "
      + "intraoperative premedication row (32818, PREMED:), which starts from the "
      + "order. Coded through the drug's ATC code as an intraoperative dose is; "
      + "drug_source_value is PREMED_ORDER:ATC:<code> - <entry>, or PREMED_ORDER:<entry> "
      + "for a drug outside the catalogue (concept 0). Dated the day it is to be "
      + "taken (the day before surgery, or its morning), else the day ordered; "
      + "the phase is a LOSPOR:PREMEDICATION_ORDER_PHASE source observation.",
    type: "integer",
    missingnessRule: "No row = no premedication ordered (the section may be switched off at the site)",
    sourceTable: "PreopPremedicationOrder", sourceColumn: "conceptId",
    versionIntroduced: "4.9.0",
  },
  {
    name: "smoking",
    exportName: "observation.value_as_concept_id (LOSPOR:SMOKING)",
    meaning: "Whether the patient currently smokes, as LOINC 43054909 (Tobacco "
      + "smoking status) answered with SNOMED 4188539 (Yes) or 4188540 (No). "
      + "Answered rather than characterised on purpose: a value concept such as "
      + "'Never smoked' would state what the form did not ask, since this "
      + "boolean covers the never-smoker and the ex-smoker alike and they carry "
      + "different perioperative risk. value_as_string keeps 'true'/'false'.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "smoking",
    versionIntroduced: "3.8.0",
  },
  {
    name: "substanceAbuse",
    exportName: "observation.value_as_concept_id (LOSPOR:SUBSTANCE_ABUSE)",
    meaning: "Whether the patient reports substance misuse, as SNOMED 4234597 "
      + "(Misuses drugs) answered with 4188539 (Yes) or 4188540 (No). Answered "
      + "rather than asserted as a condition, so a denial is recorded as a "
      + "denial: a condition row can only say yes, and would lose both the "
      + "denial and its difference from an unasked question. The concept is "
      + "drug-specific while the question a clinician answers may include "
      + "alcohol, so read it as the nearest available rather than exact.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "substanceAbuse",
    versionIntroduced: "3.8.0",
  },
  {
    name: "latexAllergy",
    exportName: "observation.value_as_concept_id (LOSPOR:LATEX_ALLERGY)",
    meaning: "Latex allergy, as SNOMED 43530807 (Allergic disposition) " +
      "answered with 4188539 (Yes) or 4188540 (No). One row: the source concept " +
      "604826 (Allergy to latex) carries a Maps to and a Maps to value, and the " +
      "OHDSI convention puts both halves in a single row rather than two. The " +
      "allergen is in the source value rather than coded, because the answer " +
      "column carries Yes or No -- a denial is a documented safety check and " +
      "has to stay distinguishable from a question nobody asked.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "latexAllergy",
    versionIntroduced: "3.8.0",
  },
  {
    name: "familyAnesthesiaProblems",
    exportName: "observation.value_as_concept_id (LOSPOR:FAMILY_ANAESTHESIA_PROBLEMS)",
    meaning: "Family history of anaesthetic problems, such as malignant "
      + "hyperthermia or suxamethonium apnoea, as SNOMED 764557 (Family history "
      + "of complication of anesthesia) answered with 4188539 (Yes) or 4188540 "
      + "(No). Deliberately the broad concept: this replaces a family-history-of"
      + "-malignant-hyperthermia concept, which is narrower than the question "
      + "and would have coded a reported apnoea or difficult intubation as an MH "
      + "history. familyAnesthesiaDetails carries what was actually reported.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "familyAnesthesiaProblems",
    versionIntroduced: "3.8.0",
  },
  {
    name: "familyAnesthesiaDetails",
    exportName: "observation.value_as_string (LOSPOR:FAMILY_ANAESTHESIA_DETAILS)",
    meaning: "Free-text detail of the family anaesthetic history. Redacted for PII before export.",
    type: "string",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "familyAnesthesiaDetails",
    versionIntroduced: "3.8.0",
  },
  {
    name: "dentalProsthetics",
    exportName: "observation.value_as_concept_id (LOSPOR:DENTAL_PROSTHETICS)",
    meaning: "Dental prosthetics present — dentures, crowns, caps or bridges — "
      + "as LOINC 3029182 (Dental prosthesis) answered with 4188539 (Yes) or "
      + "4188540 (No). The broad concept on purpose: the denture-specific ones "
      + "would miss the patient with anterior crowns, and crowns are what a "
      + "laryngoscope chips.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "dentalProsthetics",
    versionIntroduced: "3.8.0",
  },
  {
    name: "looseTeeth",
    exportName: "observation.value_as_concept_id (LOSPOR:LOOSE_TEETH)",
    meaning: "Loose teeth, as SNOMED 4002000 (Abnormal tooth mobility) answered "
      + "with 4188539 (Yes) or 4188540 (No). The abnormality rather than the "
      + "neutral 'Tooth mobility' finding, so that a No means no abnormal "
      + "mobility was found rather than saying nothing at all.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "looseTeeth",
    versionIntroduced: "3.8.0",
  },
  {
    name: "heartArrhythmia",
    exportName: "observation.value_as_concept_id (LOSPOR:HEART_ARRHYTHMIA)",
    meaning: "Cardiac arrhythmia present, as SNOMED 44784217 (Cardiac "
      + "arrhythmia) answered with 4188539 (Yes) or 4188540 (No). The umbrella "
      + "concept, which is the level the question asks at: atrial fibrillation, "
      + "flutter, block and ectopics all answer it, and the specific rhythm is "
      + "not recorded here.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "heartArrhythmia",
    versionIntroduced: "3.8.0",
  },
  {
    name: "drugAllergy",
    exportName: "observation.value_as_concept_id (LOSPOR:DRUG_ALLERGY)",
    meaning: "One allergy to a medicine or a group of medicines. observation_concept_id is 439224 (Allergy to drug) with the substance as the answer, "
      + "or the SNOMED allergy to the group itself (penicillins 4240903, cephalosporins 4165000, NSAIDs 4163066, local anaesthetics 4165659, opioids 761878) "
      + "with no answer. Muscle relaxants have no standard concept and answer with LOSPOR's 2000000107. value_as_string keeps what was recorded: "
      + "ATC:<code> - <name>, LOSPOR_ALLERGEN:<code> - <name>, or MEDICATION:<name> for one typed by hand, which answers 0.",
    type: "concept_id",
    missingnessRule: "No row = no allergy to a medicine was named. It is not a denial: see LOSPOR:ALLERGY_PRESENT for a recorded No.",
    sourceTable: "Medication", sourceColumn: "standardConceptId",
    versionIntroduced: "4.17.0",
  },
  {
    name: "otherAllergy",
    exportName: "observation.value_as_concept_id (LOSPOR:ALLERGY)",
    meaning: "One allergy to something that is not a medicine, or that was typed by hand and cannot be placed: 43530807 (Allergic disposition) with the substance "
      + "as the answer, 0 where it is unknown; metals are 607782 (Allergy to metal and/or metal compound) with no answer. Entries naming more than one thing take "
      + "the nearest concept: wheat and gluten as Wheat, banana, avocado or kiwi as Fruit, honey and bee products as Honey, house dust and mites as Dust mite "
      + "protein. value_as_string keeps the exact entry: LOSPOR_ALLERGEN:<code> - <name>. Latex can also be answered in its own question (LOSPOR:LATEX_ALLERGY); "
      + "count patients, not rows.",
    type: "concept_id",
    missingnessRule: "No row = no such allergy was named. It is not a denial: see LOSPOR:ALLERGY_PRESENT for a recorded No.",
    sourceTable: "Medication", sourceColumn: "standardConceptId",
    versionIntroduced: "4.17.0",
  },
  {
    name: "allergyDetails",
    exportName: "observation.value_as_string (LOSPOR:ALLERGY_DETAILS)",
    meaning: "Free-text allergy detail, carrying allergens never resolved to a drug. Each allergy also has a row of its own, LOSPOR:DRUG_ALLERGY or LOSPOR:ALLERGY. Redacted for PII before export.",
    type: "string",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "allergyDetails",
    versionIntroduced: "3.8.0",
  },
  {
    name: "bmi",
    exportName: "measurement.value_as_number (LOSPOR:BMI)",
    meaning: "Body mass index as stored, not recomputed at export time, because the height and weight it came from may since have been corrected.",
    type: "float",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "bmi",
    versionIntroduced: "3.8.0",
  },
  {
    name: "bloodType",
    exportName: "measurement.value_as_concept_id (LOSPOR:BLOOD_GROUP)",
    meaning: "ABO group and rhesus together, as LOINC 3003694 (ABO and Rh group "
      + "[Type] in Blood) with one of the eight SNOMED combinations in "
      + "value_as_concept_id — 4082948 A+, 4080397 A-, 4175555 B+, 4080398 B-, "
      + "4080396 AB+, 4082949 AB-, 4080395 O+, 4082947 O-. One row because a "
      + "blood group is one fact: 'A positive' is what a crossmatch label says "
      + "and what a transfusion query asks for. value_as_concept_id is 0 when "
      + "only one half was recorded, since 'A, rhesus unknown' is not one of the "
      + "eight and guessing the other half would invent a crossmatch. "
      + "value_source_value carries the group as written.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "bloodType",
    versionIntroduced: "3.8.0",
  },
  {
    name: "rhFactor",
    exportName: "measurement.value_as_concept_id (LOSPOR:BLOOD_GROUP)",
    meaning: "The rhesus half of the blood group. Exported in the same row as "
      + "bloodType rather than separately — see that entry for the concepts.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "rhFactor",
    versionIntroduced: "3.8.0",
  },
  {
    name: "guptaRiskPercent",
    exportName: "observation.value_as_number (LOSPOR:GUPTA_MICA_RISK_PERCENT)",
    meaning: "Gupta perioperative risk of myocardial infarction or cardiac arrest within 30 days (Gupta, Circulation 2011), in percent. Adults only. Replaces LOSPOR:GUTA_SCORE (column gutaScore), which no client ever filled in and which is no longer written or exported",
    unit: "%",
    type: "float",
    allowedValues: "0–100",
    missingnessRule: "No row = an input is missing: an adult age, ASA I–V, or either catalogue answer A15_FUNCTIONAL_STATUS / A16_GUPTA_PROCEDURE_TYPE. Both questions are off unless the hospital switches them on. No creatinine result counts as the model's 'unknown', not as normal",
    derivationRule: "Derived at export from its stored inputs: logit = -5.25 + 0.02 x age + functional status + ASA + creatinine above 1.5 mg/dL + procedure type; risk = 1 / (1 + e^-logit). The inputs export separately: the two answers, ASA, age and the creatinine lab row",
    sourceTable: "PreopAssessmentAnswer", sourceColumn: "optionKey",
    versionIntroduced: "4.5.0",
  },
  {
    name: "mouthOpeningCm",
    exportName: "measurement.value_as_number (LOSPOR:MOUTH_OPENING_CM)",
    meaning: "Interincisor distance on maximal mouth opening",
    type: "float",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "mouthOpeningCm",
    versionIntroduced: "3.8.0",
  },
  {
    name: "thyromental",
    exportName: "measurement.value_as_number (LOSPOR:THYROMENTAL_DISTANCE_CM)",
    meaning: "Thyromental distance",
    type: "float",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "thyromental",
    versionIntroduced: "3.8.0",
  },
  {
    name: "neckMobility",
    exportName: "measurement.value_as_concept_id (LOSPOR:NECK_MOBILITY)",
    meaning: "Cervical spine mobility on examination, as SNOMED 4039256 (Active " +
      "neck movements) with the range found in value_as_concept_id: FULL 4124732 " +
      "(normal range), LIMITED 4119643 (decreased range), FIXED 4124734 (no " +
      "movement). An airway that could not be assessed carries 618772 " +
      "(Unobtainable), the same qualifier the airway distances use. SNOMED also " +
      "has an increased-range concept, which this form has no state for.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "neckMobility",
    versionIntroduced: "3.8.0",
  },
  {
    name: "upperLipBiteTest",
    exportName: "observation.value_as_string (LOSPOR:UPPER_LIP_BITE_TEST)",
    meaning: "Upper lip bite test class",
    type: "string",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "upperLipBiteTest",
    versionIntroduced: "3.8.0",
  },
  {
    name: "retrognathia",
    exportName: "observation.value_as_concept_id (LOSPOR:RETROGNATHIA)",
    meaning: "Retrognathia on examination, as SNOMED 4142490 (Mandibular "
      + "retrognathism) answered with 4188539 (Yes) or 4188540 (No).",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "retrognathia",
    versionIntroduced: "3.8.0",
  },
  {
    name: "prominentIncisors",
    exportName: "observation.value_as_concept_id (LOSPOR:PROMINENT_INCISORS)",
    meaning: "Prominent incisors on examination, as SNOMED 4033016 (Protrusion "
      + "of tooth) answered with 4188539 (Yes) or 4188540 (No).",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "prominentIncisors",
    versionIntroduced: "3.8.0",
  },
  {
    name: "facialHair",
    exportName: "observation.value_as_string (LOSPOR:FACIAL_HAIR)",
    meaning: "Facial hair, which affects mask seal. Deliberately uncoded: the "
      + "vocabulary's facial-hair concepts all mean hirsutism, a pathological "
      + "finding, and an ordinary beard is not that. See "
      + "anticipatedDifficultAirway, which is the conclusion a beard feeds and "
      + "which is coded.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "facialHair",
    versionIntroduced: "3.8.0",
  },
  {
    name: "difficultAirwayNotes",
    exportName: "observation.value_as_string (LOSPOR:DIFFICULT_AIRWAY_NOTES)",
    meaning: "Free-text detail of the difficult-airway history. Redacted for PII before export.",
    type: "string",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "difficultAirwayNotes",
    versionIntroduced: "3.8.0",
  },
  {
    name: "anticipatedDifficultAirway",
    exportName: "observation.value_as_concept_id (LOSPOR:ANTICIPATED_DIFFICULT_AIRWAY)",
    meaning: "Whether the assessor expects this airway to be difficult, as "
      + "SNOMED 37159176 (At increased risk for difficult tracheal intubation) "
      + "answered with 4188539 (Yes) or 4188540 (No). A risk statement rather "
      + "than the available 'Expected difficult tracheal intubation', because "
      + "bedside airway tests predict poorly and most patients flagged here are "
      + "intubated uneventfully. Its outcome counterpart, 37397717 (Unexpected "
      + "difficult airway), is not written by anything yet.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "anticipatedDifficultAirway",
    versionIntroduced: "4.3.0",
  },
  {
    name: "malignantHyperthermiaHistory",
    exportName: "observation.value_as_concept_id (LOSPOR:MALIGNANT_HYPERTHERMIA_HISTORY)",
    meaning: "Malignant hyperthermia in this patient, as SNOMED 440285 "
      + "(Malignant hyperthermia) answered with 4188539 (Yes) or 4188540 (No). "
      + "Distinct from familyAnesthesiaProblems, which asks about relatives.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "malignantHyperthermiaHistory",
    versionIntroduced: "4.3.0",
  },
  {
    name: "unexplainedAnaesthesiaComplications",
    exportName: "observation.value_as_concept_id (LOSPOR:UNEXPLAINED_ANAESTHESIA_COMPLICATIONS)",
    meaning: "Something went wrong under a previous anaesthetic and was never "
      + "explained, as SNOMED 37017043 (Complication due to anesthesia during "
      + "surgery) answered with 4188539 (Yes) or 4188540 (No). The operative "
      + "setting is part of the question, so the unqualified umbrella (4142195) "
      + "is not used; nor is any drug-reaction concept, since naming a cause is "
      + "what this record cannot do.",
    type: "concept_id",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "unexplainedAnaesthesiaComplications",
    versionIntroduced: "4.3.0",
  },
  {
    name: "labAbnormalFlag",
    exportName: "observation.value_as_string (LOSPOR:LAB_ABNORMAL_FLAG)",
    meaning: "Whether a laboratory result was flagged abnormal, as \"<measurement_source_value>=<flag>\" so it joins to the MEASUREMENT row. CDM 5.4 has no abnormal-flag column, and value_as_concept_id would need a standard concept this export does not assign.",
    type: "string",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "LabResult", sourceColumn: "abnormalFlag",
    versionIntroduced: "3.8.0",
  },
  {
    name: "vascularAccessDepthCm",
    exportName: "observation.value_as_number (LOSPOR:VASCULAR_ACCESS_DEPTH_CM)",
    meaning: "Insertion depth of a vascular line, as \"<site>=<depth>\"",
    type: "float",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "VascularAccess", sourceColumn: "depthCm",
    versionIntroduced: "3.8.0",
  },
  {
    name: "vascularAccessLumens",
    exportName: "observation.value_as_number (LOSPOR:VASCULAR_ACCESS_LUMENS)",
    meaning: "Number of lumens on a vascular line, as \"<site>=<lumens>\"",
    type: "float",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "VascularAccess", sourceColumn: "lumens",
    versionIntroduced: "3.8.0",
  },
  {
    name: "vascularAccessPreexisting",
    exportName: "observation.value_as_string (LOSPOR:VASCULAR_ACCESS_PREEXISTING)",
    meaning: "Whether the line was already in place, as \"<site>=<true|false>\". A pre-existing line was not placed during this case, so it emits no PROCEDURE_OCCURRENCE row at all -- counting one would credit this team with an insertion somebody else performed. It is stated instead as an observation under the line's own VASCULAR_ACCESS source value, coded 1340204 (History of event) with the line's concept as the value. This flag is kept alongside that because it carries the negative answer too, which a history row cannot.",
    type: "boolean",
    missingnessRule: "No row = the question was not asked, or the value was not recorded",
    sourceTable: "VascularAccess", sourceColumn: "preexisting",
    versionIntroduced: "3.8.0",
  },
  {
    name: "airwayDevice",
    exportName: "device_exposure.device_concept_id (AIRWAY_DEVICE:<device>)",
    // 4.12.0: the device leaves once, as its device_exposure row, whose source value keeps the exact option chosen. The concept-0 observation that repeated it is gone.
    meaning: "Airway device used. One row per device; the legacy single-device column and the current device list are merged and de-duplicated, so a case written across that change exports each device once.",
    type: "string",
    allowedValues: "FACE_MASK | OPA | NPA | LMA | ORAL_ETT | NASAL_ETT | DOUBLE_LUMEN_TUBE | ENDOBRONCHIAL_TUBE | SURGICAL_AIRWAY",
    missingnessRule: "No row = no device recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayDevices",
    versionIntroduced: "3.0.0",
  },
  {
    name: "airwayManagementProcedure",
    exportName: "procedure_occurrence.procedure_concept_id (AIRWAY_MANAGEMENT:<act>)",
    meaning: "The act of placing an airway device, derived from the devices "
      + "recorded. A device is a state of the patient; placing it is something "
      + "done to them, and only the second belongs in a procedure count. "
      + "Devices that are applied rather than instrumented — face mask, oral "
      + "and nasal airways — produce no row. Coded as SNOMED: "
      + "TRACHEAL_INTUBATION_ORAL 4335481 (Orotracheal intubation), "
      + "SUPRAGLOTTIC_AIRWAY_PLACEMENT 4314149 (Laryngeal mask airway "
      + "insertion — not 40431308, the same concept under a deprecated id), "
      + "TRACHEAL_INTUBATION_NASAL 4337616 (Nasotracheal intubation, not "
      + "'Nasal intubation awake' or 'Blind nasal intubation', which each "
      + "assert something the form does not record), "
      + "DOUBLE_LUMEN_TUBE_PLACEMENT 37116698 (Insertion of double lumen "
      + "tracheobronchial tube), ENDOBRONCHIAL_TUBE_PLACEMENT 4335585 "
      + "(Endobronchial intubation, the deliberate placement, not 4134538 "
      + "Unintended endobronchial intubation, the complication of an ordinary "
      + "tube slipping too far). SURGICAL_AIRWAY is 4068680 (Cricothyroidotomy, "
      + "unqualified): checked against a tracheostomy reading, and this device "
      + "list never records one -- a tracheostomy is a separate planned "
      + "procedure done by a different team, and both tracheostomy concepts in "
      + "this vocabulary are deprecated regardless. Not 4134560 (Emergency "
      + "cricothyroidotomy): real-world use of this device is almost always an "
      + "emergency, but the form does not record emergency or elective for it, "
      + "so this states what is known rather than what is likely. From 10.2.0 "
      + "there is one row per airway entry, at the time that entry went in, so a "
      + "tube that failed and the one that replaced it are two placements; a "
      + "device that failed or was replaced carries :failed or :replaced in the "
      + "source value. A Reintubation event whose tube is an airway entry is not "
      + "exported a second time.",
    type: "string",
    allowedValues: "SUPRAGLOTTIC_AIRWAY_PLACEMENT | TRACHEAL_INTUBATION_ORAL | TRACHEAL_INTUBATION_NASAL | DOUBLE_LUMEN_TUBE_PLACEMENT | ENDOBRONCHIAL_TUBE_PLACEMENT | SURGICAL_AIRWAY",
    missingnessRule: "No row = no instrumented airway recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayDevices",
    versionIntroduced: "3.8.0",
  },
  {
    name: "cormackLehane",
    exportName: "measurement.value_as_concept_id (LOSPOR:CORMACK_LEHANE)",
    meaning: "Cormack-Lehane grade of the laryngoscopic view",
    type: "string",
    allowedValues: "I | IIa | IIb | III | IV",
    missingnessRule: "No row = not recorded, which is not the same as an easy view",
    sourceTable: "IntraoperativeRecord", sourceColumn: "cormackLehane",
    versionIntroduced: "3.8.0",
  },
  {
    name: "airwayTools",
    exportName: "device_exposure.device_concept_id (AIRWAY_TOOL:<tool>)",
    // 4.12.0: the tool leaves once, as its device_exposure row. The concept-0 observation that repeated it is gone.
    meaning: "Instruments used to secure the airway. One row per tool. The techniques recorded in the same list leave as procedures (AIRWAY_TECHNIQUE:, 4.16.0).",
    type: "string",
    allowedValues: "VIDEO_LARY | DIRECT_LARY | FOB | BOUGIE | STYLET",
    missingnessRule: "No row = no tool recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayTools",
    versionIntroduced: "3.8.0",
  },
  {
    name: "airwayTechniques",
    exportName: "procedure_occurrence.procedure_concept_id (AIRWAY_TECHNIQUE:<technique>)",
    meaning: "How the trachea was intubated, where the way of doing it was recorded: AWAKE 4119642 (Awake intubation), RETROGRADE 4287921 (Retrograde intubation), SUPRAGLOTTIC 4303945 (Tracheal intubation through a laryngeal mask airway). The placement itself is its own row (AIRWAY_MANAGEMENT:), so an intubation count uses only that one.",
    type: "string",
    allowedValues: "AWAKE | RETROGRADE | SUPRAGLOTTIC",
    missingnessRule: "No row = none recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayTools",
    versionIntroduced: "4.16.0",
  },
  {
    name: "fob",
    exportName: "observation.value_as_string (LOSPOR:FIBREOPTIC_BRONCHOSCOPY)",
    meaning: "Fibreoptic bronchoscopy used. Recorded separately from the airwayTools list, which may also carry FOB.",
    type: "boolean",
    missingnessRule: "No row = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "fob",
    versionIntroduced: "3.8.0",
  },
  {
    name: "lmaSize",
    exportName: "observation.value_as_number (LOSPOR:LMA_SIZE)",
    meaning: "Supraglottic airway size. The picker offers 1, 1.5, 2, 2.5, 3, 4 and 5.",
    type: "float",
    allowedValues: "1–5",
    missingnessRule: "No row = no LMA, or size not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "lmaSize",
    versionIntroduced: "3.8.0",
  },
  {
    name: "oralTubeSize",
    exportName: "measurement.value_as_number (LOSPOR:ORAL_TUBE_SIZE)",
    meaning: "Oral endotracheal tube internal diameter, offered in half sizes, "
      + "as LOINC 21491186 (Endotracheal tube Diameter), a Measurement-domain concept -- the same concept covers every tube whose diameter is recorded, and which tube it was stays in measurement_source_value. A size that will not parse as a number emits no row rather than a zero, since a tube of size zero does not exist.",
    unit: "mm",
    type: "float",
    allowedValues: "2–10",
    missingnessRule: "No row = no oral ETT, or size not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "oralTubeSize",
    versionIntroduced: "3.8.0",
  },
  {
    name: "oralCuffed",
    exportName: "observation.value_as_string (LOSPOR:ORAL_TUBE_CUFFED)",
    meaning: "Whether the oral endotracheal tube was cuffed",
    type: "boolean",
    missingnessRule: "No row = no oral ETT, or not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "oralCuffed",
    versionIntroduced: "3.8.0",
  },
  {
    name: "nasalTubeSize",
    exportName: "measurement.value_as_number (LOSPOR:NASAL_TUBE_SIZE)",
    meaning: "Nasal endotracheal tube internal diameter, offered in half sizes, "
      + "as LOINC 21491186 (Endotracheal tube Diameter), a Measurement-domain concept -- the same concept covers every tube whose diameter is recorded, and which tube it was stays in measurement_source_value. A size that will not parse as a number emits no row rather than a zero, since a tube of size zero does not exist.",
    unit: "mm",
    type: "float",
    allowedValues: "2–10",
    missingnessRule: "No row = no nasal ETT, or size not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "nasalTubeSize",
    versionIntroduced: "3.8.0",
  },
  {
    name: "nasalCuffed",
    exportName: "observation.value_as_string (LOSPOR:NASAL_TUBE_CUFFED)",
    meaning: "Whether the nasal endotracheal tube was cuffed",
    type: "boolean",
    missingnessRule: "No row = no nasal ETT, or not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "nasalCuffed",
    versionIntroduced: "3.8.0",
  },
  {
    name: "dltType",
    exportName: "observation.value_as_string (LOSPOR:DLT_TYPE)",
    meaning: "Double lumen tube type",
    type: "string",
    allowedValues: "Carlens | Robertshaw",
    missingnessRule: "No row = no DLT, or not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "dltType",
    versionIntroduced: "3.8.0",
  },
  {
    name: "dltSide",
    exportName: "observation.value_as_string (LOSPOR:DLT_SIDE)",
    meaning: "Side of the double lumen tube",
    type: "string",
    allowedValues: "Left | Right",
    missingnessRule: "No row = no DLT, or not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "dltSide",
    versionIntroduced: "3.8.0",
  },
  {
    name: "dltSize",
    exportName: "observation.value_as_number (LOSPOR:DLT_SIZE)",
    meaning: "Double lumen tube size. The picker offers 26, 28, 32, 35, 37, 39 and 41.",
    unit: "Fr",
    type: "float",
    allowedValues: "20–50",
    missingnessRule: "No row = no DLT, or size not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "dltSize",
    versionIntroduced: "3.8.0",
  },
  {
    name: "endobronchialSize",
    exportName: "observation.value_as_number (LOSPOR:ENDOBRONCHIAL_TUBE_SIZE)",
    meaning: "Endobronchial tube internal diameter, offered in half sizes.",
    unit: "mm",
    type: "float",
    allowedValues: "2–10",
    missingnessRule: "No row = no endobronchial tube, or size not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "endobronchialSize",
    versionIntroduced: "3.8.0",
  },
  {
    name: "tubeSize",
    exportName: "measurement.value_as_number (LOSPOR:TUBE_SIZE_LEGACY)",
    meaning: "Airway device size from before per-device columns existed, shared by LMA and oral/nasal ETT. Exported under its own name because which device it describes cannot be recovered; it is the only size older rows carry.",
    type: "float",
    missingnessRule: "No row = not a legacy row, or size not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "tubeSize",
    versionIntroduced: "3.8.0",
    allowedValues: "2–12",
  },
  {
    name: "cuffed",
    exportName: "observation.value_as_string (LOSPOR:TUBE_CUFFED_LEGACY)",
    meaning: "Cuff status from before per-device columns existed. See tubeSize.",
    type: "boolean",
    missingnessRule: "No row = not a legacy row, or not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "cuffed",
    versionIntroduced: "3.8.0",
  },
  {
    name: "ventilationModes",
    exportName: "measurement.value_as_concept_id (LOSPOR:VENTILATION_MODE)",
    meaning: "Ventilation modes used during the case. One row per mode, since a case may move between them. Coded where the vocabulary has a concept for the mode (most do; PAV does not) -- the mode name is kept as text in value_source_value either way.",
    type: "string",
    missingnessRule: "No row = no mode recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "ventilationModes",
    versionIntroduced: "3.8.0",
  },
  {
    name: "ippv",
    exportName: "observation.value_as_string (LOSPOR:IPPV)",
    meaning: "Intermittent positive pressure ventilation used",
    type: "boolean",
    missingnessRule: "No row = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "ippv",
    versionIntroduced: "3.8.0",
  },
  {
    name: "jetVentilation",
    exportName: "observation.value_as_string (LOSPOR:JET_VENTILATION)",
    meaning: "Jet ventilation used",
    type: "boolean",
    missingnessRule: "No row = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "jetVentilation",
    versionIntroduced: "3.8.0",
  },
  {
    name: "presentsIntubated",
    exportName: "observation.value_as_concept_id (LOSPOR:PRESENTS_INTUBATED)",
    meaning: "The patient arrived with a tracheal tube already in place, put "
      + "there by somebody else. Exported as SNOMED 1340204 (History of event) "
      + "with value 4013354 (Insertion of endotracheal tube) -- the "
      + "decomposition Athena itself prescribes for the non-standard "
      + "\"Endotracheal tube present\" (4168966). No procedure_occurrence row "
      + "is written, because this team did not perform the intubation.",
    type: "boolean",
    missingnessRule: "No row = the patient did not arrive intubated, or it was not recorded. Only the positive assertion is exported; the airway rows themselves describe the ordinary case",
    derivationRule: "Independent of airwayNotApplicable and of the device and tool lists. A patient can arrive from the ICU already intubated AND have had no airway intervention here, which is both flags at once; and one who arrived with a tube may still have it exchanged, re-sited or removed, which is this team's work and appears as devices",
    sourceTable: "IntraoperativeRecord", sourceColumn: "presentsIntubated",
    versionIntroduced: "4.3.0",
  },
  {
    name: "airwayNotApplicable",
    exportName: "observation.value_as_concept_id (LOSPOR:AIRWAY_NOT_APPLICABLE)",
    meaning: "No airway intervention was performed at all -- a regional or "
      + "sedation case where the patient kept their own airway throughout. "
      + "Exported as SNOMED 4303568 (Airway management) answered 4188540 (No). "
      + "CDM has no way to record a procedure that did not happen, since a "
      + "procedure_occurrence row asserts that it did, so the negative is "
      + "carried as an observation -- the same shape ippv and jetVentilation use.",
    type: "boolean",
    missingnessRule: "No row = airway management was performed, or the question was not recorded. Only the positive assertion is exported",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayNotApplicable",
    versionIntroduced: "4.3.0",
  },
  {
    name: "peepCmH2O",
    exportName: "measurement.value_as_number (LOSPOR:PEEP_CMH2O)",
    meaning: "Positive end-expiratory pressure, as LOINC 3022875 (Positive "
      + "end expiratory pressure setting Ventilator) -- the ventilator setting "
      + "an anaesthetist charts, not 3016226, the measured airway pressure. "
      + "Measurement domain.",
    unit: "cmH2O",
    type: "float",
    missingnessRule: "No row = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "peepCmH2O",
    versionIntroduced: "3.8.0",
    allowedValues: "0–40",
  },
  {
    name: "crystalloidsMl",
    exportName: "observation.value_as_number (LOSPOR:CRYSTALLOIDS_ML)",
    meaning: "Total crystalloid fluid administered intraoperatively, boluses included. A fluid whose total was entered by hand counts with that total and whatever was charted after it. Unlike "
      + "colloidsMl and bloodMl this never gains a companion procedure fact: "
      + "SNOMED names the specific fluid (Hartmann's, dextrose, saline) and "
      + "this is a pooled total that does not say which, so every specific "
      + "concept could be false, and the generic alternative (4030886, "
      + "Intravenous infusion) is equally true of a drug or a transfusion and "
      + "would distinguish nothing.",
    unit: "mL",
    type: "integer",
    allowedValues: "0–50000",
    missingnessRule: "NULL = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "crystalloidsMl",
    versionIntroduced: "3.0.0",
  },
  {
    name: "colloidsMl",
    exportName: "observation.value_as_number (LOSPOR:COLLOIDS_ML)",
    meaning: "Total colloid fluid administered intraoperatively, counted as crystalloidsMl is. The volume "
      + "stays uncoded -- PROCEDURE_OCCURRENCE has no volume column, in this "
      + "export or in the CDM spec, whose nearest field is an integer count "
      + "rather than a continuous measurement -- but a positive total also "
      + "emits a separate procedure_occurrence row, 44790654 (Intravenous "
      + "fluid colloid administration), stating the fact that colloid was "
      + "given. A recorded 0 emits neither the fact nor a false one: 0 means "
      + "none was given, not that it is unknown.",
    unit: "mL",
    type: "integer",
    allowedValues: "0–20000",
    missingnessRule: "NULL = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "colloidsMl",
    versionIntroduced: "3.0.0",
  },
  {
    name: "bloodMl",
    exportName: "observation.value_as_number (LOSPOR:BLOOD_PRODUCTS_ML)",
    meaning: "Total blood products administered intraoperatively, counted as crystalloidsMl is. Same "
      + "pattern as colloidsMl: the volume stays uncoded, and a positive total "
      + "also emits procedure_occurrence 4024656 (Transfusion of blood "
      + "product) as a separate fact -- but only for a record with no blood "
      + "units charted one by one, since each of those carries its own "
      + "transfusion row. A recorded 0 emits neither row.",
    unit: "mL",
    type: "integer",
    allowedValues: "0–20000",
    missingnessRule: "NULL = not recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "bloodMl",
    versionIntroduced: "3.0.0",
  },
  {
    name: "infusionsMl",
    exportName: "observation.value_as_number (LOSPOR:DRUG_INFUSIONS_ML)",
    meaning: "Millilitres of fluids that are neither crystalloid, colloid nor blood (mannitol, lipid emulsion), and millilitres given through drug infusions, from the pump rate "
      + "recorded with every start and rate change (the syringe strength "
      + "turns the dose rate into mL/hr). Counted in the fluid balance. An "
      + "infusion whose syringe step was skipped has no known volume and adds "
      + "nothing, so this is a lower bound when any infusion ran without one.",
    unit: "mL",
    type: "integer",
    allowedValues: "0–20000",
    missingnessRule: "NULL = no infusion with a known volume",
    sourceTable: "IntraoperativeRecord", sourceColumn: "infusionsMl",
    versionIntroduced: "4.7.0",
  },
  {
    name: "urineMl",
    exportName: "measurement.value_as_number (LOSPOR:URINE_OUTPUT_ML)",
    meaning: "Urine output during the procedure, as LOINC 3014315 (Urine "
      + "output), unqualified -- not the 1-hour or 8-hour variants, which "
      + "assert a collection window this does not record. Measurement domain. "
      + "A recorded zero is exported as zero and a figure that was never "
      + "recorded emits no row at all.",
    unit: "mL",
    type: "integer",
    allowedValues: "0–20000",
    missingnessRule: "NULL = not measured",
    sourceTable: "IntraoperativeRecord", sourceColumn: "urineMl",
    versionIntroduced: "3.0.0",
  },
  {
    name: "bloodLossMl",
    exportName: "observation.value_as_number (LOSPOR:BLOOD_LOSS_ML)",
    meaning: "Estimated blood loss during the procedure. Coded 4254486 (Estimated blood loss, SNOMED) with unit 8587 (mL), timed at the end of the case (4.12.0)",
    unit: "mL",
    type: "integer",
    allowedValues: "0–20000",
    missingnessRule: "NULL = not recorded (distinct from a recorded 0)",
    sourceTable: "IntraoperativeRecord", sourceColumn: "bloodLossMl",
    versionIntroduced: "4.2.0",
  },
  // ── Intraop events (vitals) ───────────────────────────────────────────────────
  {
    name: "event.systolic",
    exportName: "measurement.value_as_number (LOINC:8480-6)",
    meaning: "Intraoperative systolic blood pressure reading",
    unit: "mmHg",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "systolic",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.diastolic",
    exportName: "measurement.value_as_number (LOINC:8462-4)",
    meaning: "Intraoperative diastolic blood pressure reading",
    unit: "mmHg",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "diastolic",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.ibpSystolic",
    exportName: "measurement.value_as_number (LOINC:76215-3)",
    meaning: "Intraoperative systolic pressure from the arterial line (invasive)",
    unit: "mmHg",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "ibpSystolic",
    versionIntroduced: "4.11.0",
  },
  {
    name: "event.ibpDiastolic",
    exportName: "measurement.value_as_number (LOINC:76213-8)",
    meaning: "Intraoperative diastolic pressure from the arterial line (invasive)",
    unit: "mmHg",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "ibpDiastolic",
    versionIntroduced: "4.11.0",
  },
  {
    name: "event.ibpMap",
    exportName: "measurement.value_as_number (LOINC:76214-6)",
    meaning: "Intraoperative mean arterial pressure from the arterial line (invasive)",
    unit: "mmHg",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "ibpMap",
    versionIntroduced: "4.11.0",
  },
  {
    name: "event.nibpMap",
    exportName: "measurement.value_as_number (LOINC:76536-2)",
    meaning: "Intraoperative mean arterial pressure from the cuff (noninvasive)",
    unit: "mmHg",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "nibpMap",
    versionIntroduced: "4.11.0",
  },
  {
    name: "event.heartRate",
    exportName: "measurement.value_as_number (LOINC:8867-4)",
    meaning: "Intraoperative heart rate",
    unit: "bpm",
    type: "integer",
    missingnessRule: "NULL = not recorded in this event",
    sourceTable: "CaseEvent", sourceColumn: "heartRate",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.spO2",
    exportName: "measurement.value_as_number (LOINC:59408-5)",
    meaning: "Intraoperative peripheral oxygen saturation",
    unit: "%",
    type: "integer",
    missingnessRule: "NULL = not recorded",
    sourceTable: "CaseEvent", sourceColumn: "spO2",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.etco2",
    exportName: "measurement.value_as_number (LOINC:19889-5)",
    meaning: "End-tidal CO2",
    unit: "mmHg",
    type: "float",
    missingnessRule: "NULL = not recorded",
    sourceTable: "CaseEvent", sourceColumn: "etco2",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.temp",
    exportName: "measurement.value_as_number (LOINC:8310-5)",
    meaning: "Intraoperative temperature",
    unit: "°C",
    type: "float",
    missingnessRule: "NULL = not recorded",
    sourceTable: "CaseEvent", sourceColumn: "temp",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.fgfLitersPerMin",
    exportName: "observation.value_as_number (LOSPOR:FGF_L_PER_MIN)",
    meaning: "Fresh gas flow rate, as SNOMED 4108006 (Fresh gas flow). In "
      + "observation rather than measurement because that is the concept's own "
      + "OMOP domain, even though it reads as a number beside the inspired "
      + "oxygen measurement recorded from the same gas event.",
    unit: "L/min",
    type: "float",
    allowedValues: "0–100",
    missingnessRule: "NULL = not recorded",
    sourceTable: "CaseEvent", sourceColumn: "fgfLitersPerMin",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.fio2Percent",
    exportName: "measurement.value_as_number (LOINC:3150-0)",
    meaning: "Fraction of inspired oxygen",
    unit: "%",
    type: "float",
    allowedValues: "21–100",
    missingnessRule: "NULL = not recorded",
    sourceTable: "CaseEvent", sourceColumn: "fio2Percent",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.carrierGas",
    exportName: "observation.value_as_string (LOSPOR:CARRIER_GAS)",
    meaning: "Carrier gas used with oxygen",
    type: "enum",
    allowedValues: "'air'|'n2o'",
    missingnessRule: "NULL = not recorded",
    sourceTable: "CaseEvent", sourceColumn: "carrierGas",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.agentPercent",
    exportName: "measurement.value_as_number (LOSPOR:VOLATILE_AGENT_PERCENT)",
    meaning: "Volatile anaesthetic agent concentration, as SNOMED 4354275 "
      + "(Inspired anesthetic agent concentration) -- the dial setting, which "
      + "is what this records, rather than 4107998 (End tidal), a different "
      + "measured quantity, or the unqualified 4353943. Measurement domain.",
    unit: "%",
    type: "float",
    missingnessRule: "NULL = no volatile agent used or not recorded",
    sourceTable: "CaseEvent", sourceColumn: "agentPercent",
    versionIntroduced: "3.0.0",
  },
  // ── Intraop drug events ───────────────────────────────────────────────────────
  {
    name: "event.inn",
    exportName: "drug_exposure.drug_source_value",
    meaning: "International nonproprietary name of drug administered",
    type: "string",
    missingnessRule: "NULL = drug unidentified or not recorded",
    sourceTable: "CaseEvent", sourceColumn: "inn",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.atcCode",
    exportName: "drug_exposure.drug_concept_id (via ATC→OMOP map)",
    meaning: "ATC code of the administered drug, resolved at write time from "
      + "either the event itself or, for the fluid and volatile-agent surfaces "
      + "that carry no code of their own, a name lookup against the "
      + "intraoperative catalogue -- the same lookup a vocabulary re-seed can "
      + "re-run to bring an older row forward. drug_type_concept_id is "
      + "32818 (EHR administration record), and drug_source_value is prefixed "
      + "INTRAOP:. Both exist to distinguish this row from the same drug given "
      + "as a premedication (also 32818, prefixed PREMED: instead) or reported "
      + "as a home medication (32865, Patient self-report, no phase prefix): "
      + "OMOP's Type Concept vocabulary encodes where the data came from, not "
      + "which phase of anaesthetic care it happened in, so nothing about "
      + "drug_type_concept_id alone would tell a premedication apart from an "
      + "intraop dose of the same drug -- before this, they were the same "
      + "concept id, the same type, and the same source-value string.",
    unit: "ATC",
    type: "string",
    missingnessRule: "NULL = ATC code not available",
    sourceTable: "CaseEvent", sourceColumn: "atcCode",
    versionIntroduced: "3.0.0",
  },
  {
    name: "event.drugRoute",
    exportName: "drug_exposure.route_source_value (and drug_exposure.route_concept_id from 4.11.0)",
    meaning: "Administration route, as recorded. From 4.11.0 the standard route concept is exported beside it (route_concept_id, SNOMED Route domain): IV 4171047, IM 4302612, SC 4142048, oral 4132161, enteral 4167540, sublingual 4292110, buccal 4181897, nasal 4262914, rectal 4290759, inhalation 40486069 (Respiratory tract, the vocabulary's only standard inhalation route), topical 4263689, transdermal 4262099, infiltration 37397638, perineural 4157761, epidural 4225555, intrathecal 4217202, intraosseous 4213522, endotracheal 4229543 (Intratracheal). A volatile agent is given by inhalation. A route that is none of these is concept 0 with the written route kept in the source value. Earlier exports carried the source value only.",
    type: "string",
    missingnessRule: "NULL = not recorded (concept 0). A drug charted without a route is exported as intravenous, as before",
    sourceTable: "CaseEvent", sourceColumn: "drugRoute",
    versionIntroduced: "3.0.0",
  },
  {
    name: "drugAdministrationTime",
    exportName: "drug_exposure.drug_exposure_start_datetime / drug_exposure_end_datetime",
    meaning: "The moment a dose was given, in the theatre's clock with its offset, and for an infusion, fluid or volatile agent the moment it stopped. Before 4.11.0 a drug carried its day only, so a dose could not be placed in the case (before induction, at incision, during an arrest). A premedication, a ward order and a home medicine are known by their day only and leave both blank. A dose tapped during a cardiac arrest and charted afterwards has a reconstructed time (the chart marks it with ≈). Since 10.9.0 it is exported over the arrest it was given in: the start is the start of the arrest (the Cardiac arrest, or CPR started with no arrest charted), the end the ROSC or Death that ended it, so the dose lies at some moment in that window; an observation LOSPOR:DRUG_TIME_APPROXIMATE (concept 2000000077) at the window's start, with the drug as its value, marks it. Without a known arrest only its day is exported. A dose whose time a clinician set by hand is exact and exported at its time.",
    type: "datetime",
    missingnessRule: "start blank = a drug known by its day only; end blank = a single dose, or an administration with no recorded stop (which reads as still running); start and end set together with a LOSPOR:DRUG_TIME_APPROXIMATE observation = an arrest dose known only to lie in that window, not an infusion",
    sourceTable: "CaseEvent", sourceColumn: "timestamp",
    versionIntroduced: "4.11.0",
  },
  {
    name: "event.concentrationValue",
    exportName: "observation.value_as_number (LOSPOR:DRUG_CONCENTRATION)",
    meaning: "Numeric concentration selected when the drug was administered. The same row's value_as_string carries the canonical rendering with its unit, such as \"0.5%\"",
    type: "float",
    missingnessRule: "NULL = legacy event, no concentration required, or not recorded",
    sourceTable: "CaseEvent", sourceColumn: "concentrationValue",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.tciModel",
    exportName: "observation.value_as_string (LOSPOR:TCI_MODEL)",
    meaning: "A target-controlled infusion's pharmacokinetic model: MARSH, SCHNIDER, ELEVELD_PROPOFOL, PAEDFUSOR, KATARIA, MINTO, ELEVELD_REMIFENTANIL, GEPTS or MAITRE. With it, the infusion's rate is a target concentration and the drug_exposure dose_value is the amount given (dose_unit_source_value mg or mcg).",
    type: "string",
    missingnessRule: "NULL = not a TCI infusion",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.tciSite",
    exportName: "observation.value_as_string (LOSPOR:TCI_SITE)",
    meaning: "Whether the TCI targeted the plasma (PLASMA) or the effect site (EFFECT).",
    type: "string",
    missingnessRule: "NULL = not a TCI infusion",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.tciOpioids",
    exportName: "observation.value_as_string (LOSPOR:TCI_WITH_OPIOIDS)",
    meaning: "Eleveld propofol only: whether the model was run as given with an opioid (lower clearance and V3 with age).",
    type: "boolean",
    missingnessRule: "NULL = not Eleveld propofol",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.tciTarget",
    exportName: "observation.value_as_number (LOSPOR:TCI_TARGET)",
    meaning: "Each target set on a TCI infusion, at the instant it was set: µg/mL for propofol, ng/mL for the opioids. Read from the start and rate-change events' rate.",
    type: "float",
    missingnessRule: "NULL = not a TCI infusion",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.tciTotalCalculated",
    exportName: "observation.value_as_number (LOSPOR:TCI_TOTAL_CALCULATED)",
    meaning: "The amount the TCI model calculates was given (the same calculation on every device): the published model run over the targets, effect-site by Shafer & Gregg and plasma by Jacobs, limited to 1200 mL/h of the syringe.",
    type: "float",
    missingnessRule: "NULL = still running at export, or the patient's age, weight, height or sex is missing",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.pumpTotal",
    exportName: "observation.value_as_number (LOSPOR:TCI_TOTAL_PUMP)",
    meaning: "The total the pump showed, entered on the stop, in the drug's amount unit (a volume is converted by the syringe strength). When present it is the drug_exposure dose_value.",
    type: "float",
    missingnessRule: "NULL = not entered",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.pumpTotal (mL, no strength)",
    exportName: "observation.value_as_number (LOSPOR:TCI_TOTAL_PUMP_ML)",
    meaning: "The pump's total entered in mL on a TCI infusion with no syringe strength recorded, so it cannot become an amount; the calculated total is the dose_value.",
    type: "float",
    missingnessRule: "NULL = not entered, or entered with a strength (then LOSPOR:TCI_TOTAL_PUMP)",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.8.0",
  },
  {
    name: "event.volumeRateMlPerHour",
    exportName: "observation.value_as_number (LOSPOR:INFUSION_PUMP_RATE_ML_PER_HOUR)",
    meaning: "An infusion's pump rate at its start, recorded beside the dose rate "
      + "(drug_exposure.dose_value, in dose_unit_source_value). Worked out from the "
      + "syringe strength and, for a per-kilogram rate, the recorded weight; "
      + "the strength itself is exported as LOSPOR:INFUSION_STRENGTH (\"4 mg/50 mL\").",
    unit: "mL/h",
    type: "float",
    missingnessRule: "NULL = syringe step skipped, or legacy event",
    sourceTable: "CaseEvent", sourceColumn: "metadataJson",
    versionIntroduced: "4.7.0",
  },
  {
    name: "event.infusionRateChange",
    exportName: "observation.value_as_number (LOSPOR:INFUSION_RATE)",
    meaning: "The dose rate an infusion was changed to, at the moment of the change: value_as_string is the drug, unit_source_value the rate's unit. The rate it started at is the drug_exposure row's dose_value. A target-controlled infusion has no such row: its targets are LOSPOR:TCI_TARGET.",
    type: "float",
    missingnessRule: "No row = the rate was never changed",
    sourceTable: "CaseEvent", sourceColumn: "rate",
    versionIntroduced: "4.16.0",
  },
  {
    name: "event.fluidRate",
    exportName: "observation.value_as_number (LOSPOR:FLUID_RATE_ML_PER_HOUR)",
    meaning: "The rate a fluid ran at, from its start and from each change, at that moment: value_as_string is the fluid. The volume given is the drug_exposure row's dose_value.",
    unit: "mL/h",
    type: "float",
    missingnessRule: "No row = the fluid was charted by volume, not by rate",
    sourceTable: "CaseEvent", sourceColumn: "rate",
    versionIntroduced: "4.16.0",
  },
  {
    name: "event.concentrationUnit",
    exportName: "observation.value_as_string (LOSPOR:DRUG_CONCENTRATION)",
    meaning: "Unit for the selected numeric concentration, including percent where applicable",
    type: "string",
    allowedValues: "PERCENT | MCG_PER_ML | MG_PER_ML | IU_PER_ML | MMOL_PER_ML | MEQ_PER_ML",
    missingnessRule: "NULL = legacy event, no concentration required, or not recorded",
    sourceTable: "CaseEvent", sourceColumn: "concentrationUnit",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.formulation",
    exportName: "observation.value_as_string (LOSPOR:DRUG_FORMULATION)",
    meaning: "Canonical local-anaesthetic density formulation",
    type: "string",
    allowedValues: "HYPOBARIC | ISOBARIC | HYPERBARIC",
    missingnessRule: "NULL = formulation not applicable or legacy event",
    sourceTable: "CaseEvent", sourceColumn: "formulation",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.calculationBasis",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Body-size basis used to calculate the selected dose",
    type: "string",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "calculationBasis",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.calculationWeightKg",
    exportName: "measurement.value_as_number (LOSPOR:DOSE_CALCULATION_WEIGHT_KG)",
    meaning: "Frozen weight value used by the dose calculation",
    unit: "kg",
    type: "float",
    missingnessRule: "NULL = non-weight-based, manual, unavailable, or legacy event",
    sourceTable: "CaseEvent", sourceColumn: "calculationWeightKg",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.calculationMethod",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Versioned method used to derive dose inputs, such as McLaren or Devine",
    type: "string",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "calculationMethod",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.clinicalRuleKey",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Stable route-profile rule identifier used for the dose selection",
    type: "string",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "clinicalRuleKey",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.clinicalRuleVersion",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Immutable version of the selected route-profile rule",
    type: "string",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "clinicalRuleVersion",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.clinicalRuleSourceIds",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Ordered immutable ruleset/source identifiers contributing to the selected rule",
    type: "json",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "clinicalRuleSourceIds",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.clinicalPresetId",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Immutable effective ruleset snapshot identifier used when selecting the dose",
    type: "string",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "clinicalPresetId",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.clinicalPresetVersion",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Version number of the effective ruleset snapshot",
    type: "integer",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "clinicalPresetVersion",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.clinicalPresetScope",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Scope from which the effective ruleset snapshot was selected",
    type: "enum",
    allowedValues: "PLATFORM | INSTITUTION | USER",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "CaseEvent", sourceColumn: "clinicalPresetScope",
    versionIntroduced: "3.1.0",
  },
  {
    name: "event.rate",
    exportName: "drug_exposure.dose_unit_source_value (rate)",
    meaning: "Infusion rate",
    unit: "varies (e.g. mcg/kg/min)",
    type: "float",
    missingnessRule: "NULL = not an infusion or rate not recorded",
    sourceTable: "CaseEvent", sourceColumn: "rate",
    versionIntroduced: "3.0.0",
  },
  // ── Postop ────────────────────────────────────────────────────────────────────
  {
    name: "aldreteTotal",
    exportName: "measurement.value_as_number (LOSPOR:ALDRETE_TOTAL)",
    meaning: "Total modified Aldrete recovery score, as SNOMED 40488911 "
      + "(Modified Aldrete score). The five subscores it sums have no concept "
      + "of their own in this vocabulary -- only the total is a scored entity "
      + "in SNOMED, the same shape as RCRI's criteria -- so they stay "
      + "LOSPOR-only observations at concept 0.",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "NULL = not all subscores recorded",
    derivationRule: "Sum of 5 Aldrete subscores (activity, respiration, circulation, consciousness, SpO2)",
    sourceTable: "PostoperativeRecord", sourceColumn: "aldreteTotal",
    versionIntroduced: "3.0.0",
  },
  {
    name: "stewardTotal",
    exportName: "observation.value_as_number (LOSPOR:STEWARD_TOTAL)",
    meaning: "Steward recovery score, recorded for children in place of Aldrete. "
      + "Neither the total nor its three components has a concept in these "
      + "vocabularies (the nearest, Post Anesthetic Recovery score, is the "
      + "Aldrete/PAR scale), so all four are LOSPOR-only observations at concept 0.",
    type: "integer",
    allowedValues: "0–6",
    missingnessRule: "NULL = not all three components recorded, or an adult case (scored on Aldrete)",
    derivationRule: "Sum of 3 Steward components (consciousness, airway, movement)",
    sourceTable: "PostoperativeRecord", sourceColumn: "stewardTotal",
    versionIntroduced: "4.9.0",
  },
  {
    name: "stewardConsciousness",
    exportName: "observation.value_as_number (LOSPOR:STEWARD_CONSCIOUSNESS)",
    meaning: "Steward consciousness: 0 not responding, 1 responding to stimuli, 2 awake",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not recorded, or an adult case",
    sourceTable: "PostoperativeRecord", sourceColumn: "stewardConsciousness",
    versionIntroduced: "4.9.0",
  },
  {
    name: "stewardAirway",
    exportName: "observation.value_as_number (LOSPOR:STEWARD_AIRWAY)",
    meaning: "Steward airway: 0 airway requires maintenance, 1 maintains a good airway, 2 coughs on command or cries",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not recorded, or an adult case",
    sourceTable: "PostoperativeRecord", sourceColumn: "stewardAirway",
    versionIntroduced: "4.9.0",
  },
  {
    name: "stewardMovement",
    exportName: "observation.value_as_number (LOSPOR:STEWARD_MOVEMENT)",
    meaning: "Steward movement: 0 not moving, 1 non-purposeful movements, 2 moving limbs purposefully",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not recorded, or an adult case",
    sourceTable: "PostoperativeRecord", sourceColumn: "stewardMovement",
    versionIntroduced: "4.9.0",
  },
  {
    name: "flaccTotal",
    exportName: "measurement.value_as_number (LOINC 38215-0)",
    meaning: "FLACC pain score, behavioural, 0-10",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "NULL = not all five items scored, or not offered (offered to children from 28 days to under 8 years)",
    derivationRule: "Sum of 5 FLACC items (face, legs, activity, cry, consolability)",
    sourceTable: "PostoperativeRecord", sourceColumn: "flaccTotal",
    versionIntroduced: "4.9.0",
  },
  {
    name: "flaccFace",
    exportName: "observation.value_as_number (LOINC 38216-8)",
    meaning: "FLACC face item",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "flaccFace",
    versionIntroduced: "4.9.0",
  },
  {
    name: "flaccLegs",
    exportName: "observation.value_as_number (LOINC 38217-6)",
    meaning: "FLACC legs item",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "flaccLegs",
    versionIntroduced: "4.9.0",
  },
  {
    name: "flaccActivity",
    exportName: "observation.value_as_number (LOINC 38218-4)",
    meaning: "FLACC activity item",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "flaccActivity",
    versionIntroduced: "4.9.0",
  },
  {
    name: "flaccCry",
    exportName: "observation.value_as_number (LOINC 38219-2)",
    meaning: "FLACC cry item",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "flaccCry",
    versionIntroduced: "4.9.0",
  },
  {
    name: "flaccConsolability",
    exportName: "observation.value_as_number (LOINC 38220-0)",
    meaning: "FLACC consolability item",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "flaccConsolability",
    versionIntroduced: "4.9.0",
  },
  {
    name: "fpsrScore",
    exportName: "observation.value_as_number (LOSPOR:FPS_R)",
    meaning: "Faces Pain Scale - Revised: one of six faces, scored 0, 2, 4, 6, 8 or 10",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "fpsrScore",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsTotal",
    exportName: "measurement.value_as_number (LOINC 98012-8)",
    meaning: "Neonatal Infant Pain Scale total",
    type: "integer",
    allowedValues: "0–7",
    missingnessRule: "NULL = not all six items scored, or not a newborn",
    derivationRule: "Sum of 6 NIPS items",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsTotal",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsFacialExpression",
    exportName: "observation.value_as_number (LOSPOR:NIPS_FACIAL_EXPRESSION)",
    meaning: "NIPS facial expression item",
    type: "integer",
    allowedValues: "0–1",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsFacialExpression",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsCry",
    exportName: "observation.value_as_number (LOSPOR:NIPS_CRY)",
    meaning: "NIPS cry item",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsCry",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsBreathing",
    exportName: "observation.value_as_number (LOSPOR:NIPS_BREATHING)",
    meaning: "NIPS breathing pattern item",
    type: "integer",
    allowedValues: "0–1",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsBreathing",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsArms",
    exportName: "observation.value_as_number (LOSPOR:NIPS_ARMS)",
    meaning: "NIPS arms item",
    type: "integer",
    allowedValues: "0–1",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsArms",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsLegs",
    exportName: "observation.value_as_number (LOSPOR:NIPS_LEGS)",
    meaning: "NIPS legs item",
    type: "integer",
    allowedValues: "0–1",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsLegs",
    versionIntroduced: "4.9.0",
  },
  {
    name: "nipsArousal",
    exportName: "observation.value_as_number (LOSPOR:NIPS_AROUSAL)",
    meaning: "NIPS state of arousal item",
    type: "integer",
    allowedValues: "0–1",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "nipsArousal",
    versionIntroduced: "4.9.0",
  },
  {
    name: "paedEyeContact",
    exportName: "observation.value_as_number (LOSPOR:PAED_EYE_CONTACT)",
    meaning: "PAED item: makes eye contact with the caregiver (reverse scored: not at all = 4)",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "paedEyeContact",
    versionIntroduced: "4.9.0",
  },
  {
    name: "paedPurposeful",
    exportName: "observation.value_as_number (LOSPOR:PAED_PURPOSEFUL)",
    meaning: "PAED item: actions are purposeful (reverse scored)",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "paedPurposeful",
    versionIntroduced: "4.9.0",
  },
  {
    name: "paedAware",
    exportName: "observation.value_as_number (LOSPOR:PAED_AWARE)",
    meaning: "PAED item: aware of the surroundings (reverse scored)",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "paedAware",
    versionIntroduced: "4.9.0",
  },
  {
    name: "paedRestless",
    exportName: "observation.value_as_number (LOSPOR:PAED_RESTLESS)",
    meaning: "PAED item: restless",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "paedRestless",
    versionIntroduced: "4.9.0",
  },
  {
    name: "paedInconsolable",
    exportName: "observation.value_as_number (LOSPOR:PAED_INCONSOLABLE)",
    meaning: "PAED item: inconsolable",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "NULL = not scored; offered to children under 8 (FLACC/FPS-R), newborns under 28 days (NIPS) or every child (PAED)",
    sourceTable: "PostoperativeRecord", sourceColumn: "paedInconsolable",
    versionIntroduced: "4.9.0",
  },
  {
    name: "aldreteActivity",
    exportName: "observation.value_as_number (LOSPOR:ALDRETE_ACTIVITY)",
    meaning: "Modified Aldrete activity subscore at PACU discharge",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = this subscore was not recorded",
    sourceTable: "PostoperativeRecord", sourceColumn: "aldreteActivity",
    versionIntroduced: "4.0.0",
  },
  {
    name: "aldreteRespiration",
    exportName: "observation.value_as_number (LOSPOR:ALDRETE_RESPIRATION)",
    meaning: "Modified Aldrete respiration subscore at PACU discharge",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = this subscore was not recorded",
    sourceTable: "PostoperativeRecord", sourceColumn: "aldreteRespiration",
    versionIntroduced: "4.0.0",
  },
  {
    name: "aldreteCirculation",
    exportName: "observation.value_as_number (LOSPOR:ALDRETE_CIRCULATION)",
    meaning: "Modified Aldrete circulation subscore at PACU discharge",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = this subscore was not recorded",
    sourceTable: "PostoperativeRecord", sourceColumn: "aldreteCirculation",
    versionIntroduced: "4.0.0",
  },
  {
    name: "aldreteConsciousness",
    exportName: "observation.value_as_number (LOSPOR:ALDRETE_CONSCIOUSNESS)",
    meaning: "Modified Aldrete consciousness subscore at PACU discharge",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = this subscore was not recorded",
    sourceTable: "PostoperativeRecord", sourceColumn: "aldreteConsciousness",
    versionIntroduced: "4.0.0",
  },
  {
    name: "aldreteSpO2",
    exportName: "observation.value_as_number (LOSPOR:ALDRETE_SPO2)",
    meaning: "Modified Aldrete spo2 subscore at PACU discharge",
    type: "integer",
    allowedValues: "0–2",
    missingnessRule: "NULL = this subscore was not recorded",
    sourceTable: "PostoperativeRecord", sourceColumn: "aldreteSpO2",
    versionIntroduced: "4.0.0",
  },
  {
    name: "recoveryTemperature",
    exportName: "measurement.value_as_number (POSTOP_LOINC:8310-5)",
    meaning: "Temperature at PACU exit",
    unit: "Cel",
    type: "float",
    allowedValues: "25–45",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained. Blank with an empty value_as_concept_id = nobody recorded it. The recovery-room flags work exactly as the preoperative ones do, and the same warning applies: pooling the two drops the patients who were hardest to measure",
    sourceTable: "PostoperativeRecord", sourceColumn: "temperatureCelsius",
    versionIntroduced: "4.0.0",
  },
  {
    name: "postop.complication",
    exportName: "observation.value_as_string (LOSPOR:POSTOP_COMPLICATION)",
    meaning: "A complication recorded against the postoperative period, with its note where one was written. Emitted here only when the complication has no reviewed OMOP concept yet; a curated one reaches condition_occurrence instead (condition_source_value carries LOSPOR_COMPLICATION:<item>).",
    type: "string",
    missingnessRule: "No row = no complication recorded for this case; absence is not evidence none occurred",
    sourceTable: "CaseComplication", sourceColumn: "label",
    versionIntroduced: "4.0.0",
  },
  {
    name: "postop.complication.note",
    exportName: "observation.value_as_string (LOSPOR:POSTOP_COMPLICATION_NOTE)",
    meaning: "The free-text note on a complication that DOES have a reviewed OMOP concept. condition_occurrence has no column for it, so it stays a companion observation alongside the coded condition row, redacted the same way every other free-text field in this export is.",
    type: "string",
    missingnessRule: "No row = either no complication was recorded, or the recorded complication carried no note",
    sourceTable: "CaseComplication", sourceColumn: "note",
    versionIntroduced: "4.3.0",
  },
  {
    name: "event.fiAirPercent",
    exportName: "measurement.value_as_number (LOSPOR:FIAIR_PERCENT)",
    meaning: "Inspired air fraction of the fresh gas mixture",
    unit: "%",
    type: "float",
    allowedValues: "0–100",
    missingnessRule: "NULL = not recorded for this gas setting",
    sourceTable: "CaseEvent", sourceColumn: "fiAirPercent",
    versionIntroduced: "4.0.0",
  },
  {
    name: "event.fiN2OPercent",
    exportName: "observation.value_as_number (LOSPOR:FIN2O_PERCENT)",
    meaning: "Inspired nitrous oxide fraction of the fresh gas mixture, as "
      + "SNOMED 4354273 (Inspired nitrous oxide concentration). Observation "
      + "domain, unlike the inspired oxygen recorded from the same event, "
      + "which is a Measurement-domain LOINC concept -- the split follows the "
      + "vocabulary, not this export.",
    unit: "%",
    type: "float",
    allowedValues: "0–100",
    missingnessRule: "NULL = not recorded for this gas setting",
    sourceTable: "CaseEvent", sourceColumn: "fiN2OPercent",
    versionIntroduced: "4.0.0",
  },
  {
    name: "preop.notes",
    exportName: "(not exported)",
    exported: false,
    meaning: "The anaesthetist's own free-text note on the preoperative assessment. Collected, stored, shown in the app and on the printed record -- and deliberately absent from the research export. It is not in the export query's select list, so it never reaches the mapper and cannot leave by that route. Free prose is where identifiers arrive whatever the field is labelled: a name, a ward, a relative, a phone number, written in passing by somebody documenting care rather than preparing a dataset. Redaction exists for the free text that does leave -- the allergy, family-history and difficult-airway notes -- and it is heuristic. Not exporting is the stronger guarantee, and these four fields carry nothing a research question needs that the coded fields do not already carry better.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not a clinician wrote anything. The completeness signal is tracked separately as a ClinicalFieldStatus row, which records that the field was filled in and never its content",
    sourceTable: "PreoperativeAssessment", sourceColumn: "notes",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.teamNotes",
    exportName: "(not exported)",
    exported: false,
    meaning: "A note to the theatre team, written during the preoperative assessment. Collected, stored, shown in the app and on the printed record -- and deliberately absent from the research export. It is not in the export query's select list, so it never reaches the mapper and cannot leave by that route. Free prose is where identifiers arrive whatever the field is labelled: a name, a ward, a relative, a phone number, written in passing by somebody documenting care rather than preparing a dataset. Redaction exists for the free text that does leave -- the allergy, family-history and difficult-airway notes -- and it is heuristic. Not exporting is the stronger guarantee, and these four fields carry nothing a research question needs that the coded fields do not already carry better.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not a clinician wrote anything. The completeness signal is tracked separately as a ClinicalFieldStatus row, which records that the field was filled in and never its content",
    sourceTable: "PreoperativeAssessment", sourceColumn: "teamNotes",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.physicalExamReport",
    exportName: "(not exported)",
    exported: false,
    meaning: "The written physical examination. Collected, stored, shown in the app and on the printed record -- and deliberately absent from the research export. It is not in the export query's select list, so it never reaches the mapper and cannot leave by that route. Free prose is where identifiers arrive whatever the field is labelled: a name, a ward, a relative, a phone number, written in passing by somebody documenting care rather than preparing a dataset. Redaction exists for the free text that does leave -- the allergy, family-history and difficult-airway notes -- and it is heuristic. Not exporting is the stronger guarantee, and these four fields carry nothing a research question needs that the coded fields do not already carry better.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not a clinician wrote anything. The completeness signal is tracked separately as a ClinicalFieldStatus row, which records that the field was filled in and never its content",
    sourceTable: "PreoperativeAssessment", sourceColumn: "physicalExamReport",
    versionIntroduced: "4.3.0",
  },
  {
    name: "postop.dispositionNotes",
    exportName: "(not exported)",
    exported: false,
    meaning: "A free-text note on where the patient went from recovery and why. Collected, stored, shown in the app and on the printed record -- and deliberately absent from the research export. It is not in the export query's select list, so it never reaches the mapper and cannot leave by that route. Free prose is where identifiers arrive whatever the field is labelled: a name, a ward, a relative, a phone number, written in passing by somebody documenting care rather than preparing a dataset. Redaction exists for the free text that does leave -- the allergy, family-history and difficult-airway notes -- and it is heuristic. Not exporting is the stronger guarantee, and these four fields carry nothing a research question needs that the coded fields do not already carry better.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not a clinician wrote anything. The completeness signal is tracked separately as a ClinicalFieldStatus row, which records that the field was filled in and never its content",
    sourceTable: "PostoperativeRecord", sourceColumn: "dispositionNotes",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.keyEvents",
    exportName: "(not exported)",
    exported: false,
    meaning: "The intraoperative timetable as one stored object: the event log, the vitals grid, and the lane segments for infusions, fluids, agents and gas. Superseded by CaseEvent rows, which carry a real timestamp per entry rather than a column index into a grid. The mapper reads those and does not parse this blob -- every drug, vital, infusion and event in the export comes from the event stream. The column survives because records written before the event stream existed still hold their timetable here, and the app still renders it.",
    type: "json",
    missingnessRule: "Never present in the export. The clinical content it once held now leaves through CaseEvent rows, which are documented individually; this column is not read by the export at all",
    sourceTable: "IntraoperativeRecord", sourceColumn: "keyEvents",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.timeSeriesData",
    exportName: "(not exported)",
    exported: false,
    meaning: "The intraoperative vitals grid, as originally stored. Superseded by CaseEvent rows of type vital, which is where every exported intraoperative blood pressure, heart rate, saturation, EtCO2, temperature and glucose comes from. Kept for older records.",
    type: "json",
    missingnessRule: "Never present in the export. The clinical content it once held now leaves through CaseEvent rows, which are documented individually; this column is not read by the export at all",
    sourceTable: "IntraoperativeRecord", sourceColumn: "timeSeriesData",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.drugsAdministered",
    exportName: "(not exported)",
    exported: false,
    meaning: "Intraoperative drugs, as originally stored. Superseded by CaseEvent rows of type drug, infusion_start, fluid_start and agent_start, which carry the dose, route, ATC code and resolved concept, and a timestamp. Those are what reach DRUG_EXPOSURE. Kept for older records.",
    type: "json",
    missingnessRule: "Never present in the export. The clinical content it once held now leaves through CaseEvent rows, which are documented individually; this column is not read by the export at all",
    sourceTable: "IntraoperativeRecord", sourceColumn: "drugsAdministered",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.positions",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_POSITION)",
    meaning: "The patient positions used during the case, one row per position, from the institution's option library. Concept-mapped: supine, prone, lateral, lithotomy, Trendelenburg, beach chair and the rest each carry a reviewed standard concept. A position with no reviewed concept still exports with its name in the source value and concept 0. Left and right lateral share a concept with their decubitus equivalents, deliberately -- the vocabulary does not separate them and inventing a distinction would be worse than stating the one it makes.",
    type: "string",
    missingnessRule: "No row = that position was not selected. More than one row is normal and not a contradiction: a case can be supine for access and then lateral for the operation, and the export does not order them -- the record stores a set, not a sequence",
    derivationRule: "One CaseSelection row per selected position, each becoming one export row. The stored intraop.positions array is the source; the mirror is what the export reads",
    sourceTable: "IntraoperativeRecord", sourceColumn: "positions",
    versionIntroduced: "4.3.0",
  },
  {
    name: "vascularAccessLine",
    exportName: "procedure_occurrence.procedure_concept_id (VASCULAR_ACCESS:<site>)",
    meaning: "One row per vascular line placed during this case, coded to the site: a radial arterial line and an internal jugular central line carry different concepts rather than sharing concept 0. A line the patient already had produces no procedure row at all -- it appears instead as an observation coded 1340204 (History of event) with the line's own concept as the value, because crediting this team with an insertion somebody else performed would overstate the work done here. From 10.2.0 the row is dated and timed at the moment the line went in when that was charted; otherwise at the matching Art line in / CVC in / PICC marker when there is exactly one, else the case start.",
    type: "concept_id",
    missingnessRule: "No row = no line of that kind was placed during this case. Absence does not mean the patient had no lines: a pre-existing line is recorded as a history observation instead, and the per-line preexisting flag carries the answer for both",
    derivationRule: "The stored vascularAccesses array becomes one VascularAccess mirror row per line, and each mirror row becomes either a procedure or a history observation depending on its preexisting flag. Depth, lumen count and the flag itself export as separate observations keyed to the same site",
    sourceTable: "IntraoperativeRecord", sourceColumn: "vascularAccesses",
    versionIntroduced: "4.3.0",
  },
  {
    name: "colds.coldsApplicable",
    exportName: "observation.value_as_concept_id (LOSPOR:COLDS_APPLICABLE)",
    meaning: "Whether the COLDS assessment applied to this case, answered 4188539 (Yes). The COLDS score decides whether a child with a runny nose is postponed, so the factors are the part worth pooling across cases: a score of 4 alone does not say whether it was the two-week-old coryza or the airway the operation needed.",
    type: "boolean",
    missingnessRule: "Only a true is exported. The column is Boolean @default(false), so a false means either not applicable or nobody looked, and exporting it would assert the first. No row therefore means the assessment was not recorded as having been made",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsApplicable",
    versionIntroduced: "4.3.0",
  },
  {
    name: "colds.coldsCurrentSymptoms",
    exportName: "observation.value_as_string (LOSPOR:COLDS_CURRENT_SYMPTOMS)",
    meaning: "Current upper respiratory symptoms, as a COLDS factor. NONE, MILD or MODERATE_OR_SEVERE. The COLDS score decides whether a child with a runny nose is postponed, so the factors are the part worth pooling across cases: a score of 4 alone does not say whether it was the two-week-old coryza or the airway the operation needed.",
    type: "enum",
    missingnessRule: "No row = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsCurrentSymptoms",
    versionIntroduced: "4.3.0",
  },
  {
    name: "colds.coldsOnset",
    exportName: "observation.value_as_string (LOSPOR:COLDS_ONSET)",
    meaning: "How long since symptom onset, as a COLDS factor. MORE_THAN_4_WEEKS, TWO_TO_4_WEEKS or LESS_THAN_2_WEEKS. The COLDS score decides whether a child with a runny nose is postponed, so the factors are the part worth pooling across cases: a score of 4 alone does not say whether it was the two-week-old coryza or the airway the operation needed.",
    type: "enum",
    missingnessRule: "No row = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsOnset",
    versionIntroduced: "4.3.0",
  },
  {
    name: "colds.coldsLungDisease",
    exportName: "observation.value_as_string (LOSPOR:COLDS_LUNG_DISEASE)",
    meaning: "Underlying lung disease, as a COLDS factor. NONE, MILD or MODERATE_OR_SEVERE. The COLDS score decides whether a child with a runny nose is postponed, so the factors are the part worth pooling across cases: a score of 4 alone does not say whether it was the two-week-old coryza or the airway the operation needed.",
    type: "enum",
    missingnessRule: "No row = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsLungDisease",
    versionIntroduced: "4.3.0",
  },
  {
    name: "colds.coldsAirwayDevice",
    exportName: "observation.value_as_string (LOSPOR:COLDS_AIRWAY_DEVICE)",
    meaning: "The airway device planned, as a COLDS factor. FACE_MASK_OR_NONE, SUPRAGLOTTIC or TRACHEAL_TUBE. The COLDS score decides whether a child with a runny nose is postponed, so the factors are the part worth pooling across cases: a score of 4 alone does not say whether it was the two-week-old coryza or the airway the operation needed.",
    type: "enum",
    missingnessRule: "No row = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsAirwayDevice",
    versionIntroduced: "4.3.0",
  },
  {
    name: "colds.coldsSurgery",
    exportName: "observation.value_as_string (LOSPOR:COLDS_SURGERY)",
    meaning: "How much the operation involves the airway, as a COLDS factor. NON_AIRWAY, MINOR_AIRWAY or MAJOR_AIRWAY. The COLDS score decides whether a child with a runny nose is postponed, so the factors are the part worth pooling across cases: a score of 4 alone does not say whether it was the two-week-old coryza or the airway the operation needed.",
    type: "enum",
    missingnessRule: "No row = not recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsSurgery",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.aiOptIn",
    exportName: "(not exported)",
    exported: false,
    meaning: "Whether the clinician consented to this case's data reaching an external AI provider. A consent state, not a clinical finding: it governs what LOSPOR may do with the record and answers no research question the coded fields do not answer better. Its completeness is tracked as a ClinicalFieldStatus row; the value itself does not leave.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not anything was recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "aiOptIn",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.airwayNotes",
    exportName: "(not exported)",
    exported: false,
    meaning: "The anaesthetist's free-text note on airway management. Not in the export query's select list, so it never reaches the mapper. Free prose is where identifiers arrive whatever the field is labelled, and the coded airway fields -- device, grade, tube size, the difficulty flags -- carry what a research question needs.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not anything was recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayNotes",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.bloodProductsNote",
    exportName: "(not exported)",
    exported: false,
    meaning: "A free-text note on blood products given. Not exported, for the same reason as the other clinical prose. The volumes themselves export as coded measurements, and the transfusion as a procedure.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not anything was recorded",
    sourceTable: "IntraoperativeRecord", sourceColumn: "bloodProductsNote",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.airwayDevice",
    exportName: "device_exposure.device_concept_id (LOSPOR:AIRWAY_DEVICE)",
    meaning: "The single airway device column, kept from before a case could record more than one. The airwayDevices array is what the form writes now and what a case with a tube exchange needs; this holds the first or only device for records that predate it.",
    type: "enum",
    missingnessRule: "No row = no device recorded in this column, which for a modern record is normal rather than meaningful -- read airwayDevices instead",
    sourceTable: "IntraoperativeRecord", sourceColumn: "airwayDevice",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.monthYear",
    exportName: "observation.value_as_string (LOSPOR:CASE_MONTH)",
    meaning: "The month the case took place, as YYYY-MM. Deliberately coarser than the real date: it supports seasonal and trend analysis without carrying a date that, combined with a hospital and a procedure, could identify a patient.",
    type: "string",
    missingnessRule: "No row = not recorded. Present on every case created through the normal flow",
    sourceTable: "IntraoperativeRecord", sourceColumn: "monthYear",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.timezone",
    exportName: "observation.value_as_string (LOSPOR:CASE_TIMEZONE)",
    meaning: "The IANA zone the case was charted in, e.g. Europe/Sofia. Carried so the stored instants can be rendered back to the wall clock the anaesthetist saw: without it a case exported across a daylight-saving boundary reads an hour out.",
    type: "string",
    missingnessRule: "No row = a record written before the zone was captured. Those cases keep their legacy wall-clock columns and cannot be placed on a true timeline",
    sourceTable: "IntraoperativeRecord", sourceColumn: "timezone",
    versionIntroduced: "4.3.0",
  },
  {
    name: "postop.handoverItems",
    exportName: "observation.value_as_concept_id (LOSPOR:POSTOP_HANDOVERITEM)",
    meaning: "What was handed over to the receiving team, one row per item, from the institution's option library.",
    type: "string",
    missingnessRule: "No row = that item was not selected. As with every option list here, absence cannot distinguish an item that did not apply from one nobody ticked",
    sourceTable: "PostoperativeRecord", sourceColumn: "handoverItems",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.comorbidities",
    exportName: "(not exported)",
    exported: false,
    meaning: "The comorbidity list as one stored array. Superseded by Comorbidity rows, which carry the source vocabulary, the source code and the resolved standard concept per item. Those are what become CONDITION_OCCURRENCE; this blob is not read by the export. Kept because the form renders from it.",
    type: "json",
    missingnessRule: "Never present in the export. Absence of a value here says nothing about the patient, only about which storage the record was written into",
    sourceTable: "PreoperativeAssessment", sourceColumn: "comorbidities",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.labResults",
    exportName: "(not exported)",
    exported: false,
    meaning: "The preoperative lab results as one stored array. Superseded by LabResult rows, which carry the LOINC code, the canonical unit, the numeric value and the abnormal flag. Those are what become MEASUREMENT. Kept because the form renders from it.",
    type: "json",
    missingnessRule: "Never present in the export. Absence of a value here says nothing about the patient, only about which storage the record was written into",
    sourceTable: "PreoperativeAssessment", sourceColumn: "labResults",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.labResults",
    exportName: "(not exported)",
    exported: false,
    meaning: "Intraoperative lab results as one stored array, each draw carrying its own time. Superseded by LabResult rows in exactly the way the preoperative ones are, and exported through the same path with the draw time preserved. Kept because the timetable renders from it.",
    type: "json",
    missingnessRule: "Never present in the export. Absence of a value here says nothing about the patient, only about which storage the record was written into",
    sourceTable: "IntraoperativeRecord", sourceColumn: "labResults",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.complications",
    exportName: "(not exported)",
    exported: false,
    meaning: "A free-text note on intraoperative complications, from before complications were recorded as discrete items. Superseded by CaseComplication rows, which carry a vocabulary, a code and a resolved concept per complication and are what reach CONDITION_OCCURRENCE. This column is selected by the export query but never emitted. An empty value here means nothing at all -- not that the case was uncomplicated.",
    type: "string",
    missingnessRule: "Never present in the export. Absence of a value here says nothing about the patient, only about which storage the record was written into",
    sourceTable: "IntraoperativeRecord", sourceColumn: "complications",
    versionIntroduced: "4.3.0",
  },
  {
    name: "postop.complications",
    exportName: "(not exported)",
    exported: false,
    meaning: "A free-text note on postoperative complications, from before complications were recorded as discrete items. Superseded by CaseComplication rows in the same way as the intraoperative column above, and carrying the same warning: empty here is not a statement that recovery was uneventful.",
    type: "string",
    missingnessRule: "Never present in the export. Absence of a value here says nothing about the patient, only about which storage the record was written into",
    sourceTable: "PostoperativeRecord", sourceColumn: "complications",
    versionIntroduced: "4.3.0",
  },
  {
    name: "intraop.neuroMonitor",
    exportName: "(not exported)",
    exported: false,
    meaning: "A general neurological-monitoring flag, from before the specific modalities existed. Superseded by the four monitors that say which: BIS, entropy, NIRS and evoked potentials. No client offers this box any more -- it is not in the monitoring catalogue -- so it can only be true on a record written before it was replaced. It still syncs to a CaseSelection row, so old cases keep their answer.",
    type: "boolean",
    missingnessRule: "Never present in the export. Absence of a value here says nothing about the patient, only about which storage the record was written into",
    sourceTable: "IntraoperativeRecord", sourceColumn: "neuroMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.currentMedications",
    exportName: "(not exported)",
    exported: false,
    meaning: "The patient's usual medication list as free text. Not emitted: the same list is carried properly by Medication rows, one per drug, each with its RxNorm code and its resolved concept, and a coded row is what a research question can group on. The prose adds only the risk that a name or a dose regimen written into it leaves the building. The distinction Medication draws between kind CURRENT and kind ALLERGY -- takes this drug versus must never be given it -- has no equivalent in a text field, which is the other reason this is the wrong shape to export.",
    type: "string",
    missingnessRule: "Never present in the export, whether or not anything was recorded",
    sourceTable: "PreoperativeAssessment", sourceColumn: "currentMedications",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.allergies",
    exportName: "observation.value_as_concept_id (LOSPOR:ALLERGY_PRESENT)",
    meaning: "Whether the patient reports any allergy at all, answered Yes or No against 3013237 (History of allergies, reported). The individual allergens leave separately, one observation each off the medication list; this is the question that was asked rather than the answers to it.",
    type: "boolean",
    missingnessRule: "No row = the question was not recorded as asked. A row answering No is a documented negative and is not the same statement -- which is the reason this column is exported at all, because named allergens alone can only ever describe a patient who has some",
    derivationRule: "Emitted whenever the column is non-null, including when it is false. The column is Boolean? rather than Boolean so that a recorded No survives as an answer",
    sourceTable: "PreoperativeAssessment", sourceColumn: "allergies",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.diagnosis",
    exportName: "condition_occurrence.condition_source_value",
    meaning: "The preoperative diagnosis as free text. Used as the fallback when a case carries no coded diagnosis: the condition row is still emitted, with concept 0 and this text in the source value, so a case diagnosed in prose is still a case rather than a gap.",
    type: "string",
    missingnessRule: "No row = neither a coded diagnosis nor diagnosis text was recorded. Present with concept 0 = a diagnosis was recorded but never resolved to a standard concept, which is a mapping gap rather than a clinical one",
    derivationRule: "Only reached when the coded PreopDiagnosis rows are absent. A case with coded diagnoses exports those instead and this text does not produce a second row",
    sourceTable: "PreoperativeAssessment", sourceColumn: "diagnosis",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.diagnosesJson",
    exportName: "condition_occurrence.condition_concept_id (via PreopDiagnosis)",
    meaning: "The coded preoperative diagnoses as stored on the assessment: one entry per diagnosis, each carrying the vocabulary and code the clinician picked.",
    type: "json",
    missingnessRule: "Empty = no coded diagnosis was recorded, and the free-text diagnosis above is exported instead if there is one",
    derivationRule: "Each entry becomes one PreopDiagnosis mirror row, and each mirror row becomes one CONDITION_OCCURRENCE. The mirror is what the export reads; this is where the value comes from. condition_concept_id is the standard concept (SNOMED CT or OMOP Extension) Athena maps the ICD-10 code to: from the site's imported Athena, or else from the OMOP ids bundled with the release (src/data/icd10-omop.json). A code Athena maps to several concepts exports one row per concept; a code Athena does not hold (the NHIS subdivisions: an external cause's place and activity, a musculoskeletal site) takes the concept of its nearest parent that Athena does hold, and keeps its full ICD-10 code in condition_source_value (4.12.0; until then it exported 0). A retired WHO code NHIS still uses maps through its retired concept",
    sourceTable: "PreoperativeAssessment", sourceColumn: "diagnosesJson",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.plannedProcedure",
    exportName: "observation.observation_source_value (Planned procedure 4226140) + procedure_occurrence.procedure_source_value once started",
    meaning: "The planned operation as free text, the fallback for a case with no coded procedure -- the same arrangement as the diagnosis above, and for the same reason. Exported like a coded plan (see preop.proceduresJson), with concept 0.",
    type: "string",
    missingnessRule: "No row = neither a coded procedure nor procedure text was recorded",
    derivationRule: "Only reached when the coded PreopProcedure rows are absent",
    sourceTable: "PreoperativeAssessment", sourceColumn: "plannedProcedure",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.proceduresJson",
    exportName: "observation.value_as_concept_id (Planned procedure 4226140, via PreopProcedure) + procedure_occurrence.procedure_concept_id once started",
    meaning: "The coded planned procedures as stored on the assessment, one entry per procedure. A plan is not an action, so each is an OBSERVATION: observation_concept_id 4226140 (SNOMED Planned procedure), value_as_concept_id the operation's concept, observation_type_concept_id 32817 (EHR), dated the day the case was created. The operation is also a PROCEDURE_OCCURRENCE (type 32817), dated and timed by the earlier of the timeline's \"Incision\" and \"Procedure started\" milestones, only when one of them exists; a finalised case with a plan and neither milestone exports the plan alone and raises the PLANNED_OPERATION_NOT_STARTED quality warning. An entry is either a procedure group alone (system LOSPOR_PROCEDURE_GROUP; procedure_source_value PROCEDURE:LOSPOR_PROCEDURE_GROUP:<group>, procedure_concept_id 0, because a group names no single operation) or the exact operation the clinician chose inside it (system ICD-10-PCS; procedure_source_value PROCEDURE:ICD10PCS:<code>, procedure_concept_id the standard ICD10PCS concept, or its RxNorm target for a drug administration).",
    type: "json",
    missingnessRule: "Empty = no coded procedure was recorded, and the free-text procedure above is exported instead if there is one. procedure_concept_id 0 = a group without an exact operation, or an operation with no bundled standard concept",
    derivationRule: "Each entry becomes one PreopProcedure mirror row and then one PROCEDURE_OCCURRENCE. An imported hospital code (e.g. КСМП) is mirrored under the vocabulary it declares (sourceVocabulary KSMP, procedure_concept_id 0) until the clinician chooses its exact ICD-10-PCS operation. ICD-10-PCS concept ids ship with the release (src/data/icd10pcs-omop.json, from OHDSI Athena); entries saved before exact operations existed keep the reading they were stored with",
    sourceTable: "PreoperativeAssessment", sourceColumn: "proceduresJson",
    versionIntroduced: "4.3.0",
  },
  {
    name: "preop.elective",
    exportName: "observation.observation_source_value (LOSPOR:ELECTIVE_SURGERY)",
    meaning: "Whether the operation was booked rather than unplanned. Exported as which of two source values is emitted -- ELECTIVE_SURGERY or EMERGENCY_SURGERY -- rather than as a Yes/No against one concept, because the two are different circumstances rather than a value and its negation.",
    type: "boolean",
    missingnessRule: "One or the other is always present. The column is Boolean @default(false), so a case that predates the field or was never explicitly marked reads as not elective, and this is the one field where the default is the safer error: treating an unmarked case as an emergency overstates urgency rather than understating it",
    sourceTable: "PreoperativeAssessment", sourceColumn: "elective",
    versionIntroduced: "4.3.0",
  },
  {
    name: "postop.pediatricPainScale",
    exportName: "measurement.measurement_source_value (pain score)",
    meaning: "Which pain instrument the recovery score was measured on: FLACC, FPS-R or NRS. It qualifies the score rather than standing alone, and it has to travel with it -- a 4 on FLACC (observed behaviour in a child too young to report) and a 4 on NRS (what the patient says) are not interchangeable numbers, and pooling them would average two different measurements.",
    type: "enum",
    missingnessRule: "No row = no paediatric pain score was recorded. The scale is never exported without a score and a score is never exported without the scale; a record carrying one and not the other emits neither, on purpose",
    sourceTable: "PostoperativeRecord", sourceColumn: "pediatricPainScale",
    versionIntroduced: "4.3.0",
  },
  {
    name: "vital.bis",
    exportName: "measurement.value_as_number (LOINC:75918-3)",
    meaning: "The bispectral index, charted at the minute it was read, coded 21490711. One row per reading, so the trace through the case is recoverable rather than a single figure standing for the whole anaesthetic. The monitoring.bis flag beside it still answers whether the monitor was used; this answers what it showed and when.",
    type: "float",
    allowedValues: "0–100",
    missingnessRule: "No row at a given time = no reading was charted then. No rows at all = none was charted, which is not the same as the monitor being absent -- a case can carry monitoring.bis and no readings, meaning it was on and nobody wrote a number down. A recorded 0 is a real reading (an isoelectric EEG) and is never used to mean 'not recorded'",
    derivationRule: "One CaseEvent row of type vital per reading. Unselecting the monitor hides the row on the chart and does not delete readings already taken -- a reading at 09:40 happened, and a checkbox toggled later does not unmake it",
    sourceTable: "CaseEvent", sourceColumn: "bis",
    versionIntroduced: "4.4.0",
  },
  {
    name: "vital.tofRatio",
    exportName: "measurement.value_as_number (SNOMED:250831000)",
    meaning: "The train-of-four ratio, charted at the minute it was read, coded 4108453 with unit 8523. The ratio only: the count is a different measurement with its own concept (4353950), and one field taking either would produce a column nobody could interpret. Timed because the timing is the clinical question -- a ratio of 0.4 means one thing at incision and another at extubation.",
    type: "float",
    allowedValues: "0–1",
    missingnessRule: "No row = no ratio was charted at that time. A recorded 0 is a fully paralysed patient, which is a reading rather than a blank, so it is exported as 0",
    derivationRule: "One CaseEvent row of type vital per reading. Readings survive unselecting the monitor",
    sourceTable: "CaseEvent", sourceColumn: "tofRatio",
    versionIntroduced: "4.4.0",
  },
  {
    name: "vital.cvp",
    exportName: "measurement.value_as_number (LOINC:60985-9)",
    meaning: "Central venous pressure, charted at the minute it was read, coded 21490675 with unit 8876 (mmHg). Always exported in mmHg whatever unit the clinician typed: entry defaults to cmH2O because that is how the transducers here are scaled, and the unit is switchable per user, but that preference governs display only.",
    type: "float",
    allowedValues: "0.1–50",
    missingnessRule: "No row = no pressure was charted at that time. A case carrying monitoring.cvpMonitor with no rows had a line transduced and nothing recorded",
    derivationRule: "Converted to mmHg at entry, never at export, so the exported figure does not depend on a display preference. One CaseEvent row of type vital per reading",
    sourceTable: "CaseEvent", sourceColumn: "cvp",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.type",
    exportName: "(not exported)",
    exported: false,
    meaning: "What kind of event this is: drug, vital, clinical_event, infusion_start/rate/stop, fluid_start/rate/end, fluid_total (one fluid's total entered by hand; it corrects the case totals and has no row of its own), agent_start/stop, gas_start/change/stop, position_change, phase_change. It decides which CDM table the row becomes and which of the columns below carry meaning, so it is the field every other one on this table depends on.",
    type: "enum",
    missingnessRule: "Not a column a researcher receives: it decides which table the row becomes. Never absent. An event with no type cannot be projected onto the chart or exported at all",
    sourceTable: "CaseEvent", sourceColumn: "type",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.timestamp",
    exportName: "measurement.measurement_datetime (and the equivalent date/datetime column on every other table an event becomes)",
    meaning: "When the event happened, to the minute, on the theatre's clock: the local time with its UTC offset in the case's zone (UTC for a case with no recorded zone). This is the column that makes the intraoperative record a timeline rather than a summary: it is why a drug given at induction and one given at closure are separable, and why a vitals trend exists.",
    type: "datetime",
    missingnessRule: "Never absent. The server stamps the current instant when a client sends none, so an event always has a place on the timeline even if the client clock was wrong",
    sourceTable: "CaseEvent", sourceColumn: "timestamp",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.label",
    exportName: "drug_exposure.drug_source_value (INTRAOP:<label>)",
    meaning: "The name as charted: the drug, fluid, agent or clinical event. Used as the source value when the event carries no ATC code, so a drug the vocabulary could not resolve still leaves under the name the anaesthetist typed rather than vanishing.",
    type: "string",
    missingnessRule: "Absent for vitals and gas settings, which have no name of their own. For a drug row, absent means the source value falls back to the ATC code alone",
    sourceTable: "CaseEvent", sourceColumn: "label",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.unit",
    exportName: "drug_exposure.dose_unit_source_value",
    meaning: "The unit the dose was charted in -- mg, mcg, mL, mL/h, %.",
    type: "string",
    missingnessRule: "Absent falls back to the unit recorded in the event payload, and then to % for a volatile agent. A dose with no unit anywhere is exported without one rather than with a guessed default",
    sourceTable: "CaseEvent", sourceColumn: "unit",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.standardConceptId",
    exportName: "drug_exposure.drug_concept_id",
    meaning: "The RxNorm concept the charted drug resolved to, decided at charting time rather than at export, so a drug exports as the concept the clinician's own library matched.",
    type: "concept_id",
    missingnessRule: "0 = charted but unresolved, which is a mapping gap rather than a missing drug: the name and any ATC code still travel in the source value",
    sourceTable: "CaseEvent", sourceColumn: "standardConceptId",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.infId",
    exportName: "(not exported)",
    exported: false,
    meaning: "The identifier tying an infusion's start, its rate changes and its stop together. Without it a rate change is an unattached number: the export uses it to find when an infusion actually ended, which is what turns a start into a drug exposure with a duration.",
    type: "string",
    missingnessRule: "An internal grouping key that never appears in the export. Absent on every event that is not part of an infusion. An infusion_start with no matching stop is exported as still running at the end of the case, which is what the record says",
    sourceTable: "CaseEvent", sourceColumn: "infId",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.fluidId",
    exportName: "(not exported)",
    exported: false,
    meaning: "The same grouping for fluids: start, rate changes and end.",
    type: "string",
    missingnessRule: "An internal grouping key that never appears in the export. Absent on every event that is not part of a fluid",
    sourceTable: "CaseEvent", sourceColumn: "fluidId",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.concentration",
    exportName: "observation.value_as_string (LOSPOR:DRUG_CONCENTRATION)",
    meaning: "The concentration as charted, e.g. 0.5%. Exported beside the dose because a dose without it is not a quantity of drug -- 10 mL of 0.5% and 10 mL of 0.25% bupivacaine are different administrations, and local anaesthetic toxicity depends on which.",
    type: "string",
    missingnessRule: "No row = no concentration was charted. Where the value was entered as a number and a unit rather than free text, the numeric form is rendered here instead",
    sourceTable: "CaseEvent", sourceColumn: "concentration",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.fluid",
    exportName: "drug_exposure.drug_concept_id, or device_exposure + procedure_occurrence (INTRAOP_BLOOD:)",
    meaning: "The research concept of a catalogue fluid, from a hand-checked table "
      + "in lospor-core (catalog/fluid-concepts.ts) rather than from its ATC code, "
      + "which several fluids share: saline, Hartmann's, Plasma-Lyte and Ringer's "
      + "acetate are all B05BB01. A fluid is stamped at save with the RxNorm "
      + "clinical drug at its strength (saline 0.9% and 3% differ), mapping status "
      + "MANUALLY_CURATED. A blood product is not a drug in OMOP: each unit "
      + "exports as a device_exposure row with its Device-domain product concept "
      + "and a procedure_occurrence row with the transfusion of it, both with "
      + "source value INTRAOP_BLOOD:<name>, and no drug_exposure row. Cell "
      + "salvage has no product concept and exports as the autotransfusion "
      + "procedure alone. The unit's volume is the product row's quantity, with "
      + "unit_concept_id 8587 (mL) and unit_source_value mL (exchange contract "
      + "2.5.0); for cell salvage, which has no product row, it leaves as "
      + "observation LOSPOR:BLOOD_PRODUCT_UNIT_ML (value_as_string the product, "
      + "value_as_number the mL). An event saved before the table "
      + "carried B05AX01's concept, a technetium tracer; the export codes blood "
      + "products from the table by name so that concept never leaves.",
    type: "string",
    missingnessRule: "A fluid name the table does not know, or a strength it has no concept for, falls back to the ATC code and usually exports as concept 0 with the name in drug_source_value",
    sourceTable: "CaseEvent", sourceColumn: "label",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.volume",
    exportName: "drug_exposure.dose_value (for fluid_start events)",
    meaning: "The volume a fluid was charted at, and the dose figure for a fluid row. A bolus has a row of its own that ends when it starts, unless it was given from a bag that already has a row. For a blood unit, device_exposure.quantity in mL; for cell salvage, observation.value_as_number (LOSPOR:BLOOD_PRODUCT_UNIT_ML).",
    type: "string",
    missingnessRule: "Absent on every event that is not a fluid start. A genuinely zero volume survives as 0 rather than collapsing into no-dose-recorded",
    sourceTable: "CaseEvent", sourceColumn: "volume",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.value",
    exportName: "(not exported)",
    exported: false,
    meaning: "The charted dose, rate or volume, normalised into one column at write time from whichever of those the client sent. Selected by the export query and read by nothing: the mapper takes a drug's dose from the verbatim event payload in metadataJson instead, and a fluid's from the volume column. The column is therefore a duplicate that is kept accurate but not used -- worth knowing before trusting it as the exported figure, and worth preferring if the export is ever repointed, since it is the normalised one.",
    type: "string",
    missingnessRule: "Never present in the export. The column is selected out of the database and discarded, so its contents say nothing about what a researcher will receive",
    sourceTable: "CaseEvent", sourceColumn: "value",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.drugId",
    exportName: "(not exported)",
    exported: false,
    meaning: "The internal identifier of the drug library row that was charted. Selected and never read: the export identifies a drug by its resolved concept and its ATC code, both of which travel independently, and an internal row id would mean nothing outside this database.",
    type: "string",
    missingnessRule: "Never present in the export. The column is selected out of the database and discarded, so its contents say nothing about what a researcher will receive",
    sourceTable: "CaseEvent", sourceColumn: "drugId",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.fluidCategory",
    exportName: "(not exported)",
    exported: false,
    meaning: "Crystalloid, colloid or blood product, as charted. Not exported itself; it tells the export that a fluid is a blood product, which then leaves as a device and a transfusion rather than a drug. The fluid totals are computed and exported separately.",
    type: "string",
    missingnessRule: "Never present in the export. The column is selected out of the database and discarded, so its contents say nothing about what a researcher will receive",
    sourceTable: "CaseEvent", sourceColumn: "fluidCategory",
    versionIntroduced: "4.4.0",
  },
  {
    name: "event.clinicalEventCode",
    exportName: "(not exported)",
    exported: false,
    meaning: "The coded form of a timeline event -- induction, incision, extubation and the rest. Selected by the export query and read by nothing: clinical events currently export through their label and timestamp. This is the one of the four worth revisiting, because a coded event is exactly what a cross-case timing question needs and the code is already being stored.",
    type: "string",
    missingnessRule: "Never present in the export. The column is selected out of the database and discarded, so its contents say nothing about what a researcher will receive",
    sourceTable: "CaseEvent", sourceColumn: "clinicalEventCode",
    versionIntroduced: "4.4.0",
  },
  {
    name: "monitoring.ecg",
    exportName: "procedure_occurrence.procedure_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "ECG monitoring was used for this case. Coded as 4187078. The row lands in PROCEDURE_OCCURRENCE because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "ecg",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.spO2Monitor",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Pulse oximetry was used for this case. Coded as 4155650. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "spO2Monitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.nbpMonitor",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Non-invasive arterial pressure was used for this case. Coded as 4064646. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "nbpMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.etco2Monitor",
    exportName: "observation.value_as_string (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Capnography was used for this case. No standard concept exists for this in the vocabulary on this appliance, which is genuinely surprising for a modality this routine -- it is a confirmed gap rather than an oversight, and the row carries concept 0 with its name in the source value so it is still findable.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "etco2Monitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.tempMonitor",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Temperature monitoring was used for this case. Coded as 4045951. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "tempMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.invasiveBP",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Invasive arterial pressure was used for this case. Coded as 4301474. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "invasiveBP",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.cvpMonitor",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Central venous pressure was used for this case. Coded as 4313586. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "cvpMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.paCatheter",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Pulmonary artery catheter was used for this case. Coded as 4076945. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "paCatheter",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.tee",
    exportName: "procedure_occurrence.procedure_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Transoesophageal echocardiography was used for this case. Coded as 4019824. The row lands in PROCEDURE_OCCURRENCE because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "tee",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.bis",
    exportName: "observation.value_as_string (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Bispectral index was used for this case. No standard concept exists for this in the vocabulary on this appliance, which is genuinely surprising for a modality this routine -- it is a confirmed gap rather than an oversight, and the row carries concept 0 with its name in the source value so it is still findable.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "bis",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.entropyMonitor",
    exportName: "observation.value_as_string (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Entropy was used for this case. No standard concept exists for this in the vocabulary on this appliance, which is genuinely surprising for a modality this routine -- it is a confirmed gap rather than an oversight, and the row carries concept 0 with its name in the source value so it is still findable.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "entropyMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.nirsMonitor",
    exportName: "measurement.measurement_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Cerebral oximetry (NIRS) was used for this case. Coded as 37206739. The row lands in MEASUREMENT because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "nirsMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.evokedPotentials",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Evoked potentials was used for this case. Coded as 4154582. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "evokedPotentials",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.tofMonitor",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Neuromuscular monitoring (TOF) was used for this case. Coded as 4152647. The row lands in OBSERVATION because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "tofMonitor",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.urinaryCatheter",
    exportName: "observation.value_as_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "A urinary catheter was in place for this case (10.2.0). Coded as 40488365, the insertion of an indwelling catheter into the urinary bladder, so the row lands in PROCEDURE_OCCURRENCE, the concept's own OMOP domain. Cases exported before 10.2.0 carried 44813911 (intraoperative fluid balance monitoring) for the same flag. The urine volume is a separate measurement (LOSPOR:URINE_OUTPUT_ML).",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "urinaryCatheter",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring.stomachTube",
    exportName: "procedure_occurrence.procedure_concept_id (LOSPOR:INTRAOP_MONITORING)",
    meaning: "Nasogastric tube was used for this case. Coded as 4227418. The row lands in PROCEDURE_OCCURRENCE because that is the concept's own OMOP domain -- monitoring modalities are not all one domain, and a procedure of monitoring, an observation about the patient and a measurement are different claims.",
    type: "boolean",
    missingnessRule: "No row = the modality was not selected. Absence is not evidence it was unused: only a positive selection is recorded, so this cannot distinguish a case that did not use it from one where nobody ticked it",
    sourceTable: "IntraoperativeRecord", sourceColumn: "stomachTube",
    versionIntroduced: "4.3.0",
  },
  {
    name: "monitoring",
    exportName: "observation.value_as_string (LOSPOR:INTRAOP_MONITORING)",
    meaning: "One row per monitoring modality selected for the case, from the institution's option library. This is the default table for a curated modality's own OMOP domain; a handful route elsewhere by the same 'domain governs table' rule complications follow -- ECG, TEE and nasogastric tube are Procedure-domain concepts and reach procedure_occurrence (procedure_source_value carries the same LOSPOR:INTRAOP_MONITORING code) and cerebral oximetry (NIRS) is Measurement-domain and reaches measurement (measurement_source_value). A modality with no reviewed concept still lands in observation with observation_concept_id 0.",
    type: "string",
    missingnessRule: "No row = that modality was not selected",
    sourceTable: "CaseSelection", sourceColumn: "value",
    versionIntroduced: "4.0.0",
  },
  {
    name: "premedication",
    exportName: "observation.value_as_string (LOSPOR:PREMEDICATION_PHASE) + procedure_occurrence.procedure_concept_id",
    meaning: "Premedication recorded for the case, by phase: DAY_BEFORE (the "
      + "day before surgery; earlier records said evening) or MORNING (the morning "
      + "before surgery). A premedication has no clock time, so drug_exposure_start_date "
      + "and the phase observation are dated D-1 for DAY_BEFORE and D for MORNING. Each row also emits a procedure_occurrence "
      + "fact, 4169397 (Premedication for anesthetic procedure) -- the phase "
      + "observation says when, the drug_exposure row (see premedicationRows) "
      + "says what, and this says the clinical act itself occurred.",
    type: "string",
    missingnessRule: "No row = no premedication recorded for that phase",
    sourceTable: "IntraoperativeRecord", sourceColumn: "premedicationEvening / premedicationMorning",
    versionIntroduced: "4.0.0",
  },
  {
    name: "premedicationRows",
    exportName: "drug_exposure.drug_concept_id (via ATC→OMOP map)",
    meaning: "The premedication drug itself, as an administration -- the phase "
      + "entry above records when, this records what and gives it a coded "
      + "concept where an ATC code resolves one. Each entry is read into the "
      + "catalogue drug (inn), its WHO ATC code, dose with unit, and route; the "
      + "ATC code maps to the standard RxNorm ingredient (bundled with the release). "
      + "An entry naming no catalogue drug, and Insulin and sodium citrate, stay "
      + "uncoded (concept 0). drug_type_concept_id is "
      + "32818 (EHR administration record), the same as an intraop dose,  "
      + "because both are witnessed administrations rather than a patient's "
      + "self-reported history; drug_source_value carries a PREMED: prefix so "
      + "the two remain distinguishable despite sharing a type -- see "
      + "event.atcCode for why drug_type_concept_id alone cannot do that job.",
    type: "concept_id",
    missingnessRule: "No row = no premedication drug recorded for that phase",
    sourceTable: "IntraoperativeRecord", sourceColumn: "premedicationRows",
    versionIntroduced: "4.0.0",
  },
  {
    name: "lab.result",
    exportName: "measurement.value_as_number (LOINC:<code>, or LAB:<test name> where unmapped)",
    meaning: "A laboratory result, preoperative or drawn during the case. The source value carries the LOINC code when the analyte is mapped, and the laboratory's own test name when it is not. Preoperative and intraoperative results are the same clinical object and share this row shape; they are told apart by measurement_datetime, and at source by LabResult.section.",
    type: "float",
    missingnessRule: "No row = that analyte was not resulted; the set of analytes varies by case",
    derivationRule: "One row per LabResult. Unmapped analytes keep their source name rather than being dropped. measurement_datetime is the specimen's own takenAt where one was recorded, falling back to the record's date when it was not -- so repeated intraoperative draws of the same analyte stay distinguishable, and a falling trend is visible.",
    sourceTable: "LabResult", sourceColumn: "value",
    versionIntroduced: "4.0.0",
  },
  {
    name: "ageValue",
    exportName: "observation.value_as_string (LOSPOR:AGE_AT_PROCEDURE_EXACT)",
    meaning: "Age at operation as it was recorded, with its own unit — a neonate is charted in days, not as a fraction of a year",
    type: "string",
    allowedValues: "e.g. \"14 DAYS\", \"7 MONTHS\", \"5 YEARS\"",
    missingnessRule: "No row = an exact age with a unit was not recorded; ageYears may still be present",
    sourceTable: "PreoperativeAssessment", sourceColumn: "ageValue / ageUnit",
    versionIntroduced: "4.0.0",
  },
  {
    name: "ageApproxDays",
    exportName: "observation.value_as_number (LOSPOR:AGE_AT_PROCEDURE_APPROX_DAYS)",
    meaning: "Age at operation normalised to days, so ages recorded in different units can be compared or banded",
    unit: "days",
    type: "integer",
    missingnessRule: "No row = age was not recorded",
    derivationRule: "Months are converted at 30.436875 days and years at 365.2425, so a value is approximate by design",
    sourceTable: "PreoperativeAssessment", sourceColumn: "ageApproxDays",
    versionIntroduced: "4.0.0",
  },
  {
    name: "bodySurfaceAreaM2",
    exportName: "measurement.value_as_number (LOSPOR:BODY_SURFACE_AREA_M2)",
    meaning: "Body surface area, used where a dose is prescribed per square "
      + "metre rather than per kilogram, as LOINC 3005424 (Body surface area) "
      + "in square metres (unit 8617). In measurement rather than observation "
      + "because that is the concept's own OMOP domain.",
    unit: "m2",
    type: "float",
    allowedValues: "0.01–5",
    missingnessRule: "No row = height or weight was missing, so it could not be derived",
    derivationRule: "Mosteller formula from height and weight",
    sourceTable: "PreoperativeAssessment", sourceColumn: "bodySurfaceAreaM2",
    versionIntroduced: "4.0.0",
  },
  {
    name: "povocScore",
    exportName: "observation.value_as_number (LOSPOR:POVOC_SCORE)",
    meaning: "Postoperative vomiting in children risk score",
    type: "integer",
    allowedValues: "0–4",
    missingnessRule: "No row = not scored for this case",
    sourceTable: "PreoperativeAssessment", sourceColumn: "povocScore",
    versionIntroduced: "4.0.0",
  },
  {
    name: "povocRiskPercent",
    exportName: "observation.value_as_number (LOSPOR:POVOC_RISK_PERCENT)",
    meaning: "Predicted risk of postoperative vomiting corresponding to the POVOC score",
    unit: "%",
    type: "float",
    allowedValues: "0–100",
    missingnessRule: "No row = no POVOC score, so no predicted risk",
    derivationRule: "Derived at export from povocScore (Eberhart 2004: 9/10/30/55/70%); it is a prediction, not an observed outcome. Not stored since 9.14.6: the column is no longer written, and the export derives the same value for older and newer cases alike",
    sourceTable: "PreoperativeAssessment", sourceColumn: "povocRiskPercent",
    versionIntroduced: "4.0.0",
  },
  {
    name: "coldsScore",
    exportName: "observation.value_as_number (LOSPOR:COLDS_SCORE)",
    meaning: "COLDS score: perioperative respiratory risk in a child with a current or recent upper respiratory infection",
    type: "integer",
    allowedValues: "5–25",
    missingnessRule: "No row = not scored; a child with no respiratory infection is not scored rather than scored zero",
    sourceTable: "PreoperativeAssessment", sourceColumn: "coldsScore",
    versionIntroduced: "4.0.0",
  },
  {
    name: "paedScore",
    exportName: "observation.value_as_number (LOSPOR:PAED_SCORE)",
    meaning: "Paediatric Anaesthesia Emergence Delirium scale, scored in recovery",
    type: "integer",
    allowedValues: "0–20",
    missingnessRule: "No row = not scored in recovery",
    sourceTable: "PostoperativeRecord", sourceColumn: "paedScore",
    versionIntroduced: "4.0.0",
  },
  {
    name: "pediatricPainScore.FLACC",
    exportName: "measurement.value_as_number (LOSPOR:PEDIATRIC_PAIN_FLACC_0_10)",
    meaning: "Paediatric pain score on the FLACC scale, as LOINC 38215-0, concept 3036118 "
      + "(Pain severity total [Score] FLACC; until 10.0.0 the panel, 3037051). Face, Legs, Activity, Cry, "
      + "Consolability — observed by staff, for a child too young or unwell to "
      + "self-report. In measurement rather than observation, because SNOMED "
      + "puts this concept in the Measurement domain -- FPS-R below stays in "
      + "observation because the vocabulary puts that one there instead; the "
      + "split is the vocabulary's own choice.",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "No row = no pain score recorded on this scale for this case",
    derivationRule: "The scale is part of the code because a score of 4 is not the same finding on an observed scale as on a self-reported one; the three are not interchangeable",
    sourceTable: "PostoperativeRecord", sourceColumn: "pediatricPainScore",
    versionIntroduced: "4.0.0",
  },
  {
    name: "pediatricPainScore.FPS_R",
    exportName: "observation.value_as_number (LOSPOR:PEDIATRIC_PAIN_FPS_R_0_10)",
    meaning: "Paediatric pain score on the FPS-R scale, as SNOMED 40760807 "
      + "(Pain severity FPS-R). Faces Pain Scale-Revised — the child chooses a "
      + "face, so it is self-reported.",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "No row = no pain score recorded on this scale for this case",
    derivationRule: "The scale is part of the code because a score of 4 is not the same finding on an observed scale as on a self-reported one; the three are not interchangeable",
    sourceTable: "PostoperativeRecord", sourceColumn: "pediatricPainScore",
    versionIntroduced: "4.0.0",
  },
  {
    name: "pediatricPainScore.NRS",
    exportName: "measurement.value_as_number (LOSPOR:PEDIATRIC_PAIN_NRS_0_10)",
    meaning: "Paediatric pain score on the NRS scale. Numeric Rating Scale — the child states a number, so it is self-reported",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "No row = no pain score recorded on this scale for this case",
    derivationRule: "The scale is part of the code because a score of 4 is not the same finding on an observed scale as on a self-reported one; the three are not interchangeable",
    sourceTable: "PostoperativeRecord", sourceColumn: "pediatricPainScore",
    versionIntroduced: "4.0.0",
  },
  {
    name: "pediatricNpoClearFluidsHours",
    exportName: "observation.value_as_number (LOSPOR:PEDIATRIC_NPO_CLEAR_FLUIDS_HOURS)",
    meaning: "Nil-by-mouth assignment for a child: clear fluids stops this many hours before surgery. An instruction given at the preop visit, not a record of the last intake (until 4.6.0 a last-intake time judged against the moment of the visit, exported as JSON under LOSPOR:PEDIATRIC_FASTING_ASSESSMENT)",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = clear fluids was not assigned",
    derivationRule: "APAGBI 2023 minimum 1 h is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "pediatricFasting",
    versionIntroduced: "4.6.0",
  },
  {
    name: "pediatricNpoBreastMilkHours",
    exportName: "observation.value_as_number (LOSPOR:PEDIATRIC_NPO_BREAST_MILK_HOURS)",
    meaning: "Nil-by-mouth assignment for a child: breast milk stops this many hours before surgery. An instruction given at the preop visit, not a record of the last intake (until 4.6.0 a last-intake time judged against the moment of the visit, exported as JSON under LOSPOR:PEDIATRIC_FASTING_ASSESSMENT)",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = breast milk was not assigned",
    derivationRule: "APAGBI 2023 minimum 3 h is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "pediatricFasting",
    versionIntroduced: "4.6.0",
  },
  {
    name: "pediatricNpoInfantFormulaHours",
    exportName: "observation.value_as_number (LOSPOR:PEDIATRIC_NPO_INFANT_FORMULA_UNDER_1_YEAR_HOURS)",
    meaning: "Nil-by-mouth assignment for a child: infant formula (under 1 year) stops this many hours before surgery. An instruction given at the preop visit, not a record of the last intake (until 4.6.0 a last-intake time judged against the moment of the visit, exported as JSON under LOSPOR:PEDIATRIC_FASTING_ASSESSMENT)",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = infant formula (under 1 year) was not assigned",
    derivationRule: "APAGBI 2023 minimum 4 h is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "pediatricFasting",
    versionIntroduced: "4.6.0",
  },
  {
    name: "pediatricNpoSolidFoodHours",
    exportName: "observation.value_as_number (LOSPOR:PEDIATRIC_NPO_SOLID_FOOD_OR_COW_MILK_HOURS)",
    meaning: "Nil-by-mouth assignment for a child: solid food or cow's milk stops this many hours before surgery. An instruction given at the preop visit, not a record of the last intake (until 4.6.0 a last-intake time judged against the moment of the visit, exported as JSON under LOSPOR:PEDIATRIC_FASTING_ASSESSMENT)",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = solid food or cow's milk was not assigned",
    derivationRule: "APAGBI 2023 minimum 6 h is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "pediatricFasting",
    versionIntroduced: "4.6.0",
  },
  {
    name: "adultNpoClearFluidsHours",
    exportName: "observation.value_as_number (LOSPOR:ADULT_NPO_CLEAR_FLUIDS_HOURS)",
    meaning: "Nil-by-mouth assignment for an adult: clear fluids stops this many hours before surgery. An instruction given at the preop visit for a planned case, not a record of the last intake",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = clear fluids was not assigned",
    derivationRule: "ASA 2017 / ESAIC 2011 minimum 2 h, or the hospital's own minimum set in Status, is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "adultFasting",
    versionIntroduced: "4.15.0",
  },
  {
    name: "adultNpoMilkHours",
    exportName: "observation.value_as_number (LOSPOR:ADULT_NPO_NON_HUMAN_MILK_HOURS)",
    meaning: "Nil-by-mouth assignment for an adult: milk (non-human) stops this many hours before surgery. An instruction given at the preop visit for a planned case, not a record of the last intake",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = milk (non-human) was not assigned",
    derivationRule: "ASA 2017 / ESAIC 2011 minimum 6 h, or the hospital's own minimum set in Status, is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "adultFasting",
    versionIntroduced: "4.15.0",
  },
  {
    name: "adultNpoLightMealHours",
    exportName: "observation.value_as_number (LOSPOR:ADULT_NPO_LIGHT_MEAL_HOURS)",
    meaning: "Nil-by-mouth assignment for an adult: a light meal stops this many hours before surgery. An instruction given at the preop visit for a planned case, not a record of the last intake",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = a light meal was not assigned",
    derivationRule: "ASA 2017 / ESAIC 2011 minimum 6 h, or the hospital's own minimum set in Status, is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "adultFasting",
    versionIntroduced: "4.15.0",
  },
  {
    name: "adultNpoFattyMealHours",
    exportName: "observation.value_as_number (LOSPOR:ADULT_NPO_FATTY_MEAL_HOURS)",
    meaning: "Nil-by-mouth assignment for an adult: fried or fatty food stops this many hours before surgery. An instruction given at the preop visit for a planned case, not a record of the last intake",
    unit: "h",
    type: "float",
    allowedValues: "0–24",
    missingnessRule: "No row = fried or fatty food was not assigned",
    derivationRule: "ASA 2017 / ESAIC 2011 minimum 8 h, or the hospital's own minimum set in Status, is offered as the starting assignment; the anaesthetist may assign longer or shorter",
    sourceTable: "PreoperativeAssessment", sourceColumn: "adultFasting",
    versionIntroduced: "4.15.0",
  },
  {
    name: "lastOralIntake",
    exportName: "observation.observation_datetime (LOSPOR:LAST_ORAL_INTAKE, concept LOINC 67517-3 Last oral intake; value_as_string = the kind)",
    meaning: "An emergency's last intake of each kind (clear fluids, milk, food...), either population, recorded instead of a fasting order. A value of UNKNOWN with the answer concept LA4489-6 Unknown means nobody knew",
    type: "datetime",
    allowedValues: "CLEAR_FLUIDS, BREAST_MILK, INFANT_FORMULA_UNDER_1_YEAR, SOLID_FOOD_OR_COW_MILK, NON_HUMAN_MILK, LIGHT_MEAL, FATTY_MEAL, UNKNOWN",
    missingnessRule: "No row = not an emergency, or that kind of intake was not recorded",
    derivationRule: "Entered as a clock time and stored as the latest such moment not after the entry",
    sourceTable: "PreoperativeAssessment", sourceColumn: "fastingIntake",
    versionIntroduced: "4.15.0",
  },

  {
    name: "clinicalRulesVersion",
    // 4.12.0: software provenance, kept in LOSPOR's own audit; no longer a patient row in OMOP.
    exportName: "(not exported)",
    exported: false,
    meaning: "Version of the clinical ruleset snapshot the case was documented against, which fixes the doses the chart was suggesting at the time",
    type: "string",
    missingnessRule: "Never present in the OMOP export since 4.12.0; it stays in LOSPOR's own event audit",
    sourceTable: "Case", sourceColumn: "clinicalRulesVersion",
    versionIntroduced: "4.0.0",
  },
  {
    name: "painScoreNRS",
    exportName: "measurement.value_as_number (LOINC:72514-3)",
    meaning: "Numeric Rating Scale pain score at PACU discharge, as LOINC "
      + "43055141 (Pain severity - 0-10 verbal numeric rating [Score] - "
      + "Reported). Previously exported at concept 0 with a note that no "
      + "reviewed mapping existed, which was true of the vocabulary bundle "
      + "shipping at the time; the concept is standard and Measurement-domain, "
      + "so the row moved out of observation. pediatricPainScore.NRS carries "
      + "the same concept -- it is the same scale.",
    type: "integer",
    allowedValues: "0–10",
    missingnessRule: "NULL = not assessed",
    sourceTable: "PostoperativeRecord", sourceColumn: "painScoreNRS",
    versionIntroduced: "3.0.0",
  },
  {
    name: "ponv",
    exportName: "condition_occurrence.condition_concept_id (LOSPOR:PONV)",
    meaning: "Post-operative nausea and vomiting present in PACU, as SNOMED "
      + "4032472 (Postoperative nausea and vomiting). Moved from an "
      + "observation into condition_occurrence: this is a condition that "
      + "occurred, not an observation about one, the same domain routing "
      + "already used for comorbidities and diagnoses.",
    type: "boolean",
    missingnessRule: "No row = not recorded or not present -- only a positive finding is exported, the same rule as every other 'recorded only when present' field",
    sourceTable: "PostoperativeRecord", sourceColumn: "ponv",
    versionIntroduced: "3.0.0",
  },
  {
    name: "disposition",
    exportName: "observation.observation_concept_id (LOSPOR:DISPOSITION)",
    meaning: "Patient destination after PACU: WARD codes to SNOMED 4142136 "
      + "(Discharge to ward), ICU to 4138933 (Admission to intensive care "
      + "unit). Each is its own fact rather than an answer to one shared "
      + "question concept -- the two are different SNOMED concepts with "
      + "nothing standard linking them the way Yes/No links an answer to a "
      + "question. PACU codes to 4302267 (Postanesthesia care): the patient stays "
      + "in recovery. DECEASED codes to 4306655 (Death); the death itself is in "
      + "the DEATH table.",
    type: "enum",
    allowedValues: "'WARD'|'PACU'|'ICU'|'DECEASED'",
    missingnessRule: "NULL = not recorded",
    sourceTable: "PostoperativeRecord", sourceColumn: "disposition",
    versionIntroduced: "3.0.0",
  },
  {
    name: "recoveryBpSystolic",
    exportName: "measurement.value_as_number (POSTOP_LOINC:8480-6)",
    meaning: "Systolic BP at PACU exit",
    unit: "mmHg",
    type: "integer",
    allowedValues: "10–300",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained. Blank with an empty value_as_concept_id = nobody recorded it. The recovery-room flags work exactly as the preoperative ones do, and the same warning applies: pooling the two drops the patients who were hardest to measure",
    sourceTable: "PostoperativeRecord", sourceColumn: "recoveryBpSystolic",
    versionIntroduced: "3.0.0",
  },
  {
    name: "recoveryBpDiastolic",
    exportName: "measurement.value_as_number (POSTOP_LOINC:8462-4)",
    meaning: "Diastolic BP at PACU exit",
    unit: "mmHg",
    type: "integer",
    allowedValues: "5–200",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained. Blank with an empty value_as_concept_id = nobody recorded it. The recovery-room flags work exactly as the preoperative ones do, and the same warning applies: pooling the two drops the patients who were hardest to measure",
    sourceTable: "PostoperativeRecord", sourceColumn: "recoveryBpDiastolic",
    versionIntroduced: "3.0.0",
  },
  {
    name: "recoveryHeartRate",
    exportName: "measurement.value_as_number (POSTOP_LOINC:8867-4)",
    meaning: "Heart rate at PACU exit",
    unit: "bpm",
    type: "integer",
    allowedValues: "10–350",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained. Blank with an empty value_as_concept_id = nobody recorded it. The recovery-room flags work exactly as the preoperative ones do, and the same warning applies: pooling the two drops the patients who were hardest to measure",
    sourceTable: "PostoperativeRecord", sourceColumn: "recoveryHeartRate",
    versionIntroduced: "3.0.0",
  },
  {
    name: "recoverySpO2",
    exportName: "measurement.value_as_number (POSTOP_LOINC:59408-5)",
    meaning: "SpO2 at PACU exit",
    unit: "%",
    type: "integer",
    allowedValues: "0–100",
    missingnessRule: "Blank with value_as_concept_id 618772 = the reading was attempted and could not be obtained. Blank with an empty value_as_concept_id = nobody recorded it. The recovery-room flags work exactly as the preoperative ones do, and the same warning applies: pooling the two drops the patients who were hardest to measure",
    sourceTable: "PostoperativeRecord", sourceColumn: "recoverySpO2",
    versionIntroduced: "3.0.0",
  },
  // ── Coded rows (condition, procedure, drug, measurement) ──────────────────────
  {
    name: "diagnosis.standardConceptId",
    exportName: "condition_occurrence.condition_concept_id",
    meaning: "OMOP standard concept ID for the diagnosis (SNOMED preferred). When OMOP decomposes the ICD-10 code into several concepts (E11.2: type 2 diabetes, and a kidney disorder due to it), the diagnosis exports one condition_occurrence row per concept, all with the same condition_source_value; PreopDiagnosis.standardConceptIds holds them and standardConceptId is null",
    unit: "OMOP concept_id",
    type: "concept_id",
    missingnessRule: "0 = no confident OMOP mapping; source vocabulary row preserved",
    sourceTable: "PreopDiagnosis", sourceColumn: "standardConceptId",
    versionIntroduced: "3.0.0",
  },
  {
    name: "procedure.standardConceptId",
    exportName: "observation.value_as_concept_id (Planned procedure) + procedure_occurrence.procedure_concept_id once started",
    meaning: "OMOP standard concept ID for the planned procedure: the value of the plan observation, and the concept of the operation performed once the timeline shows it started",
    unit: "OMOP concept_id",
    type: "concept_id",
    missingnessRule: "0 = no confident OMOP mapping; source vocabulary row preserved",
    sourceTable: "PreopProcedure", sourceColumn: "standardConceptId",
    versionIntroduced: "3.0.0",
  },
  {
    name: "lab.loincCode",
    exportName: "measurement.measurement_concept_id (via LOINC→OMOP map)",
    meaning: "LOINC code for the laboratory test",
    unit: "LOINC",
    type: "string",
    missingnessRule: "NULL = no LOINC mapping available for this test",
    sourceTable: "LabResult", sourceColumn: "loincCode",
    versionIntroduced: "3.0.0",
  },
  {
    name: "lab.valueNum",
    exportName: "measurement.value_as_number",
    meaning: "Numeric result of the laboratory test",
    type: "float",
    missingnessRule: "NULL = non-numeric result or not recorded",
    sourceTable: "LabResult", sourceColumn: "valueNum",
    versionIntroduced: "3.0.0",
  },
  {
    name: "lab.unitCanon",
    exportName: "measurement.unit_source_value",
    meaning: "Canonical unit for the lab result",
    type: "string",
    missingnessRule: "NULL = unit not available",
    sourceTable: "LabResult", sourceColumn: "unitCanon",
    versionIntroduced: "3.0.0",
  },
  // ── Added in 4.14.0: things the export already carried or now carries, that the dictionary was silent about ──
  {
    name: "person_source_value",
    exportName: "person.person_source_value / visit_occurrence.visit_source_value",
    meaning: "The case's pseudonymous research identifier, written RC-<id>. It identifies the case within an export and across exports from the same hospital. It is not the hospital's own case code, which never leaves the hospital",
    type: "string",
    missingnessRule: "Always present",
    sourceTable: "Case", sourceColumn: "researchId",
    versionIntroduced: "4.14.0",
  },
  {
    name: "case.cancelled",
    exportName: "observation.observation_source_value = LOSPOR:PROCEDURE_CANCELLED, observation_concept_id 35622708 (SNOMED, operative procedure canceled before anaesthesia start time)",
    meaning: "The case was cancelled before the anaesthetic began. Dated by the day it was cancelled, or the day it was created if no cancellation time was kept. The planned operation is still exported as a plan; no operation is exported as performed. Exported since 10.0.0",
    type: "datetime",
    missingnessRule: "No row = the case was not cancelled. A cancelled case carries this row; there is no 'unknown'",
    derivationRule: "Case status CANCELLED; the date is cancelledAt, else createdAt. A case is cancelled only before its anaesthesia start is set",
    sourceTable: "Case", sourceColumn: "status / cancelledAt",
    versionIntroduced: "4.14.0",
  },
  {
    name: "case.cancellationReason",
    exportName: "observation.observation_source_value = LOSPOR:CANCELLATION_REASON:<code>, observation_concept_id 4306654 (SNOMED, reason for procedure cancelation), value_as_string",
    meaning: "The coded reason the case was cancelled, as its English label in value_as_string. The free-text note the clinician may have added never leaves the hospital",
    type: "string",
    allowedValues: "The codes of the cancellation reasons in the clinical core (CANCELLATION_REASONS)",
    missingnessRule: "No row = the case was not cancelled, or was cancelled without a coded reason",
    sourceTable: "Case", sourceColumn: "cancellationReason",
    versionIntroduced: "4.14.0",
  },
  {
    name: "preop.plannedAnaesthesia",
    exportName: "observation.observation_source_value = LOSPOR:PLANNED_ANAESTHESIA:<kind>:<code> (Planned procedure 4226140), value_as_concept_id",
    meaning: "The anaesthesia the anaesthetist planned at the preoperative visit, one row per planned item: a technique (general, spinal, epidural, a nerve block with its details), an airway device, an airway instrument, a vascular line (by site), and whether ventilation after the operation is planned. A plan, not an action: what was done is in procedure_occurrence and device_exposure. Each item has the same concept as its performed counterpart, so planned and performed can be compared. Exported from 10.10.0",
    type: "concept_id",
    allowedValues: "<kind> is TECHNIQUE, AIRWAY_DEVICE, AIRWAY_TOOL, VASCULAR_ACCESS or POSTOP_VENTILATION; <code> is the menu code, for example SPINAL, LMA, VIDEO_LARY, ART_RADIAL, or YES for ventilation",
    missingnessRule: "No row = nothing was planned, or the preoperative plan was not filled in. It cannot tell the two apart. A menu code with no concept of its own has value_as_concept_id 0",
    derivationRule: "A hospital's own option typed as free text leaves as the bare code OTHER with value_as_concept_id 0. A line's size, depth and typed site label never leave. Ventilation after the operation uses SNOMED 40617009 (Artificial ventilation), 4230167",
    sourceTable: "PreoperativeAssessment", sourceColumn: "plannedAnaesthesia",
    versionIntroduced: "4.14.0",
  },
  {
    name: "postop.performedProcedures",
    exportName: "procedure_occurrence.procedure_concept_id (the operation performed)",
    meaning: "The operation that was actually performed, as the coded rows recorded after the operation. It replaces the plan as the operation's procedure_occurrence row; the plan stays an observation (see preop.proceduresJson). Dated by the operation's start on the timeline, else the start of the anaesthetic. Exported since 10.0.0",
    type: "concept_id",
    missingnessRule: "No row = no performed procedure was recorded, the case was cancelled, or neither an operation start nor an anaesthesia start exists to date it. Then the plan is all the record shows",
    derivationRule: "One row per performed procedure. procedure_concept_id is standardConceptId (0 = no confident mapping); procedure_source_value is the source vocabulary and code, else the group or description",
    sourceTable: "PerformedProcedure", sourceColumn: "group / description / sourceVocabulary / sourceCode / standardConceptId",
    versionIntroduced: "4.14.0",
  },
]

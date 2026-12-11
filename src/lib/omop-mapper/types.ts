/**
 * OMOP export shapes, split out of omop-mapper.ts: the bundle the mapper
 * produces, its per-table row shapes, the case shape it reads, and the
 * export-run context passed in from the caller. Grouped together because
 * they change as a set -- adding a column means touching the row type here
 * and the bundle's table array, together.
 */

export interface OmopBundle {
  metadata: {
    export_id: string
    omop_cdm_version: string
    generated_at: string
    generated_by_user_id: string
    generated_by_role: string
    source: string
    source_version: string
    schema_version: string
    concept_map_version: string
    data_dictionary_version: string
    case_status_filter: string[]
    date_range: { from: string; to: string } | null
    matching_case_count: number
    exported_case_count: number
    complete: boolean
    included_case_count: number
    excluded_case_count: number
    app_git_commit: string
    forced_override: boolean
    case_count: number
    mapping_summary: {
      mapped_rows: number
      /** Of mapped_rows, how many a human reviewed and signed off. */
      manually_curated_rows: number
      /** Candidates considered and rejected. Not part of the unmapped backlog. */
      rejected_rows: number
      source_only_rows: number
      unmapped_rows: number
    }
    table_counts: Record<string, number>
    quality_warnings: ExportQualityWarning[]
    data_quality_status: "PASS" | "WARNING" | "FAIL"
    deidentification: {
      mode: string
      person_id_strategy: string
      direct_patient_identifiers_stored: boolean
      event_timestamp_precision: string
      residual_linkage_risks: string[]
    }
    note: string
  }
  // PERSON is the root of the OMOP model — every clinical row references it,
  // and OBSERVATION_PERIOD is what OHDSI tooling (ATLAS, ACHILLES) uses to
  // decide when a person was under observation. Without both, the bundle is
  // OMOP-shaped but not loadable.
  // A dimension rather than a clinical event: one row per place, referenced by
  // VISIT_OCCURRENCE. The institution used to be written onto every visit as
  // free text, in a column no OHDSI tool reads.
  care_site: OmopCareSite[]
  person: OmopPerson[]
  observation_period: OmopObservationPeriod[]
  visit_occurrence: OmopVisit[]
  condition_occurrence: OmopCondition[]
  drug_exposure: OmopDrug[]
  measurement: OmopMeasurement[]
  procedure_occurrence: OmopProcedure[]
  device_exposure: OmopDevice[]
  observation: OmopObservation[]
  /** A death in theatre (10.2.0), from the Death event. */
  death: OmopDeath[]
}

/** OMOP CDM v5.4 DEATH: one row per person who died, here only in theatre. */
export interface OmopDeath {
  person_id: number
  death_date: string
  death_datetime: string | null
  death_type_concept_id: number
  cause_concept_id: number
  cause_source_value: string | null
  cause_source_concept_id: number
}

/**
 * A device placed in the patient.
 *
 * The airway devices had exact Device-domain concepts and nowhere to put them:
 * this export produced nine tables and none of them was the one the CDM
 * reserves for exactly this. Emitting an endotracheal tube as an observation
 * would have put a Device-domain concept in an Observation column, which is
 * the violation the OHDSI data-quality checks exist to catch, so they stayed
 * at concept 0 instead -- correct, and useless to anyone searching for them.
 *
 * Separate from the airway *act* in PROCEDURE_OCCURRENCE, which is deliberate
 * and not duplication: placing a tube is something done to the patient, and
 * the tube itself is a thing that was in them. A cohort of "patients
 * intubated" wants the procedure; a cohort of "cases where a videolaryngoscope
 * was used" wants the device.
 */
export interface OmopDevice {
  device_exposure_id: number
  person_id: number
  device_concept_id: number
  device_exposure_start_date: string | null
  device_exposure_end_date: string | null
  device_type_concept_id: number
  /** How much was given -- a blood unit's volume. Null for an airway device. */
  quantity: number | null
  device_source_value: string | null
  visit_occurrence_id: number
  unit_concept_id: number | null
  unit_source_value: string | null
  suggestion_source_value?: string | null
  /** 2.9.0: when the device went in and came out; null where only the day is known. */
  device_exposure_start_datetime?: string | null
  device_exposure_end_datetime?: string | null
}

export interface OmopCareSite {
  care_site_id: number
  care_site_name: string | null
  place_of_service_concept_id: number
  care_site_source_value: string | null
}

export interface OmopPerson {
  person_id: number
  gender_concept_id: number
  year_of_birth: number | null
  month_of_birth: null
  day_of_birth: null
  birth_datetime: null
  race_concept_id: number
  ethnicity_concept_id: number
  person_source_value: string | null
  gender_source_value: string | null
}

export interface OmopObservationPeriod {
  observation_period_id: number
  person_id: number
  observation_period_start_date: string | null
  observation_period_end_date: string | null
  period_type_concept_id: number
}

export type ExportQualityWarning = {
  code: string
  severity: "info" | "warning" | "error"
  message: string
  count?: number
}

export interface OmopVisit {
  visit_occurrence_id: number
  person_id: number
  visit_concept_id: number
  visit_start_date: string | null
  visit_start_datetime: string | null
  visit_end_date: string | null
  visit_end_datetime: string | null
  visit_type_concept_id: number
  visit_source_value: string | null
  care_site_id: number | null
  care_site_source_value: string | null
}

export interface OmopCondition {
  condition_occurrence_id: number
  person_id: number
  condition_concept_id: number
  condition_start_date: string | null
  /**
   * 10.1.0: a complication with its time, and the end of an episode logged
   * from the vitals questions. Null (blank) on a diagnosis or a postop
   * finding, which carry a date only.
   */
  condition_start_datetime: string | null
  condition_end_date: string | null
  condition_end_datetime: string | null
  condition_type_concept_id: number
  condition_source_value: string | null
  visit_occurrence_id: number
  /**
   * The suggestion the entry was made from (10.2.0): the rule, e.g.
   * "card:Hypotension:ephedrine". Empty for everything charted by hand, so a
   * non-empty value is the "from suggestion" flag research asked for.
   */
  suggestion_source_value?: string | null
}

export interface OmopDrug {
  drug_exposure_id: number
  person_id: number
  drug_concept_id: number
  drug_exposure_start_date: string | null
  /** The moment, in the theatre's clock with its offset (10.2.0). Null for a drug known by its day only: a premedication, an order, a home medicine. */
  drug_exposure_start_datetime: string | null
  // Null means genuinely open — an administration still running when the case
  // ended — not "unknown". A single-shot drug has no interval and is null too.
  drug_exposure_end_date: string | null
  /** When a continuous administration stopped, as a moment (10.2.0); null as for the end date. */
  drug_exposure_end_datetime: string | null
  drug_type_concept_id: number
  drug_source_value: string | null
  // A concept id, per the CDM: an integer or nothing. Source vocabulary text
  // belongs in drug_source_value. This column held strings like "ATC:N01AH01",
  // which a loader must either reject or silently coerce away.
  drug_source_concept_id: number | null
  dose_value: number | null
  dose_unit_source_value: string | null
  /** The standard route concept (10.2.0), 0 when the route is not one LOSPOR knows; the route as written is route_source_value. */
  route_concept_id: number
  route_source_value: string | null
  visit_occurrence_id: number
  /**
   * The suggestion the entry was made from (10.2.0): the rule, e.g.
   * "card:Hypotension:ephedrine". Empty for everything charted by hand, so a
   * non-empty value is the "from suggestion" flag research asked for.
   */
  suggestion_source_value?: string | null
}

export interface OmopMeasurement {
  measurement_id: number
  person_id: number
  measurement_concept_id: number
  measurement_date: string | null
  measurement_datetime: string | null
  measurement_type_concept_id: number
  value_as_number: number | null
  /**
   * The coded answer, for results that are not a quantity: a graded scale, or
   * a measurement that was attempted and could not be obtained. Null whenever
   * value_as_number carries the result instead.
   */
  value_as_concept_id: number | null
  unit_concept_id: number
  unit_source_value: string | null
  measurement_source_value: string | null
  /** The value as the source reported it, including qualitative results. */
  value_source_value: string | null
  /** The reference range this result was judged against, where the lab gave one. */
  range_low: number | null
  range_high: number | null
  visit_occurrence_id: number
  /**
   * The suggestion the entry was made from (10.2.0): the rule, e.g.
   * "card:Hypotension:ephedrine". Empty for everything charted by hand, so a
   * non-empty value is the "from suggestion" flag research asked for.
   */
  suggestion_source_value?: string | null
}

export interface OmopProcedure {
  procedure_occurrence_id: number
  person_id: number
  procedure_concept_id: number
  procedure_date: string | null
  // Optional: most procedures here are known only to the day (the case's own
  // start date). A few are also witnessed as a precise intraop timeline
  // event -- when one exists, it refines this row's time rather than adding
  // a second, duplicate row for the same procedure.
  procedure_datetime?: string | null
  procedure_type_concept_id: number
  /**
   * A qualifier on the operation, not a second operation.
   *
   * Urgency is the case this exists for. "Emergency procedure" (4158569) is the
   * closest concept to what the form asks, but emitted as its own
   * procedure_occurrence row it would make one appendectomy count as two
   * procedures and put an extra hit into any cohort defined over a procedure
   * concept set. The CDM's answer is this column: the operation stays one row,
   * and how it was performed hangs off it.
   */
  modifier_concept_id: number
  modifier_source_value: string | null
  procedure_source_value: string | null
  visit_occurrence_id: number
  /**
   * The suggestion the entry was made from (10.2.0): the rule, e.g.
   * "card:Hypotension:ephedrine". Empty for everything charted by hand, so a
   * non-empty value is the "from suggestion" flag research asked for.
   */
  suggestion_source_value?: string | null
  /** 2.9.0: when a procedure that lasts ended (monitoring runs the whole anaesthesia). */
  procedure_end_date?: string | null
  procedure_end_datetime?: string | null
}

/**
 * One row of the LabResult mirror, as the export reads it.
 *
 * Shared by the preoperative snapshot and the intraoperative draws: the two
 * are the same clinical object and go through the same emission path, so a
 * single shape keeps them from drifting.
 */
export interface OmopLabRow {
  test: string
  valueNum: number | null
  value: string | null
  unit?: string | null
  unitCanon: string | null
  loincCode: string | null
  sourceVocabulary?: string | null
  sourceCode?: string | null
  abnormalFlag: string | null
  /**
   * When the specimen was drawn. Carried by LabResult all along and thrown
   * away here until intraoperative labs existed: every lab row was stamped
   * with the preoperative vitals date instead, so a result drawn three days
   * before surgery and one drawn during it were indistinguishable in the
   * export.
   */
  takenAt?: Date | string | null
  referenceLow?: number | null
  referenceHigh?: number | null
  standardConceptId?: number | null
  mappingStatus?: string
}

export interface OmopObservation {
  observation_id: number
  person_id: number
  observation_concept_id: number
  observation_date: string | null
  observation_type_concept_id: number
  // OMOP puts a numeric observation in value_as_number and a textual one in
  // value_as_string. Everything used to go through value_as_string, which made
  // every score in the export a string: a researcher could not average an
  // Aldrete total or threshold an RCRI without casting it back, and the
  // dictionary documented 26 of them as living in a column the row did not
  // have. Numbers are now written to both — the number so it can be used as
  // one, the string so nothing already reading value_as_string breaks.
  value_as_number: number | null
  value_as_string: string | null
  /**
   * The answer as a concept, where the answer is one the vocabulary can state.
   *
   * A clinical yes/no lives here as SNOMED Yes (4188539) or No (4188540), which
   * no tool can read out of the string "true". The alternative was a value
   * concept per question — "Never smoked" for a false smoking flag — and that
   * asserts more than the form asked: a boolean that means "not currently
   * smoking" covers the never-smoker and the ex-smoker alike, and calling both
   * "never" is wrong for one of them.
   *
   * 0 where there is no coded answer, which is every free-text and numeric
   * observation.
   */
  value_as_concept_id: number
  /** A modifier of the fact, e.g. a planned operation's urgency. Standard OMOP columns; absent on most rows. */
  qualifier_concept_id: number
  qualifier_source_value: string | null
  /** The unit of value_as_number: hours before surgery on a medication instruction. */
  unit_concept_id: number
  unit_source_value: string | null
  observation_source_value: string | null
  visit_occurrence_id: number
  /**
   * The suggestion the entry was made from (10.2.0): the rule, e.g.
   * "card:Hypotension:ephedrine". Empty for everything charted by hand, so a
   * non-empty value is the "from suggestion" flag research asked for.
   */
  suggestion_source_value?: string | null
  /** 2.9.0: the moment of an observation that has one; null for a fact about the whole case. */
  observation_datetime?: string | null
}

export type CaseRow = {
  id: string
  /** Dedicated opaque research identifier; never substitute caseCode here. */
  researchId: string
  createdAt: Date
  status: string
  /** A cancelled procedure (10.0.0). */
  cancelledAt?: Date | null
  cancellationReason?: string | null
  clinicalMode?: "ADULT" | "PEDIATRIC"
  clinicalRulesVersion?: string | null
  institutionId?: string | null
  user?: { institution?: { name: string | null } | null } | null
  events?: {
    type: string
    timestamp: Date
    label: string | null
    value: string | null
    unit: string | null
    rate?: string | null
    concentration?: string | null
    concentrationValue?: number | null
    concentrationUnit?: string | null
    formulation?: string | null
    calculationBasis?: string | null
    calculationWeightKg?: number | null
    calculationMethod?: string | null
    clinicalRuleKey?: string | null
    clinicalRuleVersion?: string | null
    clinicalRuleSourceIds?: unknown
    clinicalPresetId?: string | null
    clinicalPresetVersion?: number | null
    clinicalPresetScope?: string | null
    volume?: string | null
    fluidCategory?: string | null
    agentPercent?: number | null
    fgfLitersPerMin?: number | null
    carrierGas?: string | null
    fio2Percent?: number | null
    fiAirPercent?: number | null
    fiN2OPercent?: number | null
    systolic?: number | null
    diastolic?: number | null
    heartRate?: number | null
    spO2?: number | null
    etco2?: number | null
    temp?: number | null
    bis?: number | null
    tofRatio?: number | null
    cvp?: number | null
    ibpSystolic?: number | null
    ibpDiastolic?: number | null
    ibpMap?: number | null
    nibpMap?: number | null
    atcCode: string | null
    drugId: string | null
    standardConceptId?: number | null
    mappingStatus?: string
    // Pairing keys: an infusion's start and stop share infId, a fluid's share
    // fluidId. Volatile agents have no key — only one runs at a time, so a stop
    // closes whichever is open, which is how the intraop engine reads them too.
    infId?: string | null
    fluidId?: string | null
    inn?: string | null
    drugRoute?: string | null
    metadataJson: unknown
  }[]
  selections?: {
    section: string
    category: string
    value: string
    ordinal: number
    sourceVocabulary?: string | null
    sourceCode?: string | null
    standardConceptId?: number | null
    mappingStatus?: string
  }[]
  complications?: {
    section: string
    label: string
    note: string | null
    timestamp: Date | null
    /** The end of an episode from the vitals questions (10.1.0); null for a moment or an old text item. */
    endTimestamp?: Date | null
    source: string | null
    /** The suggestion it was logged from (10.2.0). */
    suggestion?: string | null
    ordinal: number
    sourceVocabulary?: string | null
    sourceCode?: string | null
    standardConceptId?: number | null
    mappingStatus?: string
  }[]
  preop?: {
    ageYears: number | null
    ageValue?: number | null
    ageUnit?: "DAYS" | "MONTHS" | "YEARS" | null
    ageApproxDays?: number | null
    bodySurfaceAreaM2?: number | null
    pediatricFasting?: unknown
    adultFasting?: unknown
    fastingIntake?: unknown
    fastingIntakeUnknown?: boolean | null
    aspirationRiskFactors?: unknown
    sex: string
    heightCm: number | null
    weightKg: number | null
    bpSystolic: number | null
    bpDiastolic: number | null
    heartRate: number | null
    spO2: number | null
    temperature: number | null
    respiratoryRate: number | null
    diagnosis: string
    diagnosesJson: unknown
    plannedProcedure: string
    proceduresJson: unknown
    /** The planned procedure is not yet known (10.0.0). */
    procedureUndetermined?: boolean
    /** The anaesthesia planned at the preop visit (10.10.0): techniques, airway, lines, ventilation after the operation. */
    plannedAnaesthesia?: unknown
    comorbidities: unknown
    asaScore: string | null
    emergencySurgery: boolean
    highRiskSurgery: boolean
    allergies: boolean | null
    allergyDetails: string | null
    smoking: boolean | null
    substanceAbuse: boolean | null
    currentMedications: string | null
    rcriScore: number | null
    apfelScore: number | null
    stopBangScore: number | null
    /**
     * The factors behind each risk score.
     *
     * The totals exported and the factors did not, for every score alike --
     * RCRI, Apfel, STOP-BANG and POVOC. A researcher could see an RCRI of 3
     * and never which three, which is the wrong half to keep: for validating
     * or recalibrating a risk model the factors are the data and the total is
     * the derivation.
     *
     * All nullable, so false is an answer and null is nobody having asked.
     */
    rcriIschemicHeart?: boolean | null
    rcriCHF?: boolean | null
    rcriCVD?: boolean | null
    rcriInsulinDM?: boolean | null
    rcriCreatinine?: boolean | null
    apfelPONVHistory?: boolean | null
    apfelPostopOpioids?: boolean | null
    stopbangSnoring?: boolean | null
    stopbangTired?: boolean | null
    stopbangObserved?: boolean | null
    stopbangBP?: boolean | null
    stopbangNeck?: boolean | null
    povocSurgeryAtLeast30Minutes?: boolean | null
    povocAgeAtLeast3Years?: boolean | null
    povocStrabismusSurgery?: boolean | null
    povocHistory?: boolean | null
    povocScore?: number | null
    povocRiskPercent?: number | null
    coldsScore?: number | null
    coldsApplicable?: boolean | null
    coldsCurrentSymptoms?: string | null
    coldsOnset?: string | null
    coldsLungDisease?: string | null
    coldsAirwayDevice?: string | null
    coldsSurgery?: string | null
    difficultAirwayHistory: boolean | null
    mallampati: string | null
    // Attempted-but-not-obtained. One flag can qualify several readings: the
    // blood-pressure flag covers systolic and diastolic, the airway flag covers
    // the whole examination.
    bpUnobtainable?: boolean | null
    heartRateUnobtainable?: boolean | null
    spO2Unobtainable?: boolean | null
    temperatureUnobtainable?: boolean | null
    respiratoryRateUnobtainable?: boolean | null
    airwayUnobtainable?: boolean | null
    // Clinical detail the export used to read and discard.
    bmi?: number | null
    bloodType?: string | null
    rhFactor?: string | null
    gutaScore?: number | null
    latexAllergy?: boolean | null
    familyAnesthesiaProblems?: boolean | null
    familyAnesthesiaDetails?: string | null
    dentalProsthetics?: boolean | null
    looseTeeth?: boolean | null
    heartArrhythmia?: boolean | null
    mouthOpeningCm?: number | null
    thyromental?: number | null
    neckMobility?: string | null
    upperLipBiteTest?: string | null
    retrognathia?: boolean | null
    prominentIncisors?: boolean | null
    facialHair?: boolean | null
    difficultAirwayNotes?: string | null
    anticipatedDifficultAirway?: boolean | null
    malignantHyperthermiaHistory?: boolean | null
    unexplainedAnaesthesiaComplications?: boolean | null
    labResults: unknown
    labRows?: OmopLabRow[]
    diagnoses?: {
      code: string | null
      label: string
      labelEn: string | null
      labelBg: string | null
      sourceVocabulary?: string | null
      sourceCode?: string | null
      standardConceptId?: number | null
      standardConceptIds?: number[]
      mappingStatus?: string
      ordinal: number
    }[]
    procedureRows?: {
      code: string | null
      group: string | null
      domain: string | null
      description: string | null
      sourceVocabulary?: string | null
      sourceCode?: string | null
      standardConceptId?: number | null
      mappingStatus?: string
      ordinal: number
    }[]
    comorbidityRows?: {
      label: string
      labelEn: string | null
      labelBg: string | null
      code: string | null
      icd10Code: string | null
      sourceVocabulary?: string | null
      sourceCode?: string | null
      standardConceptId?: number | null
      standardConceptIds?: number[]
      mappingStatus?: string
      ordinal: number
    }[]
    medications?: {
      kind: string
      nameRaw: string
      inn: string | null
      atcCode: string | null
      dose: string | null
      route: string | null
      sourceVocabulary?: string | null
      sourceCode?: string | null
      standardConceptId?: number | null
      standardConceptIds?: number[]
      mappingStatus?: string
      ordinal: number
    }[]
    assessmentAnswers?: {
      state: string
      optionKey?: string | null
      valueText?: string | null
      valueNumber?: number | null
      profileVersion: number
      source: string
      provenance?: unknown
      question: {
        stableKey: string
        omopDomain?: string | null
        omopConceptId?: number | null
        omopSourceCode?: string | null
      }
      option?: { omopConceptId?: number | null } | null
    }[]
    /** Active orders only; a cancelled order was not left for the ward. */
    wardOrders?: {
      optionKey: string
      kind: string
      labelEn: string
      labelBg: string
      conceptId: number
      specialtyKey: string | null
      specialtyLabelEn: string | null
      specialtyLabelBg: string | null
      labTest: string | null
      labLoinc: string | null
      labConceptId: number | null
      createdAt: Date
    }[]
    medicationInstructions?: {
      optionKey: string
      conceptId: number
      medicationLabel: string
      medicationInn: string | null
      medicationAtc: string | null
      hoursBefore: number | null
      createdAt: Date
    }[]
    /** Active premedication orders only. */
    premedicationOrders?: {
      phase: string
      entry: string
      atcCode: string | null
      dose: number | null
      unit: string | null
      route: string | null
      conceptId: number | null
      createdAt: Date
    }[]
  } | null
  intraop?: {
    // Real instants when the record has them — the only form that can be placed
    // on a timeline or compared across sites.
    startedAt?: Date | null
    endedAt?: Date | null
    timezone?: string | null
    // Legacy bare wall clock, nullable: a case may not have started, and older
    // rows carry no zone so this cannot be resolved to a true instant.
    startTime: Date | null
    endTime: Date | null
    durationMinutes: number | null
    monthYear: string | null
    techniques: unknown
    keyEvents: unknown
    crystalloidsMl: number | null
    colloidsMl: number | null
    bloodMl: number | null
    infusionsMl?: number | null
    urineMl: number | null
    bloodLossMl: number | null
    complications: string | null
    premedicationEvening: string | null
    premedicationMorning: string | null
    airwayDevice: string | null
    // Airway management detail. `airwayDevices` is the current multi-device
    // list; `airwayDevice` is the older single value and both may be set.
    airwayDevices?: unknown
    /** Each airway device its own entry (10.2.0); empty on older cases. */
    airwayDeviceEntries?: unknown
    /** The side of a block or unilateral spinal, by technique code (10.2.0); empty on older cases. */
    techniqueSides?: unknown
    cormackLehane?: string | null
    airwayTools?: unknown
    fob?: boolean | null
    lmaSize?: number | null
    oralTubeSize?: number | null
    oralCuffed?: boolean | null
    nasalTubeSize?: number | null
    nasalCuffed?: boolean | null
    dltType?: string | null
    dltSide?: string | null
    dltSize?: number | null
    endobronchialSize?: number | null
    // Legacy shared size/cuff, written before the per-device columns existed.
    tubeSize?: number | null
    cuffed?: boolean | null
    ventilationModes?: unknown
    ippv?: boolean | null
    jetVentilation?: boolean | null
    /** Arrived with a tube somebody else placed; this team did not intubate. */
    presentsIntubated?: boolean | null
    /** No airway intervention at all -- regional or sedation. */
    airwayNotApplicable?: boolean | null
    peepCmH2O?: number | null
    vascularAccessRows?: {
      site: string | null
      siteLabel: string | null
      size: string | null
      sizeUnit: string | null
      depthCm: string | null
      lumens: string | null
      preexisting: boolean
      /** 10.2.0: a line that failed, and when; when it went in. */
      failed?: boolean
      failedAt?: Date | null
      insertedAt?: Date | null
      ordinal: number
      sourceVocabulary?: string | null
      sourceCode?: string | null
      standardConceptId?: number | null
      mappingStatus?: string
    }[]
    premedicationRows?: {
      phase: string
      nameRaw: string
      inn: string | null
      atcCode: string | null
      standardConceptId?: number | null
      mappingStatus?: string
      dose: string | null
      route: string | null
      ordinal: number
    }[]
    /** Laboratory draws taken during the case, each with its own `takenAt`. */
    labRows?: OmopLabRow[]
  } | null
  postop?: {
    /** The procedure done (10.0.0), coded. */
    performedProcedureRows?: {
      code: string | null
      group: string | null
      domain: string | null
      description: string | null
      sourceVocabulary?: string | null
      sourceCode?: string | null
      standardConceptId?: number | null
      mappingStatus?: string
      ordinal: number
    }[]
    aldreteActivity: number | null
    aldreteRespiration: number | null
    aldreteCirculation: number | null
    aldreteConsciousness: number | null
    aldreteSpO2: number | null
    aldreteTotal: number | null
    stewardConsciousness?: number | null
    stewardAirway?: number | null
    stewardMovement?: number | null
    stewardTotal?: number | null
    flaccFace?: number | null
    flaccLegs?: number | null
    flaccActivity?: number | null
    flaccCry?: number | null
    flaccConsolability?: number | null
    flaccTotal?: number | null
    fpsrScore?: number | null
    nipsFacialExpression?: number | null
    nipsCry?: number | null
    nipsBreathing?: number | null
    nipsArms?: number | null
    nipsLegs?: number | null
    nipsArousal?: number | null
    nipsTotal?: number | null
    paedEyeContact?: number | null
    paedPurposeful?: number | null
    paedAware?: number | null
    paedRestless?: number | null
    paedInconsolable?: number | null
    recoveryBpUnobtainable?: boolean | null
    recoveryHeartRateUnobtainable?: boolean | null
    recoverySpO2Unobtainable?: boolean | null
    recoveryTemperatureUnobtainable?: boolean | null
    recoveryBpSystolic: number | null
    recoveryBpDiastolic: number | null
    recoveryHeartRate: number | null
    recoverySpO2: number | null
    temperatureCelsius: number | null
    painScoreNRS: number | null
    pediatricPainScale?: "FLACC" | "FPS_R" | "NRS" | null
    pediatricPainScore?: number | null
    paedScore?: number | null
    ponv: boolean | null
    disposition: string | null
    complications: string | null
  } | null
  fieldStatuses?: {
    section: string
    fieldKey: string
    presence: string
  }[]
  // A case now holds one finalization per attestation, so presence is a count
  // rather than a single row. Declared required, unlike the optional `snapshot`
  // it replaces: that optionality is what let a rename pass the type checker
  // while quietly reporting every finalised case as missing its snapshot.
  finalizations: { id: string }[]
  updatedAt?: Date
  finalizedAt?: Date | null
}

export interface ExportContext {
  userId: string
  userRole: string
  statusFilter: string[]
  excludedCaseCount: number
  matchingCaseCount?: number
  complete?: boolean
  gitCommit: string
  forcedOverride: boolean
  exportId?: string
  generatedAt?: string
  rowIdStart?: number
}

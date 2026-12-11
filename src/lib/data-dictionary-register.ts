/**
 * Stored clinical columns that have no entry of their own in the data dictionary, and why.
 *
 * The dictionary (data-dictionary.ts) is the researcher's contract: every column the export
 * ships is described there. Silence about a stored column is the failure this register
 * prevents. A test (data-dictionary-coverage.test.ts) reads the database schema and fails when
 * a clinical column is in none of three places:
 *
 *   1. a dictionary entry whose sourceTable and sourceColumn name it;
 *   2. this register as "described-by": an existing entry already describes it, named here;
 *   3. this register as "not-exported": it never leaves the hospital, with the reason.
 *
 * A reason is a statement of fact about the export as it is today, and it was checked against
 * the export query (omop-export-source.ts) and the mapper when it was written (2026-12-01).
 * "PENDING REVIEW" marks a column nobody has yet decided about: the export does not carry it,
 * and no one has said that is right. Decide it, then move it to a dictionary entry or give it
 * a real reason.
 */
export type RegisterEntry =
  | { kind: "described-by"; entry: string; note?: string }
  | { kind: "not-exported"; reason: string }

const bookkeeping = (what: string): RegisterEntry => ({ kind: "not-exported", reason: `${what}. Not selected by the export query.` })
const described = (entry: string, note?: string): RegisterEntry => ({ kind: "described-by", entry, note })

export const DICTIONARY_REGISTER: Record<string, RegisterEntry> = {
  // ── Case ───────────────────────────────────────────────────────────────────
  "Case.caseCode": bookkeeping("An operational identifier, which by the schema's own rule must never cross the research boundary; the export identifies a case by its research id only"),
  "Case.notes": bookkeeping("Free text on the case. Free text never leaves the hospital"),
  "Case.operatingTheatreId": bookkeeping("Which theatre the case was booked in; organisational, not a clinical fact"),
  "Case.operatingTheatreName": bookkeeping("Which theatre the case was booked in; organisational, not a clinical fact"),
  "Case.plannedSurgeryDate": bookkeeping("The booked date; the exported dates come from the anaesthetic record"),
  "Case.cancelledById": bookkeeping("Who cancelled the case; a person, not a clinical fact"),
  "Case.cancellationNote": bookkeeping("Free text on the cancellation. Free text never leaves; the coded reason does (case.cancellationReason)"),
  "Case.statusBeforeCancel": bookkeeping("Workflow state kept so a cancellation can be undone"),
  "Case.awaitingReviewAt": bookkeeping("Anchors the countdown before a reviewed case closes by itself; workflow timing"),
  "Case.closeAttemptCount": bookkeeping("Retry backoff of the automatic closing; workflow bookkeeping"),
  "Case.closeNextAttemptAt": bookkeeping("Retry backoff of the automatic closing; workflow bookkeeping"),
  "Case.clientDraftId": bookkeeping("The identifier a phone gave a draft before the server knew it; sync bookkeeping"),
  "Case.clinicalRevision": bookkeeping("Edit counter used to detect conflicting edits"),
  "Case.eventRevision": bookkeeping("Edit counter used to detect conflicting edits"),
  "Case.relationalRevision": bookkeeping("Edit counter used to detect conflicting edits"),
  "Case.clinicalMode": { kind: "not-exported", reason: "Selected, then deliberately not exported (see omop-mapper.ts, \"Clinical mode is not exported\"). Adult or paediatric follows from the exported age" },
  "Case.finalizedAt": { kind: "not-exported", reason: "Read only to warn that a case was edited after finalisation; the date is not a column of the export" },

  // ── CaseEvent ──────────────────────────────────────────────────────────────
  "CaseEvent.logicalId": bookkeeping("The stable client id that the versions of one event share; sync bookkeeping"),
  "CaseEvent.source": bookkeeping("Which client wrote the event; provenance of the software, not a fact about the patient"),
  "CaseEvent.sourceVersion": bookkeeping("Version of the client that wrote the event; provenance of the software"),
  "CaseEvent.schemaVersion": bookkeeping("Format version of the event; provenance of the software"),
  "CaseEvent.idempotencyKey": bookkeeping("Key that makes a retried save harmless; sync bookkeeping"),
  "CaseEvent.madeAt": bookkeeping("When the change was made on the device, not when it arrived; decides which edit wins in a sync"),
  "CaseEvent.status": { kind: "not-exported", reason: "The export reads only events whose status is active; the status itself is not a column of the export" },
  "CaseEvent.mappingStatus": { kind: "not-exported", reason: "Counted into the batch's mapping summary (mapped, unmapped, rejected rows), not written per row" },

  // ── PreoperativeAssessment ─────────────────────────────────────────────────
  "PreoperativeAssessment.icdCode": bookkeeping("The older single diagnosis code; coded diagnoses export from the PreopDiagnosis rows (preop.diagnosesJson)"),
  "PreoperativeAssessment.cormackLehane": bookkeeping("The grade exports from the intraoperative record, where the laryngoscopy happens (airway grade, intraop)"),
  "PreoperativeAssessment.gutaScore": { kind: "not-exported", reason: "A stored, computed score selected but not read. The export derives the Gupta MICA risk from its stored inputs instead (LOSPOR:GUPTA_MICA_RISK_PERCENT); the predecessor LOSPOR:GUTA_SCORE was never filled in" },
  "PreoperativeAssessment.asaSuggestedScore": { kind: "not-exported", reason: "The ASA class the software suggested. Decided 2026-12-01 (maintainer): not for now. The class the clinician chose exports (asaScore); the suggestion is software output, not a clinical fact. It stays stored, so it can be added later for every case. Not selected by the export query" },
  "PreoperativeAssessment.asaSuggestionReasons": { kind: "not-exported", reason: "Why the software suggested that ASA class. Decided 2026-12-01 (maintainer): not for now, with the suggestion itself. Not selected by the export query" },
  "PreoperativeAssessment.asaSuggestionRulesVersion": { kind: "not-exported", reason: "The version of the rules behind the suggestion. Decided 2026-12-01 (maintainer): not for now, with the suggestion itself. Not selected by the export query" },
  "PreoperativeAssessment.syncRevision": bookkeeping("Edit counter used to detect conflicting edits"),
  "PreoperativeAssessment.bpUnobtainable": described("bpSystolic", "a reading that was attempted and could not be obtained is marked in value_as_concept_id of the measurement"),
  "PreoperativeAssessment.heartRateUnobtainable": described("heartRate"),
  "PreoperativeAssessment.spO2Unobtainable": described("spO2"),
  "PreoperativeAssessment.temperatureUnobtainable": described("temperature"),
  "PreoperativeAssessment.respiratoryRateUnobtainable": described("respiratoryRate"),
  "PreoperativeAssessment.fastingIntakeUnknown": described("lastOralIntake", "an unknown last intake is the row with value UNKNOWN and the answer concept LA4489-6"),
  "PreoperativeAssessment.airwayUnobtainable": described("mallampati", "an airway that could not be assessed carries the 'unobtainable' concept"),
  "PreoperativeAssessment.procedureUndetermined": described("preop.proceduresJson", "a plan that says the operation is not yet known exports as the planned-procedure observation with the broad 'Surgical procedure' concept"),

  // ── IntraoperativeRecord ───────────────────────────────────────────────────
  "IntraoperativeRecord.autoEndedAt": bookkeeping("When the software closed an abandoned chart; the end time that exports is endedAt"),
  "IntraoperativeRecord.equipmentPrepared": { kind: "not-exported", reason: "The equipment checklist the anaesthetist ticked before the case. Decided 2026-12-01 (maintainer): not exported; it says nothing about the patient. Shown in the apps; not selected by the export query" },
  "IntraoperativeRecord.volatileAgent": { kind: "not-exported", reason: "A single volatile-agent column that neither app has an input for any more: both only show it on a record that already has it (and on the printed record). New charts write the agent as agent_start events, which the export reads with concentration, start and stop. Not selected by the export query" },
  "IntraoperativeRecord.syncRevision": bookkeeping("Edit counter used to detect conflicting edits"),

  // ── PostoperativeRecord ────────────────────────────────────────────────────
  "PostoperativeRecord.performedProceduresJson": bookkeeping("The performed procedures as originally stored; superseded by the PerformedProcedure rows (postop.performedProcedures)"),
  "PostoperativeRecord.syncRevision": bookkeeping("Edit counter used to detect conflicting edits"),
  "PostoperativeRecord.recoveryBpUnobtainable": described("recoveryBpSystolic"),
  "PostoperativeRecord.recoveryHeartRateUnobtainable": described("recoveryHeartRate"),
  "PostoperativeRecord.recoverySpO2Unobtainable": described("recoverySpO2"),
  "PostoperativeRecord.recoveryTemperatureUnobtainable": described("recoveryTemperature"),

  // ── PreopDiagnosis (the coded diagnosis rows) ──────────────────────────────
  "PreopDiagnosis.code": { kind: "not-exported", reason: "Selected by the export query but not read by the mapper; the code travels as sourceCode with its sourceVocabulary" },
  "PreopDiagnosis.label": described("preop.diagnosesJson"),
  "PreopDiagnosis.labelEn": described("preop.diagnosesJson"),
  "PreopDiagnosis.labelBg": described("preop.diagnosesJson"),
  "PreopDiagnosis.sourceVocabulary": described("preop.diagnosesJson"),
  "PreopDiagnosis.sourceCode": described("preop.diagnosesJson"),
  "PreopDiagnosis.standardConceptIds": described("diagnosis.standardConceptId", "the list form: one condition row per concept when a code decomposes into several"),
  "PreopDiagnosis.mappingStatus": described("preop.diagnosesJson", "counted into the batch's mapping summary, not written per row"),
  "PreopDiagnosis.source": { kind: "not-exported", reason: "Sync-audit metadata, always \"relational-sync\"; the schema says it is not clinical provenance" },
  "PreopDiagnosis.ordinal": { kind: "not-exported", reason: "The row's position in the case's list; OMOP has no column for it" },
  "PreopDiagnosis.system": bookkeeping("sourceVocabulary and sourceCode are what exports"),
  "PreopDiagnosis.clinicalSource": { kind: "not-exported", reason: "How the row was recorded (manual, AI scan or import). Decided 2026-12-01 (maintainer): not exported; the AI scan is used for laboratory results, not for diagnoses. Not selected by the export query" },
  "PreopDiagnosis.sourceVersion": bookkeeping("Version of the vocabulary the row was coded with; provenance"),

  // ── PerformedProcedure: most columns are listed in the postop.performedProcedures entry ──
  "PerformedProcedure.code": { kind: "not-exported", reason: "Selected by the export query but not read by the mapper; the code travels as sourceCode with its sourceVocabulary" },
  "PerformedProcedure.domain": { kind: "not-exported", reason: "Selected by the export query but not read by the mapper; the section of the classification is not a column of the export" },
  "PerformedProcedure.mappingStatus": described("postop.performedProcedures", "counted into the batch's mapping summary, not written per row"),
  "PerformedProcedure.source": { kind: "not-exported", reason: "Sync-audit metadata, always \"relational-sync\"; the schema says it is not clinical provenance" },
  "PerformedProcedure.ordinal": { kind: "not-exported", reason: "The row's position in the case's list; OMOP has no column for it" },
  "PerformedProcedure.clinicalSource": { kind: "not-exported", reason: "How the row was recorded (manual, AI scan or import). Decided 2026-12-01 (maintainer): not exported. Not selected by the export query" },
  "PerformedProcedure.sourceVersion": bookkeeping("Version of the vocabulary the row was coded with; provenance"),
}

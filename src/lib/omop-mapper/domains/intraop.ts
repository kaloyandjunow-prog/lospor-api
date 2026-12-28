import type { CaseMapperCtx } from "../case-context"
import { withImpliedArrest } from "@lospor/core/intraop-suggestions"
import type { LogEvent } from "@lospor/core/intraop-types"
import type { CaseRow } from "../types"
import { intraopFluidConcept } from "@lospor/core/catalog"
import { premedicationDate, premedicationPhaseOf } from "@lospor/core/premedication"
import {
  AIRWAY_ACTS, AIRWAY_ACT_CONCEPTS, AIRWAY_DEVICE_CONCEPTS, AIRWAY_TECHNIQUE_CONCEPTS, AIRWAY_TOOL_CONCEPTS,
  namedDrugConcept,
  TECHNIQUE_CONCEPTS, TECHNIQUE_PARENT, TECHNIQUE_SIDE_MODIFIER, VENTILATION_MODE_CONCEPTS, VITAL_CONCEPTS,
  YES_CONCEPT_ID, NO_CONCEPT_ID, techniqueConceptFor, vascularAccessConceptFor,
  doseUnitOf, routeConceptFor,
} from "../concepts"
import { isoDate, isoInstant, numOrNull } from "../date-helpers"
import { nextId } from "../ids"
import { formatCanonicalConcentration } from "@/lib/case-event-schema"
import { TCI_MODELS, tciPatientFrom, tciTotal, type TciModel, type TciSite } from "@lospor/core/tci"
import { airwayDeviceEntriesOf } from "@lospor/core/airway-device-entries"
import { parseTechniqueSides } from "@lospor/core/technique-smart"

/** The suggestion an event was made from (10.2.0), read from its stored entry. */
const suggestionOf = (event: { metadataJson?: unknown }): string | null => {
  const value = (event.metadataJson as Record<string, unknown> | null | undefined)?.suggestion
  return typeof value === "string" && value ? value : null
}

/**
 * Everything witnessed during the case: airway management, ventilation,
 * techniques, drug/fluid administrations, vascular access and intraoperative
 * labs.
 */
export function mapIntraopToOmop(
  ctx: CaseMapperCtx,
  c: CaseRow,
  ia: NonNullable<CaseRow["intraop"]>,
): void {
  // 1176109, Anesthesia duration, which is an Observation-domain concept,
  // so unlike the other numbers in this batch it stays where it already is.
  ctx.sourceObservation("LOSPOR:ANAESTHESIA_DURATION_MIN", ia.durationMinutes, ctx.startDate,
    ia.durationMinutes, 1176109)

  // ── Airway management ────────────────────────────────────────────────
  //
  // The device, its size and the laryngoscopic view are states of the
  // patient during the case, so they are OBSERVATIONs. Placing the device
  // is an act performed on the patient, so it is a PROCEDURE_OCCURRENCE.
  // Exporting only the first conflates the two: "an endotracheal tube was
  // present" and "this patient was intubated" are different claims, and
  // only the second belongs in a procedure count.
  //
  // Until this, none of the detail left at all. An export could say a tube
  // was placed but not which, what size, whether it was cuffed, or how
  // difficult the view was -- which is the whole substance of a
  // difficult-airway study.
  const strList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []

  // airwayDevice is the older single column; airwayDevices is the current
  // list. Both may be populated, so they are merged and de-duplicated
  // rather than one being preferred and the other silently dropped.
  const devices = [...new Set([...(ia.airwayDevice ? [ia.airwayDevice] : []), ...strList(ia.airwayDevices)])]
  // 10.2.0: each airway device its own entry, so a tube that failed and the
  // one that replaced it are two rows (reimbursement counts both), each with
  // its own time in and out and its state in the source value. A case saved
  // before has no entries and keeps the one row per kind it always had.
  const airwayEntries = airwayDeviceEntriesOf({ airwayDevices: devices, airwayDeviceEntries: ia.airwayDeviceEntries })
  // The device used to leave twice: as this concept-0 observation and as the
  // DEVICE_EXPOSURE row below, which carries its concept (2.9.0 keeps only that).
  // The device itself, alongside the act of placing it. Both are true and
  // they answer different questions -- see OmopDevice.
  for (const entry of airwayEntries) {
    ctx.devices.push({
      device_exposure_id:         nextId(),
      person_id:                  ctx.personId,
      device_concept_id:          AIRWAY_DEVICE_CONCEPTS[entry.device] ?? 0,
      device_exposure_start_date: entry.insertedAt ? isoDate(new Date(entry.insertedAt)) : ctx.startDate,
      device_exposure_end_date:   entry.endedAt ? isoDate(new Date(entry.endedAt)) : ctx.endDate,
      // 2.9.0: the moments themselves, where the entry recorded them.
      device_exposure_start_datetime: entry.insertedAt ? isoInstant(new Date(entry.insertedAt)) : null,
      device_exposure_end_datetime:   entry.endedAt ? isoInstant(new Date(entry.endedAt)) : null,
      device_type_concept_id:     32817,
      quantity:                   null,
      device_source_value:        "AIRWAY_DEVICE:" + entry.device + (entry.status === "in_use" ? "" : ":" + entry.status),
      visit_occurrence_id:        ctx.visitId,
      unit_concept_id:            null,
      unit_source_value:          null,
    })
  }

  // The laryngoscopy grade is what an airway-prediction study compares the
  // preoperative assessment against, so it carries its standard concept
  // rather than a LOSPOR-only code. There is no unobtainable flag on the
  // intraoperative record: an absent grade means no direct laryngoscopy.
  ctx.emitAirwayGrade("cormackLehane", ia.cormackLehane, ctx.startDate, false)
  // The tool is a DEVICE_EXPOSURE row with its concept; the concept-0
  // observation that repeated it went in 2.9.0.
  // Awake, retrograde and through a supraglottic device are ways of intubating, so they are procedures (10.19.0).
  for (const tool of strList(ia.airwayTools)) {
    if (Object.hasOwn(AIRWAY_TECHNIQUE_CONCEPTS, tool)) {
      ctx.procedures.push({
        procedure_occurrence_id:   nextId(),
        person_id:                 ctx.personId,
        procedure_concept_id:      AIRWAY_TECHNIQUE_CONCEPTS[tool],
        procedure_date:            ctx.startDate,
        procedure_datetime:        null,
        procedure_type_concept_id: 32817,
        modifier_concept_id:       0,
        modifier_source_value:     null,
        procedure_source_value:    "AIRWAY_TECHNIQUE:" + tool,
        visit_occurrence_id:       ctx.visitId,
      })
      continue
    }
    ctx.devices.push({
      device_exposure_id:         nextId(),
      person_id:                  ctx.personId,
      device_concept_id:          AIRWAY_TOOL_CONCEPTS[tool] ?? 0,
      device_exposure_start_date: ctx.startDate,
      device_exposure_end_date:   ctx.endDate,
      device_type_concept_id:     32817,
      quantity:                   null,
      device_source_value:        "AIRWAY_TOOL:" + tool,
      visit_occurrence_id:        ctx.visitId,
      unit_concept_id:            null,
      unit_source_value:          null,
    })
  }
  // 4337615, Orotracheal fiberoptic intubation. This field sits in the
  // airway-tools section, so it means fibreoptic intubation rather than
  // 604177 (Flexible bronchoscopy), which is a diagnostic procedure. The
  // oral route is asserted rather than recorded -- the form has a single
  // flag and does not say which route the scope took -- so this is a
  // product decision of the same kind as the sciatic block approach, and
  // 4337617 is the nasal counterpart if the form ever distinguishes them.
  ctx.sourceObservation("LOSPOR:FIBREOPTIC_BRONCHOSCOPY", ia.fob, ctx.startDate, null, 4337615,
    ia.fob ? YES_CONCEPT_ID : NO_CONCEPT_ID)

  // Sizes are recorded per device. The legacy tubeSize/cuffed pair is the
  // only size older rows carry, so it is exported under its own code
  // rather than being guessed onto one of the per-device ones.
  ctx.sourceObservation("LOSPOR:LMA_SIZE", ia.lmaSize)
  // 21491186, Endotracheal tube Diameter -- a Measurement-domain LOINC
  // concept, so the sizes move out of observation. The same concept covers
  // every tube whose diameter is recorded in millimetres; which tube it
  // was stays in measurement_source_value.
  ctx.sourceMeasurement("LOSPOR:ORAL_TUBE_SIZE", numOrNull(ia.oralTubeSize), 21491186, 8588, "mm")
  ctx.cuffedObservation("LOSPOR:ORAL_TUBE_CUFFED", ia.oralCuffed)
  ctx.sourceMeasurement("LOSPOR:NASAL_TUBE_SIZE", numOrNull(ia.nasalTubeSize), 21491186, 8588, "mm")
  ctx.cuffedObservation("LOSPOR:NASAL_TUBE_CUFFED", ia.nasalCuffed)
  ctx.sourceObservation("LOSPOR:DLT_TYPE", ia.dltType)
  ctx.sourceObservation("LOSPOR:DLT_SIDE", ia.dltSide)
  ctx.sourceObservation("LOSPOR:DLT_SIZE", ia.dltSize)
  ctx.sourceObservation("LOSPOR:ENDOBRONCHIAL_TUBE_SIZE", ia.endobronchialSize)
  ctx.sourceMeasurement("LOSPOR:TUBE_SIZE_LEGACY", numOrNull(ia.tubeSize), 21491186, 8588, "mm")
  ctx.cuffedObservation("LOSPOR:TUBE_CUFFED_LEGACY", ia.cuffed)

  // ── Ventilation ──────────────────────────────────────────────────────
  // 3004921, Ventilation mode Ventilator -- a Measurement-domain LOINC
  // concept, so this belongs in MEASUREMENT, not OBSERVATION where it
  // sat before: putting a Measurement-domain concept in
  // observation_concept_id is exactly the CDM violation "domain governs
  // table" exists to catch, the same as BSA/PEEP/urine output earlier.
  // The mode itself now carries a real answer concept too, where the
  // vocabulary has one -- see VENTILATION_MODE_CONCEPTS.
  for (const mode of strList(ia.ventilationModes)) {
    ctx.measurements.push({
      measurement_id:              nextId(),
      person_id:                   ctx.personId,
      measurement_concept_id:      3004921,
      measurement_date:            ctx.startDate,
      measurement_datetime:        ctx.startDate,
      measurement_type_concept_id: 32817,
      value_as_number:             null,
      value_as_concept_id:         VENTILATION_MODE_CONCEPTS[mode] ?? 0,
      unit_concept_id:             0,
      unit_source_value:           null,
      measurement_source_value:    "LOSPOR:VENTILATION_MODE",
      value_source_value:          mode,
      range_low:                   null,
      range_high:                  null,
      visit_occurrence_id:         ctx.visitId,
    })
  }
  // Unqualified in both cases: the fields are plain flags, and the
  // narrower concepts assert a route or a modality neither records.
  ctx.sourceObservation("LOSPOR:IPPV", ia.ippv, ctx.startDate, null, 607086,
    ia.ippv ? YES_CONCEPT_ID : NO_CONCEPT_ID)
  ctx.sourceObservation("LOSPOR:JET_VENTILATION", ia.jetVentilation, ctx.startDate, null, 4168475,
    ia.jetVentilation ? YES_CONCEPT_ID : NO_CONCEPT_ID)
  // 3022875, the ventilator *setting*, which is what an anaesthetist
  // charts -- not 3016226, the measured airway pressure.
  ctx.sourceMeasurement("LOSPOR:PEEP_CMH2O", ia.peepCmH2O, 3022875, 44777590, "cm[H2O]")

  // ── Why there is no airway device of this team's own ──────────────────
  // Both are emitted only when asserted. False is the ordinary case, where
  // the airway rows above already say what was done, and a row claiming
  // "did not arrive intubated" on every case would be noise.
  //
  // Arrived with a tube somebody else placed. The decomposition is the
  // vocabulary's own: SNOMED "Endotracheal tube present" (4168966) is
  // non-standard and Athena maps it to 1340204 (History of event) with
  // "Maps to value" 4013354 (Insertion of endotracheal tube). So the
  // export states exactly that pair -- a history of tracheal intubation --
  // which is the honest claim: the intubation is real and predates this
  // team, and no procedure_occurrence row is created for an act they did
  // not perform.
  if (ia.presentsIntubated) {
    ctx.sourceObservation("LOSPOR:PRESENTS_INTUBATED", true, ctx.startDate, null, 1340204, 4013354)
  }
  // No airway intervention at all -- a regional or sedation case where the
  // patient kept their own airway. CDM has no way to record a procedure
  // that did not happen (a procedure_occurrence row means it did), so the
  // negative is an observation: 4303568 (Airway management) answered No.
  // That is the same question-and-answer shape IPPV and jet ventilation
  // already use above.
  if (ia.airwayNotApplicable) {
    ctx.sourceObservation("LOSPOR:AIRWAY_NOT_APPLICABLE", true, ctx.startDate, null, 4303568, NO_CONCEPT_ID)
  }

  // A technique/act's placement is sometimes also logged as its own
  // intraop timeline marker -- the same procedure, witnessed twice.
  // Rather than emit the marker as a second procedure_occurrence row
  // (double-counting the act for any cohort built on this concept), its
  // timestamp refines the act's own row instead, wherever exactly one
  // matching row exists to refine.
  const clinicalEventTimestamp = (label: string): Date | undefined =>
    (c.events ?? []).find(e => e.type === "clinical_event" && e.label === label)?.timestamp

  // ── Airway acts -> PROCEDURE_OCCURRENCE ──────────────────────────────
  //
  // Derived from the devices actually recorded, so a case documents the
  // intubation it performed and not the one it might have. Devices with no
  // corresponding act -- a face mask, a nasal cannula -- produce no
  // procedure, which is correct: nothing was placed.
  // 10.2.0: one procedure per entry, so a tube that failed and the one that replaced it are two placements,
  // each at the time it went in. A case saved before has one entry per kind and the old rules for its time.
  const airwayActs = airwayEntries.map(entry => AIRWAY_ACTS[entry.device]).filter((a): a is string => Boolean(a))
  const intubatedTs = airwayActs.filter(a => a === "TRACHEAL_INTUBATION_ORAL" || a === "TRACHEAL_INTUBATION_NASAL").length === 1
    ? clinicalEventTimestamp("Intubated") : undefined
  const lmaInTs = airwayActs.filter(a => a === "SUPRAGLOTTIC_AIRWAY_PLACEMENT").length === 1
    ? clinicalEventTimestamp("LMA in") : undefined
  const dltPlacedTs = airwayActs.filter(a => a === "DOUBLE_LUMEN_TUBE_PLACEMENT").length === 1
    ? clinicalEventTimestamp("DLT placed") : undefined
  const enteredAt = (value: string | null | undefined): Date | undefined => {
    const date = value ? new Date(value) : undefined
    return date && Number.isFinite(date.getTime()) ? date : undefined
  }
  for (const entry of airwayEntries) {
    const act = AIRWAY_ACTS[entry.device]
    if (!act) continue
    const preciseTs = enteredAt(entry.insertedAt)
      ?? ((act === "TRACHEAL_INTUBATION_ORAL" || act === "TRACHEAL_INTUBATION_NASAL") ? intubatedTs
        : act === "SUPRAGLOTTIC_AIRWAY_PLACEMENT" ? lmaInTs
        : act === "DOUBLE_LUMEN_TUBE_PLACEMENT" ? dltPlacedTs
        : undefined)
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      AIRWAY_ACT_CONCEPTS[act] ?? 0,
      procedure_date:            preciseTs ? isoDate(preciseTs) : ctx.startDate,
      procedure_datetime:        isoInstant(preciseTs),
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      // A device that failed or was replaced was still placed; the state rides in the source value, as on its device row.
      procedure_source_value:    `AIRWAY_MANAGEMENT:${act}${entry.status === "in_use" ? "" : ":" + entry.status}`,
      visit_occurrence_id:       ctx.visitId,
    })
  }

  // Induction, Mask ventilation, Extubation and an airway-exchange-catheter
  // exchange have no existing row anywhere else in the export
  // to refine -- induction and mask ventilation are never coded facts
  // today, and extubation/exchange are not the reverse of any row above
  // (removing a tube is a distinct procedure from placing one, the same
  // reasoning as Spinal removed). All four are new rows, timestamped from the
  // marker itself. Sedation started refines the selected sedation technique
  // row below rather than creating a duplicate procedure.
  const emitMilestoneProcedure = (label: string, conceptId: number) => {
    const ts = clinicalEventTimestamp(label)
    if (!ts) return
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      conceptId,
      procedure_date:            isoDate(ts),
      procedure_datetime:        isoInstant(ts),
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      procedure_source_value:    `INTRAOP_EVENT:${label}`,
      visit_occurrence_id:       ctx.visitId,
    })
  }
  const AIRWAY_MILESTONE_CONCEPTS: Record<string, number> = {
    "Induction":       4082850, // Induction of general anesthesia
    "Mask vent":       37157165, // Positive pressure ventilation via bag and mask
    "Extubated":       4148972, // Extubation of trachea
    "Airway exchange": 4216776, // Airway exchange catheter procedure
  }
  for (const [label, conceptId] of Object.entries(AIRWAY_MILESTONE_CONCEPTS)) emitMilestoneProcedure(label, conceptId)

  // Surgical milestones. "Positioned", "Procedure started" and
  // "Procedure ended" have no concept -- SNOMED has nothing for
  // "positioning complete" or a generic operation start/end distinct
  // from Incision/Closure -- and stay unmapped.
  const SURGICAL_MILESTONE_CONCEPTS: Record<string, number> = {
    "Incision":       4214428, // Incision of skin
  }
  for (const [label, conceptId] of Object.entries(SURGICAL_MILESTONE_CONCEPTS)) emitMilestoneProcedure(label, conceptId)

  // Tourniquets (10.2.0): each inflation and release is its own procedure, so two limbs, or a cuff let down and
  // inflated again, are every one counted. The site (a thigh, a forearm ...) rides in the modifier's source value
  // and the side as the modifier concept, the same one a block's side uses; a tourniquet charted before the site
  // existed has neither.
  const TOURNIQUET_CONCEPTS: Record<string, number> = {
    "Tourniquet on":  4049036, // Application of tourniquet
    "Tourniquet off": 4084008, // Tourniquet cuff deflation
  }
  for (const ev of c.events ?? []) {
    const conceptId = ev.type === "clinical_event" && ev.label ? TOURNIQUET_CONCEPTS[ev.label] : undefined
    if (conceptId == null || !ev.label) continue
    const site = (ev.metadataJson as { site?: unknown } | null | undefined)?.site
    const siteCode = typeof site === "string" && site ? site : null
    const side = siteCode?.startsWith("l") ? "LEFT" : siteCode?.startsWith("r") ? "RIGHT" : null
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      conceptId,
      procedure_date:            isoDate(ev.timestamp),
      procedure_datetime:        isoInstant(ev.timestamp),
      procedure_type_concept_id: 32817,
      modifier_concept_id:       side ? TECHNIQUE_SIDE_MODIFIER[side]!.concept_id : 0,
      modifier_source_value:     siteCode ? `SITE:${siteCode}` : null,
      procedure_source_value:    `INTRAOP_EVENT:${ev.label}`,
      visit_occurrence_id:       ctx.visitId,
    })
  }

  // A technique's placement is sometimes also logged as its own
  // intraop timeline marker ("Spinal in", "Epidural in") -- the same
  // procedure, witnessed twice. Rather than emit that marker as a
  // second procedure_occurrence row (double-counting the block for any
  // cohort built on this concept), its timestamp refines the technique
  // row's own date/time instead: the technique list says a spinal was
  // done, the timeline says exactly when. clinicalEventTimestamp is
  // defined above, by the airway acts.

  // Whether tech sits at or under the named tree node -- used to find
  // "any peripheral block" for the generic "Block done" marker, the same
  // way SPINAL/EPIDURAL are found for their own dedicated markers.
  const isUnderTechniqueNode = (tech: string, ancestor: string): boolean => {
    let node: string | undefined = tech
    const seen = new Set<string>()
    while (node && !seen.has(node)) {
      if (node === ancestor) return true
      seen.add(node)
      node = TECHNIQUE_PARENT[node]
    }
    return false
  }

  const techs: string[] = Array.isArray(ia.techniques) ? ia.techniques as string[] : []
  const techniqueSides = parseTechniqueSides(ia.techniqueSides)
  // "Block done" names no specific block, so it can only refine a
  // technique row unambiguously when exactly one peripheral block is on
  // the list -- two simultaneous blocks (e.g. bilateral) leave it unclear
  // which one the marker timed, so neither is refined.
  const peripheralBlockTechs = techs.filter(t => isUnderTechniqueNode(t, "PERIPHERAL"))
  const blockDoneTs = peripheralBlockTechs.length === 1 ? clinicalEventTimestamp("Block done") : undefined
  for (const tech of techs) {
    const techConceptId = techniqueConceptFor(tech)
    const preciseTs = techConceptId === TECHNIQUE_CONCEPTS.SEDATION ? clinicalEventTimestamp("Sedation started")
      : techConceptId === TECHNIQUE_CONCEPTS.SPINAL ? clinicalEventTimestamp("Spinal in")
      : techConceptId === TECHNIQUE_CONCEPTS.EPIDURAL ? clinicalEventTimestamp("Epidural in")
      : (peripheralBlockTechs.length === 1 && tech === peripheralBlockTechs[0]) ? blockDoneTs
      // 2.9.0: general anaesthesia begins at induction; a chart without that
      // marker has the anaesthesia start, which is where induction sits.
      : isUnderTechniqueNode(tech, "GENERAL") ? clinicalEventTimestamp("Induction") ?? ia.startedAt ?? undefined
      : undefined
    ctx.procedures.push({
      procedure_occurrence_id:    nextId(),
      person_id:                 ctx.personId,
      // Coded at the level the vocabulary supports; the node the
      // anaesthetist actually chose stays in the source value.
      procedure_concept_id:      techConceptId,
      procedure_date:            preciseTs ? isoDate(preciseTs) : ctx.startDate,
      procedure_datetime:        isoInstant(preciseTs),
      procedure_type_concept_id: 32817,
      // The side, where the technique has one (10.2.0); 0 for every other technique and for older cases.
      modifier_concept_id:       techniqueSides[tech] ? TECHNIQUE_SIDE_MODIFIER[techniqueSides[tech]!]!.concept_id : 0,
      modifier_source_value:     techniqueSides[tech] ? `SIDE:${techniqueSides[tech]}` : null,
      procedure_source_value:    `ANAESTHESIA_TECHNIQUE:${tech}`,
      visit_occurrence_id:       ctx.visitId,
    })
  }

  // Removing a neuraxial catheter is a distinct procedure from placing
  // one, not a second sighting of the same fact -- so unlike Spinal in/
  // Epidural in/Block done above, this is its own new row rather than a
  // refinement.
  const spinalRemovedTs = clinicalEventTimestamp("Spinal removed")
  if (spinalRemovedTs) {
    ctx.procedures.push({
      procedure_occurrence_id:    nextId(),
      person_id:                  ctx.personId,
      procedure_concept_id:       37165151, // Removal of intrathecal catheter
      procedure_date:             isoDate(spinalRemovedTs),
      procedure_datetime:         isoInstant(spinalRemovedTs),
      procedure_type_concept_id:  32817,
      modifier_concept_id:        0,
      modifier_source_value:      null,
      procedure_source_value:     "INTRAOP_EVENT:Spinal removed",
      visit_occurrence_id:        ctx.visitId,
    })
  }
  // Epidural removed has no standard concept -- searched exhaustively,
  // only non-standard CCAM/OPS results exist. Left unmapped.

  // ── Drug events from CaseEvent rows -> DRUG_EXPOSURE ─────────────────
  // Read from SQL CaseEvent rows (type="drug", status="active")
  // instead of parsing the legacy keyEvents.log JSON blob
  const drugEvents = c.events ?? []
  // The arrest each approximate dose was given in (10.9.0), for its exposure window.
  const arrestWindow = arrestWindowOf(c)

  // When each continuous administration stopped.
  //
  // infusion_stop and agent_stop used to be skipped entirely, so every
  // infusion and every volatile exported with a start and no end — which in
  // the CDM reads as "still running". Duration, the quantity most
  // anaesthetic research is built on, could not be derived at all.
  //
  // Infusions pair by infId. Volatiles have no key because only one runs at
  // a time, so a stop closes whichever is currently open; that is exactly
  // how the intraop engine reads the same events. An administration with no
  // stop stays open, because still running when the case ended is a real
  // state and inventing an end would manufacture a duration nobody recorded.
  const ordered = [...drugEvents].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
  const infusionEnd = new Map<string, Date>()
  // fluid_start/fluid_end pair by fluidId exactly the way infusions pair by
  // infId -- the app already emits fluid_end with that key
  // (lospor-core/src/intraop-engine.ts) when a fluid is stopped. This map
  // was missing entirely, so every fluid drug_exposure row exported with
  // no end date regardless of whether the fluid was actually stopped: in
  // the CDM, a null end date reads as "still running".
  const fluidEnd = new Map<string, Date>()
  const agentEnd = new Map<number, Date>()
  // 10.8.0: stopped on the record at the end, but going on after the case (to recovery or the ICU).
  const goesOn = (ev: { metadataJson?: unknown }) => (ev.metadataJson as Record<string, unknown> | null | undefined)?.continuesAfterEnd === true
  const continuing = new Set<string>()
  let openAgentIndex: number | null = null
  ordered.forEach((ev, index) => {
    if (ev.type === "infusion_stop" && ev.infId) { infusionEnd.set(ev.infId, ev.timestamp); if (goesOn(ev)) continuing.add(`inf:${ev.infId}`) }
    if (ev.type === "fluid_end" && ev.fluidId) { fluidEnd.set(ev.fluidId, ev.timestamp); if (goesOn(ev)) continuing.add(`fluid:${ev.fluidId}`) }
    if (ev.type === "agent_start") openAgentIndex = index
    if (ev.type === "agent_stop" && openAgentIndex != null) {
      agentEnd.set(openAgentIndex, ev.timestamp)
      if (goesOn(ev)) continuing.add(`agent:${openAgentIndex}`)
      openAgentIndex = null
    }
  })
  const continuesAfterCase = (ev: typeof drugEvents[number], index: number) =>
    ev.type === "infusion_start" ? continuing.has(`inf:${ev.infId}`)
      : ev.type === "fluid_start" ? continuing.has(`fluid:${ev.fluidId}`)
        : ev.type === "agent_start" ? continuing.has(`agent:${index}`) : false
  // A target-controlled infusion (2026-10-18): its amount is the pump's own
  // total when entered, else the model's calculation over its targets; null
  // while it has no end. The patient comes from the preoperative record.
  const tciPatient = c.preop ? tciPatientFrom(c.preop) : null
  const tciFor = (ev: typeof drugEvents[number]) => {
    const meta = (ev.metadataJson ?? {}) as Record<string, unknown>
    const model = meta.tciModel as TciModel | undefined
    if (ev.type !== "infusion_start" || !ev.infId || !model || !TCI_MODELS.includes(model)) return null
    const stop = ordered.find(other => other.type === "infusion_stop" && other.infId === ev.infId)
    const stopMeta = (stop?.metadataJson ?? {}) as Record<string, unknown>
    const endMs = stop?.timestamp.getTime() ?? ia.endedAt?.getTime() ?? null
    const targets = [
      { atMs: ev.timestamp.getTime(), target: numOrNull(ev.rate) ?? 0 },
      ...ordered.filter(other => other.type === "infusion_rate" && other.infId === ev.infId)
        .map(other => ({ atMs: other.timestamp.getTime(), target: numOrNull(other.rate) ?? 0 })),
    ]
    const total = endMs == null ? null : tciTotal({
      tciModel: model,
      tciSite: meta.tciSite as TciSite | undefined,
      tciOpioids: typeof meta.tciOpioids === "boolean" ? meta.tciOpioids : undefined,
      concentration: ev.concentration ?? (typeof meta.concentration === "string" ? meta.concentration : undefined),
      pumpTotal: numOrNull(stopMeta.pumpTotal) ?? undefined,
      pumpTotalUnit: stopMeta.pumpTotalUnit === "mL" || stopMeta.pumpTotalUnit === "mg" || stopMeta.pumpTotalUnit === "mcg" ? stopMeta.pumpTotalUnit : undefined,
    }, targets, endMs, tciPatient)
    return { model, site: (meta.tciSite as string | undefined) ?? "EFFECT", opioids: meta.tciOpioids, targets, total }
  }

  const isFluidBolus = (ev: typeof drugEvents[number]) => (ev.metadataJson as Record<string, unknown> | null)?.bolus === true
  const endAtFor = (ev: typeof drugEvents[number], index: number): Date | null | undefined => {
    if (ev.type === "infusion_start") return ev.infId ? infusionEnd.get(ev.infId) : null
    // A bolus is given at once: it ends where it starts, and no stop is ever charted for it.
    if (ev.type === "fluid_start" && isFluidBolus(ev)) return ev.timestamp
    if (ev.type === "fluid_start") return ev.fluidId ? fluidEnd.get(ev.fluidId) : null
    if (ev.type === "agent_start") return agentEnd.get(index)
    return null
  }
  const endFor = (ev: typeof drugEvents[number], index: number): string | null => {
    const at = endAtFor(ev, index)
    return at ? isoDate(at) : null
  }

  // Blood given unit by unit. Counted so the case-total transfusion row below
  // is only written for a record that has no per-unit rows to say it better.
  let bloodUnitRows = 0

  // 10.19.0: a rate changed during the case, at the moment it was changed. The drug row keeps the rate it started
  // at; each change is an observation naming the drug, so the whole course can be rebuilt. A TCI target is not a
  // rate and leaves as LOSPOR:TCI_TARGET.
  const nameOf = (ev: typeof drugEvents[number] | undefined): string | null =>
    ((ev?.metadataJson as Record<string, unknown> | null | undefined)?.name as string | undefined) ?? ev?.label ?? null
  const emitFluidRate = (ev: typeof drugEvents[number], name: string | null) => {
    const rate = numOrNull(ev.rate)
    if (rate != null) ctx.sourceObservation("LOSPOR:FLUID_RATE_ML_PER_HOUR", name ?? "unknown", ev.timestamp, rate, 0, 0, 44777613, "mL/h")
  }

  for (const [index, ev] of ordered.entries()) {
    if (ev.type === "infusion_rate" && ev.infId) {
      const start = ordered.find(other => other.type === "infusion_start" && other.infId === ev.infId)
      const rate = numOrNull(ev.rate)
      if (start && rate != null && !tciFor(start)) {
        ctx.sourceObservation("LOSPOR:INFUSION_RATE", nameOf(start) ?? "unknown", ev.timestamp, rate, 0, 0, 0, ev.unit ?? start.unit ?? null)
      }
      continue
    }
    if (ev.type === "fluid_rate" && ev.fluidId) {
      const start = ordered.find(other => other.type === "fluid_start" && other.fluidId === ev.fluidId)
      if (start) emitFluidRate(ev, nameOf(start))
      continue
    }
    if (ev.type === "fluid_start") emitFluidRate(ev, nameOf(ev))
    if (ev.type === "vital") {
      const eventVitals: [keyof typeof VITAL_CONCEPTS, number | null | undefined, string | null | undefined][] = [
        ["systolic", ev.systolic, null],
        ["diastolic", ev.diastolic, null],
        ["heartRate", ev.heartRate, null],
        ["spO2", ev.spO2, null],
        ["etco2", ev.etco2, null],
        ["temp", ev.temp, null],
        ["bis", ev.bis, null],
        ["tofRatio", ev.tofRatio, null],
        ["cvp", ev.cvp, null],
        ["ibpSystolic", ev.ibpSystolic, null],
        ["ibpDiastolic", ev.ibpDiastolic, null],
        ["ibpMap", ev.ibpMap, null],
        ["nibpMap", ev.nibpMap, null],
      ]
      for (const [key, val, loincOverride] of eventVitals) {
        if (val == null) continue
        const cfg = VITAL_CONCEPTS[key]
        ctx.measurements.push({
          measurement_id:            nextId(),
          person_id:                 ctx.personId,
          measurement_concept_id:    cfg.concept_id,
          measurement_date:          isoDate(ev.timestamp),
          measurement_datetime:      isoInstant(ev.timestamp),
          measurement_type_concept_id: 32817,
          value_as_number:           val,
          value_as_concept_id: null,
          unit_concept_id:           cfg.unitConceptId,
          unit_source_value:         cfg.unit,
          measurement_source_value:  `${cfg.system ?? "LOINC"}:${loincOverride ?? cfg.code}`,
          // Vitals carry no source text and no laboratory reference range.
          value_source_value:        null,
          range_low:                 null,
          range_high:                null,
          visit_occurrence_id:       ctx.visitId,
        })
      }
    }
    if (ev.type === "agent_start" && ev.agentPercent != null) {
      // 4354275, Inspired anesthetic agent concentration -- the dial
      // setting, which is what this records. Not 4107998 (End tidal), a
      // different measured quantity, and not the unqualified 4353943.
      // Measurement domain, so it moves out of observation.
      ctx.measurements.push({
        measurement_id:              nextId(),
        person_id:                   ctx.personId,
        measurement_concept_id:      4354275,
        measurement_date:            isoDate(ev.timestamp),
        measurement_datetime:        isoInstant(ev.timestamp),
        measurement_type_concept_id: 32817,
        value_as_number:             ev.agentPercent,
        value_as_concept_id:         null,
        unit_concept_id:             8554,
        unit_source_value:           "%",
        measurement_source_value:    "LOSPOR:VOLATILE_AGENT_PERCENT",
        value_source_value:          null,
        range_low:                   null,
        range_high:                  null,
        visit_occurrence_id:         ctx.visitId,
      })
    }
    if (ev.type === "gas_start" || ev.type === "gas_change") {
      // Split by the concept's own OMOP domain rather than emitted
      // uniformly as measurements. Fresh gas flow and inspired nitrous
      // oxide are Observation-domain concepts; putting them in MEASUREMENT
      // would be a CDM violation the OHDSI data-quality checks flag, even
      // though all four read as numbers on the same anaesthetic chart.
      //
      // FIAIR has no concept at all: SNOMED names inspired oxygen and
      // inspired nitrous oxide and stops there, so inspired air stays a
      // LOSPOR source value at 0.
      const gasMeasurements: [string, number | null | undefined, string, number][] = [
        ["LOINC:3150-0", ev.fio2Percent, "%", 3020716],
        ["LOSPOR:FIAIR_PERCENT", ev.fiAirPercent, "%", 0],
      ]
      for (const [source, val, unit, conceptId] of gasMeasurements) {
        if (val == null) continue
        ctx.measurements.push({
          measurement_id: nextId(), person_id: ctx.personId,
          measurement_concept_id: conceptId,
          measurement_date: isoDate(ev.timestamp),
          measurement_datetime: isoInstant(ev.timestamp),
          measurement_type_concept_id: 32817,
          value_as_number: val,
          value_as_concept_id: null,
          unit_concept_id: conceptId ? 8554 : 0,
          unit_source_value: unit,
          measurement_source_value: source,
          // Vitals carry no source text and no laboratory reference range.
          value_source_value:        null,
          range_low:                 null,
          range_high:                null,
          visit_occurrence_id: ctx.visitId,
          // 10.2.0: a gas change made from a treatment card is flagged, like a dose.
          suggestion_source_value:   suggestionOf(ev),
        })
      }
      ctx.sourceObservation("LOSPOR:FGF_L_PER_MIN", ev.fgfLitersPerMin, ev.timestamp,
        ev.fgfLitersPerMin, 4108006)
      ctx.sourceObservation("LOSPOR:FIN2O_PERCENT", ev.fiN2OPercent, ev.timestamp,
        ev.fiN2OPercent, 4354273)
      ctx.sourceObservation("LOSPOR:CARRIER_GAS", ev.carrierGas, ev.timestamp)
    }
    // fluid_start joins the administration types: the volume and category
    // were selected from the database and then discarded, leaving only case
    // totals, so when a litre went in was unanswerable — the question in any
    // resuscitation study. Totals are still emitted, as a derived summary.
    if (ev.type !== "drug" && ev.type !== "agent_start"
      && ev.type !== "infusion_start" && ev.type !== "fluid_start") continue
    const meta = (ev.metadataJson ?? {}) as Record<string, unknown>
    // A bolus squeezed out of a bag that has its own row is already in that row's volume.
    if (ev.type === "fluid_start" && meta.bolus === true && meta.fromRunningBag === true) continue
    // A blood product is not a drug in OMOP. The unit is a Device-domain
    // product and giving it is a procedure, so it leaves as both, and cell
    // salvage, which has no product concept, as the procedure alone. The
    // concept comes from the fluid table by name rather than from the stored
    // event: an event saved before the table existed carries the concept its
    // ATC code resolved to, and B05AX01 resolves to a technetium tracer.
    // The unit's volume sits on the product row as its quantity in mL. Cell
    // salvage has no product row, and PROCEDURE_OCCURRENCE no volume, so its
    // volume travels beside the procedure as an observation.
    if (ev.type === "fluid_start") {
      const fluidName = (meta.name as string | undefined) ?? ev.label ?? null
      const fluid = intraopFluidConcept({ name: fluidName, concentration: ev.concentration, category: ev.fluidCategory })
      if (fluid && fluid.table !== "drug") {
        const givenOn = isoDate(ev.timestamp)
        const source = `INTRAOP_BLOOD:${fluidName}`
        const volume = numOrNull(ev.volume)
        if (fluid.table === "device") {
          ctx.devices.push({
            device_exposure_id:         nextId(),
            person_id:                  ctx.personId,
            device_concept_id:          fluid.conceptId,
            device_exposure_start_date: givenOn,
            device_exposure_end_date:   endFor(ev, index) ?? givenOn,
            // 2.9.0: when the unit went up and when it was finished.
            device_exposure_start_datetime: isoInstant(ev.timestamp),
            device_exposure_end_datetime:   isoInstant(endAtFor(ev, index)),
            device_type_concept_id:     32817,
            // The CDM column is an integer, and a unit is charted in whole mL.
            quantity:                   volume == null ? null : Math.round(volume),
            device_source_value:        source,
            visit_occurrence_id:        ctx.visitId,
            unit_concept_id:            volume == null ? null : 8587,
            unit_source_value:          volume == null ? null : "mL",
            suggestion_source_value:    suggestionOf(ev),
          })
        }
        ctx.procedures.push({
          procedure_occurrence_id:   nextId(),
          person_id:                 ctx.personId,
          procedure_concept_id:      fluid.table === "device" ? fluid.transfusionConceptId : fluid.conceptId,
          procedure_date:            givenOn,
          procedure_datetime:        isoInstant(ev.timestamp),
          procedure_type_concept_id: 32817,
          modifier_concept_id:       0,
          modifier_source_value:     null,
          procedure_source_value:    source,
          visit_occurrence_id:       ctx.visitId,
          suggestion_source_value:   suggestionOf(ev),
        })
        if (fluid.table === "procedure" && volume != null) {
          ctx.sourceObservation("LOSPOR:BLOOD_PRODUCT_UNIT_ML", fluidName, givenOn, volume)
        }
        bloodUnitRows++
        continue
      }
    }
    const doseSource = ev.type === "infusion_start" ? ev.rate
      : ev.type === "fluid_start" ? ev.volume
        : meta.dose
    // Not `parseFloat(...) || null`: a genuinely zero rate or volume --
    // an infusion charted as running at 0 mL/h while paused -- must
    // survive as 0, not collapse into the same row as no dose recorded.
    const dose = numOrNull(doseSource)
    // A TCI infusion's rate is a target concentration, not a dose: the row
    // carries the amount given, and the targets go beside it as observations.
    const tci = tciFor(ev)
    const drugRoute = ev.drugRoute ?? (meta.drugRoute as string | undefined) ?? (ev.type === "agent_start" ? "INHALATIONAL" : "IV")
    const approximate = meta.timeApproximate === true ? { window: arrestWindow(ev.timestamp) } : null
    // The drug row of such a dose spans the arrest it was given in; this observation says so, so the window is not read as
    // an infusion: the drug, at the start of the window, with the drug row's own source value.
    if (approximate) {
      ctx.sourceObservation("LOSPOR:DRUG_TIME_APPROXIMATE", (meta.name as string | undefined) ?? ev.label ?? null, approximate.window?.start ?? ev.timestamp)
    }
    ctx.drugs.push({
      suggestion_source_value:    suggestionOf(ev),
      drug_exposure_id:           nextId(),
      person_id:                  ctx.personId,
      // The concept resolved when the event was written. It used to be
      // hardcoded 0, so every drug given during a case exported as unmapped
      // while its ATC sat in the row unused — and the same drug listed
      // preoperatively exported mapped.
      drug_concept_id:            namedDrugConcept(nameOf(ev)) ?? ev.standardConceptId ?? 0,
      drug_exposure_start_date:   approximate && approximate.window ? isoDate(approximate.window.start) : isoDate(ev.timestamp),
      // 10.2.0: the moment as well as the day, so a dose can be placed in the case (before induction, at incision,
      // during the arrest). The end likewise, for an infusion, fluid or agent whose stop was charted.
      // A dose tapped during an arrest and charted afterwards has a reconstructed time (timeApproximate): the file never
      // claims its exact time of day. It is exported over the arrest it was given in, or as its day alone when none is found.
      // 10.9.0: when the arrest it was given in is known, such a dose is exported over that arrest -- from its start (the
      // Cardiac arrest or CPR started) to ROSC or Death: given at some moment in that window, which is what is known.
      drug_exposure_start_datetime: approximate ? (approximate.window ? isoInstant(approximate.window.start) : null) : isoInstant(ev.timestamp),
      drug_exposure_end_date:     approximate ? (approximate.window?.end ? isoDate(approximate.window.end) : null) : endFor(ev, index),
      drug_exposure_end_datetime: approximate ? (approximate.window?.end ? isoInstant(approximate.window.end) : null) : isoInstant(endAtFor(ev, index) ?? null),
      // 32818, EHR administration record: this was charted as given, not
      // reported by the patient and not merely prescribed. Same type as
      // premedication below, for the same reason -- both are witnessed
      // administrations -- and different from the preop medication list
      // above, which is self-report. INTRAOP: in the source value is what
      // actually tells this row apart from a premedication of the same
      // drug, since drug_type_concept_id alone cannot: OMOP's Type Concept
      // vocabulary encodes provenance, not clinical phase, and has nothing
      // for "premedication" versus "intraoperative".
      drug_type_concept_id:       32818,
      // The ATC moves into the source value, where source codes belong. It
      // was previously the only place the code appeared, so dropping it
      // from the concept id column without doing this would lose the one
      // identifier an unmapped intraoperative drug still had.
      drug_source_value:          ev.atcCode
        ? `INTRAOP:ATC:${ev.atcCode} - ${(meta.name as string | undefined) ?? ev.label ?? ""}`.trimEnd()
        : `INTRAOP:${(meta.name as string | undefined) ?? ev.label ?? "unknown"}`,
      drug_source_concept_id:     null,
      dose_value:                 tci ? tci.total?.amount ?? null : dose,
      dose_unit_source_value:     tci ? tci.total?.units.amount ?? null : ev.unit ?? (meta.unit as string | undefined) ?? (ev.type === "agent_start" ? "%" : null),
      route_concept_id:           routeConceptFor(drugRoute),
      route_source_value:         drugRoute,
      visit_occurrence_id:        ctx.visitId,
    })
    // 10.8.0: it went on after the case -- the row's end is the end of anaesthesia, not of the drug.
    if (continuesAfterCase(ev, index)) ctx.sourceObservation("LOSPOR:CONTINUES_AFTER_CASE", String((meta.name as string | undefined) ?? ev.label ?? ""), endAtFor(ev, index) ?? ev.timestamp, null)
    // An infusion's two rates (2026-10-18): the dose rate is the row above;
    // the pump rate and the syringe it was worked out from go beside it.
    if (ev.type === "infusion_start") {
      const pumpRate = numOrNull(meta.volumeRateMlPerHour)
      const syringe = ev.concentration ?? (typeof meta.concentration === "string" ? meta.concentration : null)
      if (pumpRate != null) ctx.sourceObservation("LOSPOR:INFUSION_PUMP_RATE_ML_PER_HOUR", String(pumpRate), ev.timestamp, pumpRate)
      if (syringe) ctx.sourceObservation("LOSPOR:INFUSION_STRENGTH", syringe, ev.timestamp, null)
      if (tci) {
        const on = ev.timestamp
        ctx.sourceObservation("LOSPOR:TCI_MODEL", tci.model, on, null)
        ctx.sourceObservation("LOSPOR:TCI_SITE", tci.site, on, null)
        if (typeof tci.opioids === "boolean") ctx.sourceObservation("LOSPOR:TCI_WITH_OPIOIDS", String(tci.opioids), on, null)
        for (const target of tci.targets) {
          ctx.sourceObservation("LOSPOR:TCI_TARGET", String(target.target), new Date(target.atMs), target.target)
        }
        if (tci.total?.calculated != null) ctx.sourceObservation("LOSPOR:TCI_TOTAL_CALCULATED", String(tci.total.calculated), on, tci.total.calculated)
        if (tci.total?.pump != null) ctx.sourceObservation("LOSPOR:TCI_TOTAL_PUMP", String(tci.total.pump), on, tci.total.pump)
        // Entered in mL with no syringe strength: kept as the volume it is, not dropped (2026-10-19).
        if (tci.total?.pumpNeedsStrength && tci.total.volumeMl != null) ctx.sourceObservation("LOSPOR:TCI_TOTAL_PUMP_ML", String(tci.total.volumeMl), on, tci.total.volumeMl)
      }
    }
    if (ev.type === "drug") {
      const concentration = ev.concentration
        ?? formatCanonicalConcentration(ev.concentrationValue, ev.concentrationUnit)
      // Third element is the numeric form where the text is a rendering of
      // a number: "0.5%" is a concentration of 0.5, and a preset version is
      // an ordinal a researcher may want to compare rather than match.
      const auditObservations: Array<[string, string | null | undefined, number | null]> = [
        ["LOSPOR:DRUG_CONCENTRATION", concentration, ev.concentrationValue ?? null],
        ["LOSPOR:DRUG_FORMULATION", ev.formulation, null],
        // 2.9.0: which rule, preset and dose method produced the number is
        // provenance about the software, not a fact about the patient; it stays
        // in LOSPOR's own event audit and no longer leaves as an observation.
      ]
      for (const [source, value, numericValue] of auditObservations) {
        if (!value) continue
        ctx.sourceObservation(source, value, ev.timestamp, numericValue)
      }
      if (ev.calculationWeightKg != null) {
        ctx.measurements.push({
          measurement_id: nextId(),
          person_id: ctx.personId,
          measurement_concept_id: 0,
          measurement_date: isoDate(ev.timestamp),
          measurement_datetime: isoInstant(ev.timestamp),
          measurement_type_concept_id: 32817,
          value_as_number: ev.calculationWeightKg,
          value_as_concept_id: null,
          // 9529, UCUM kg. The measurement concept stays 0 -- no vocabulary
          // codes "the weight a dose was calculated from" as distinct from
          // body weight itself -- but the value is still genuinely
          // kilograms, so the unit is coded regardless.
          unit_concept_id: 9529,
          unit_source_value: "kg",
          measurement_source_value: "LOSPOR:DOSE_CALCULATION_WEIGHT_KG",
          // Vitals carry no source text and no laboratory reference range.
          value_source_value:        null,
          range_low:                 null,
          range_high:                null,
          visit_occurrence_id: ctx.visitId,
        })
      }
    }
  }

  for (const prem of ia.premedicationRows ?? []) {
    ctx.trackMapping(prem.mappingStatus)
    const dose = numOrNull(prem.dose)
    // No clock time, only when relative to the operation: the day before is
    // D-1, the morning before surgery is D. Earlier records said "evening".
    const phase = premedicationPhaseOf(prem.phase)
    const givenOn = phase ? premedicationDate(ctx.startDate, phase) ?? ctx.startDate : ctx.startDate
    ctx.drugs.push({
      drug_exposure_id: nextId(), person_id: ctx.personId,
      drug_concept_id: namedDrugConcept(prem.inn) ?? prem.standardConceptId ?? 0,
      drug_exposure_start_date: givenOn,
      drug_exposure_start_datetime: null,
      // A single administration, not an interval: no end to record.
      drug_exposure_end_date: null,
      drug_exposure_end_datetime: null,
      // 32818, EHR administration record -- see the intraop site for why
      // this is the same type as an intraop dose and not the preop
      // medication list, and why PREMED: below, not this column, is what
      // actually separates the two.
      drug_type_concept_id: 32818,
      // Same correction as the other two drug sites: the ATC is source text
      // and belongs in the source value, not in a numeric concept column.
      // PREMED: is what tells this row apart from an intraop dose of the
      // same drug once both share drug_type_concept_id 32818 -- without it,
      // midazolam given at induction and midazolam given as premedication
      // would be the same string.
      drug_source_value: prem.atcCode
        ? `PREMED:ATC:${prem.atcCode} - ${prem.nameRaw}`
        : `PREMED:${prem.nameRaw}`,
      drug_source_concept_id: null,
      dose_value: dose,
      dose_unit_source_value: doseUnitOf(prem.dose),
      route_concept_id: routeConceptFor(prem.route),
      route_source_value: prem.route,
      visit_occurrence_id: ctx.visitId,
    })
    ctx.sourceObservation("LOSPOR:PREMEDICATION_PHASE", phase ?? prem.phase, givenOn)
    // 4169397, Premedication for anesthetic procedure. A fact alongside
    // the drug row above, not a replacement for it: the drug row says
    // which substance and dose, this says the clinical act of
    // premedicating happened. One per row, matching the one-event-one-row
    // pattern used everywhere else in this file.
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      4169397,
      procedure_date:            givenOn,
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      procedure_source_value:    "LOSPOR:PREMEDICATION",
      visit_occurrence_id:       ctx.visitId,
    })
  }

  // Same duplication problem as the anaesthesia technique above: "Art
  // line in"/"CVC in"/"PICC" name no specific site, so they can only
  // refine a vascular-access row unambiguously when exactly one line of
  // that family exists on the case. Two arterial lines (e.g. one
  // pre-existing, one placed) leave it unclear which the marker timed.
  const ARTERIAL_LINE_CONCEPTS = new Set([4311043, 4051187, 4052409, 4052408, 4049830, 4050420])
  const CENTRAL_VENOUS_CONCEPTS = new Set([4052413, 4051188, 4052414, 4052415, 4050424, 4052416])
  const vascularAccessLines = ia.vascularAccessRows ?? []
  const vascularAccessConcept = (line: typeof vascularAccessLines[number]) =>
    line.standardConceptId ?? vascularAccessConceptFor(line.site)
  const arterialLines = vascularAccessLines.filter(l => ARTERIAL_LINE_CONCEPTS.has(vascularAccessConcept(l)))
  const centralVenousLines = vascularAccessLines.filter(l => CENTRAL_VENOUS_CONCEPTS.has(vascularAccessConcept(l)))
  const piccLines = vascularAccessLines.filter(l => vascularAccessConcept(l) === 4322380)
  const artLineInTs = arterialLines.length === 1 ? clinicalEventTimestamp("Art line in") : undefined
  const cvcInTs = centralVenousLines.length === 1 ? clinicalEventTimestamp("CVC in") : undefined
  const piccInTs = piccLines.length === 1 ? clinicalEventTimestamp("PICC") : undefined
  // 10.11.0: an intraosseous access is a line of its own. Its row is the line's; the bare event row below is only for a case with no line.
  const IO_ACCESS_CONCEPT = 4257889
  const ioLines = vascularAccessLines.filter(l => vascularAccessConcept(l) === IO_ACCESS_CONCEPT)
  const ioInTs = ioLines.length === 1 ? clinicalEventTimestamp("IO access") : undefined

  for (const line of vascularAccessLines) {
    const resolvedConcept = vascularAccessConcept(line)
    // 10.2.0: the line's own time in, when it was charted; else the one matching marker, as before.
    const preciseTs = enteredAt(line.insertedAt?.toISOString?.() ?? null)
      ?? (ARTERIAL_LINE_CONCEPTS.has(resolvedConcept) ? artLineInTs
        : CENTRAL_VENOUS_CONCEPTS.has(resolvedConcept) ? cvcInTs
        : resolvedConcept === 4322380 ? piccInTs
        : resolvedConcept === IO_ACCESS_CONCEPT ? ioInTs
        : undefined)
    const lineSource = `VASCULAR_ACCESS:${line.siteLabel ?? line.site ?? "unknown"}${line.size ? ` ${line.size}${line.sizeUnit ?? ""}` : ""}`
    if (line.preexisting) {
      // The line was already in the patient. Emitting a
      // procedure_occurrence for it would credit this team with an
      // insertion somebody else performed -- the exact fault the comment
      // here used to describe while the code went on doing it anyway.
      //
      // Stated instead as a history, the same decomposition
      // presentsIntubated uses: 1340204 (History of event) answered with
      // the line's own concept. So "history of: insertion of arterial
      // catheter", which is true and does not overstate the work.
      ctx.sourceObservation(lineSource, true, ctx.startDate, null, 1340204, resolvedConcept)
    } else {
      ctx.procedures.push({
        procedure_occurrence_id: nextId(), person_id: ctx.personId,
        // The site is coded from the catalogue when relational-sync has not
        // already resolved one, so a radial arterial line and an internal
        // jugular central line stop sharing concept 0. The exact site the
        // anaesthetist chose stays in the source value either way.
        procedure_concept_id: resolvedConcept,
        procedure_date: preciseTs ? isoDate(preciseTs) : ctx.startDate,
        procedure_datetime: isoInstant(preciseTs),
        procedure_type_concept_id: 32817,
        modifier_concept_id:       0,
        modifier_source_value:     null,
        procedure_source_value: lineSource,
        visit_occurrence_id: ctx.visitId,
      })
    }
    // 10.2.0: a line that failed stays on the record, pre-existing or placed
    // here. Its insertion (or history) stands; the failure is its own
    // observation, at the time it failed.
    if (line.failed) {
      ctx.sourceObservation(`${lineSource}:failed`, true, line.failedAt ? new Date(line.failedAt) : ctx.startDate)
    }
    // Depth and lumen count were selected and discarded. The pre-existing
    // flag is kept alongside the coded history above: it is the per-line
    // answer including its negative, which the history row cannot state
    // because it only exists when the answer is yes.
    const lineKey = line.siteLabel ?? line.site ?? "unknown"
    if (line.depthCm) ctx.sourceObservation("LOSPOR:VASCULAR_ACCESS_DEPTH_CM", `${lineKey}=${line.depthCm}`, ctx.startDate, Number(line.depthCm))
    if (line.lumens) ctx.sourceObservation("LOSPOR:VASCULAR_ACCESS_LUMENS", `${lineKey}=${line.lumens}`, ctx.startDate, Number(line.lumens))
    ctx.sourceObservation("LOSPOR:VASCULAR_ACCESS_PREEXISTING", `${lineKey}=${line.preexisting}`, ctx.startDate)
  }

  // PA catheter and IO access have no counterpart elsewhere in the
  // export -- vascularAccessRows has no site for either -- so these are
  // new rows, not refinements, with the marker's own timestamp since it
  // is the only source of one.
  const paCathTs = clinicalEventTimestamp("PA cath")
  if (paCathTs) {
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      // 4052529, Pulmonary artery catheter insertion via jugular vein --
      // SNOMED has no route-unqualified concept, and jugular is coded by
      // product decision as the default route; the source value carries
      // no route detail either, since the event does not capture one.
      procedure_concept_id:      4052529,
      procedure_date:            isoDate(paCathTs),
      procedure_datetime:        isoInstant(paCathTs),
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      procedure_source_value:    "INTRAOP_EVENT:PA cath",
      visit_occurrence_id:       ctx.visitId,
    })
  }
  const ioAccessTs = clinicalEventTimestamp("IO access")
  if (ioAccessTs && ioLines.length === 0) {
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      4257889, // Insertion of needle for intraosseous infusion
      procedure_date:            isoDate(ioAccessTs),
      procedure_datetime:        isoInstant(ioAccessTs),
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      procedure_source_value:    "INTRAOP_EVENT:IO access",
      visit_occurrence_id:       ctx.visitId,
    })
  }

  // Fluid totals as observations. Millilitres given: a quantity, and one
  // that is routinely summed across a cohort.
  ctx.sourceObservation("LOSPOR:CRYSTALLOIDS_ML", ia.crystalloidsMl, ctx.endDate)
  ctx.sourceObservation("LOSPOR:COLLOIDS_ML", ia.colloidsMl, ctx.endDate)
  ctx.sourceObservation("LOSPOR:BLOOD_PRODUCTS_ML", ia.bloodMl, ctx.endDate)
  ctx.sourceObservation("LOSPOR:DRUG_INFUSIONS_ML", ia.infusionsMl ?? null, ctx.endDate)

  // The volume stays uncoded above -- PROCEDURE_OCCURRENCE has no volume
  // or unit column to put it in, in this export or in the CDM's own
  // spec, where the nearest field is an integer "quantity" meant for a
  // repeat count, not a continuous measurement. What can be coded here is
  // the separate fact that an administration of this kind happened, so
  // these are additional rows, not a replacement for the mL figures.
  //
  // Only when the volume is a recorded positive number: a colloidsMl of 0
  // is a documented "none given", and a row asserting the procedure
  // occurred would misstate that.
  const administrationOccurred = (v: unknown) => (numOrNull(v) ?? 0) > 0
  const emitAdministration = (source: string, conceptId: number) => {
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      conceptId,
      procedure_date:            ctx.endDate,
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      procedure_source_value:    source,
      visit_occurrence_id:       ctx.visitId,
    })
  }
  // Not crystalloids: SNOMED names the specific fluid -- Hartmann's,
  // dextrose, saline -- and this field is a pooled total that does not
  // say which. Every candidate concept would assert a fluid that may not
  // be the one actually given, and 4030886 (Intravenous infusion) is true
  // of every drug, colloid and blood product too, so it would say nothing
  // that distinguishes a crystalloid from anything else. No concept here
  // is more honest than a wrong or a meaningless one.
  if (administrationOccurred(ia.colloidsMl)) {
    emitAdministration("LOSPOR:COLLOID_ADMINISTRATION", 44790654)
  }
  // Only for a record with no units of its own, such as an older case that
  // kept the total alone: otherwise each unit already has its transfusion.
  if (bloodUnitRows === 0 && administrationOccurred(ia.bloodMl)) {
    emitAdministration("LOSPOR:BLOOD_PRODUCT_TRANSFUSION", 4024656)
  }
  // 3014315, unqualified. Not the 1-hour or 8-hour variants, which assert
  // a collection window this records nothing about -- what is stored is a
  // case total.
  ctx.sourceMeasurement("LOSPOR:URINE_OUTPUT_ML", ia.urineMl, 3014315, 8587, "mL", ctx.endDate)
  // 4254486, Estimated blood loss (SNOMED, Observation domain), in mL (8587),
  // at the end of the case: it is the estimate for the whole case.
  ctx.sourceObservation("LOSPOR:BLOOD_LOSS_ML", ia.bloodLossMl, ctx.endDateTime ? new Date(ctx.endDateTime) : ctx.endDate,
    numOrNull(ia.bloodLossMl), 4254486, 0, 8587, "mL")


  // ── Lab draws taken during the case -> MEASUREMENT ────────────────────
  // The same emission path preoperative labs use. Each row carries its own
  // `takenAt`, so a gas at induction and one after transfusion land on the
  // timeline where they happened; the case start is only the fallback for
  // a draw whose time was never recorded.
  ctx.emitLabRows(ia.labRows ?? [], ctx.startDate)

  // Shocks (10.1.0): each is a PROCEDURE_OCCURRENCE -- 4204802 (Direct current
  // defibrillation) unsynchronised, 4078793 (Direct current cardioversion)
  // synchronised -- with its energy as a MEASUREMENT beside it. No standard
  // concept means "energy delivered" (LOINC 88667-1 is the device's maximum,
  // a different fact), so the measurement is concept 0 with its value in
  // joules (UCUM 9522), tied to its procedure by the same instant and source.
  for (const shock of (c.events ?? []).filter(event => event.type === "defibrillation")) {
    const synchronised = shock.label === "Cardioversion"
    const source = `INTRAOP_EVENT:${synchronised ? "Cardioversion" : "Defibrillation"}`
    ctx.procedures.push({
      procedure_occurrence_id:   nextId(),
      person_id:                 ctx.personId,
      procedure_concept_id:      synchronised ? 4078793 : 4204802,
      procedure_date:            isoDate(shock.timestamp),
      procedure_datetime:        isoInstant(shock.timestamp),
      procedure_type_concept_id: 32817,
      modifier_concept_id:       0,
      modifier_source_value:     null,
      procedure_source_value:    source,
      visit_occurrence_id:       ctx.visitId,
      suggestion_source_value:   suggestionOf(shock),
    })
    const joules = Number(shock.value)
    if (Number.isFinite(joules) && joules > 0) {
      ctx.measurements.push({
        measurement_id:              nextId(),
        person_id:                   ctx.personId,
        measurement_concept_id:      0,
        measurement_date:            isoDate(shock.timestamp),
        measurement_datetime:        isoInstant(shock.timestamp),
        measurement_type_concept_id: 32817,
        value_as_number:             joules,
        value_as_concept_id:         null,
        unit_concept_id:             9522,
        unit_source_value:           "J",
        measurement_source_value:    `${source}:energy`,
        value_source_value:          `${joules} J`,
        range_low:                   null,
        range_high:                  null,
        visit_occurrence_id:         ctx.visitId,
        suggestion_source_value:     suggestionOf(shock),
      })
    }
  }

  // A reintubation that has its own airway entry is already counted above, as the placement of that tube.
  const ettEntries = airwayEntries.filter(entry => entry.device === "ORAL_ETT" || entry.device === "NASAL_ETT")
  const placedByEntry = (ev: { timestamp: Date; metadataJson?: unknown }): boolean => {
    const id = (ev.metadataJson as { id?: unknown } | null | undefined)?.id
    return ettEntries.some(entry => (typeof id === "string" && entry.sourceEventId === id)
      || (entry.insertedAt != null && Date.parse(entry.insertedAt) === ev.timestamp.getTime()))
  }
  mapResuscitationAndJetToOmop(ctx, c, placedByEntry)
}

/**
 * The 10.2.0 events: the resuscitation outcome, front-of-neck access,
 * reintubation, the malignant hyperthermia actions, a death in theatre and
 * jet ventilation. Each occurrence is its own row, at its own time, carrying
 * the suggestion it came from.
 *
 * Concepts checked against Athena (2026-11-02). Charcoal filters and ROSB have
 * no concept: their rows are concept 0 with the name kept in the source value.
 */
/**
 * The arrest an instant falls in (10.9.0), read as Core reads it for the cards and the spreading of the doses: each "Cardiac
 * arrest" is its own episode; a "CPR started" with no arrest open is one too (withImpliedArrest); an arrest logged after such
 * a CPR is the same episode. The window runs from the latest such start at or before the instant, after the last ROSC or
 * Death before it, to the ROSC or Death that ends it (null while none is charted). Null when no arrest had begun by then.
 */
function arrestWindowOf(c: CaseRow): (at: Date) => { start: Date; end: Date | null } | null {
  const log: LogEvent[] = []
  ;(c.events ?? []).forEach((ev, index) => {
    if (!ev.label || !Number.isFinite(ev.timestamp.getTime())) return
    if (ev.type === "clinical_event" || ev.type === "complication") log.push({ id: `event-${index}`, ts: ev.timestamp.toISOString(), type: ev.type, label: ev.label } as LogEvent)
  })
  ;(c.complications ?? []).forEach((complication, index) => {
    const at = complication.timestamp?.getTime()
    if (complication.label === "Cardiac arrest" && at != null && Number.isFinite(at)) {
      log.push({ id: `complication-${index}`, ts: new Date(at).toISOString(), type: "complication", label: "Cardiac arrest" } as LogEvent)
    }
  })
  const starts = withImpliedArrest(log)
    .filter(event => event.label === "Cardiac arrest")
    .map(event => Date.parse(event.ts))
    .sort((x, y) => x - y)
  const ends = log
    .filter(event => event.type === "clinical_event" && (event.label === "ROSC" || event.label === "Death (exitus letalis)"))
    .map(event => Date.parse(event.ts))
    .sort((x, y) => x - y)
  return (instant: Date) => {
    const at = instant.getTime()
    const lastEnd = ends.filter(end => end < at).pop() ?? -Infinity
    const start = starts.filter(candidate => candidate > lastEnd && candidate <= at).pop()
    if (start == null) return null
    const end = ends.find(candidate => candidate >= at) ?? null
    return { start: new Date(start), end: end == null ? null : new Date(end) }
  }
}

function mapResuscitationAndJetToOmop(ctx: CaseMapperCtx, c: CaseRow, placedByEntry: (ev: { timestamp: Date; metadataJson?: unknown }) => boolean): void {
  const events = c.events ?? []
  const PROCEDURES: Record<string, number> = {
    "CPR started": 4232320,            // Cardiopulmonary resuscitation
    "Reintubation": 4013354,           // Insertion of endotracheal tube
    "Cricothyrotomy": 37206251,        // Scalpel bougie cricothyroidotomy
    "Needle cricothyrotomy": 37205949, // Cannula cricothyroidotomy
    "Active cooling started": 4086433, // Active cooling of patient
    "Charcoal filters fitted": 0,
  }
  const procedure = (ev: typeof events[number], conceptId: number, source: string) => ctx.procedures.push({
    procedure_occurrence_id:   nextId(),
    person_id:                 ctx.personId,
    procedure_concept_id:      conceptId,
    procedure_date:            isoDate(ev.timestamp),
    procedure_datetime:        isoInstant(ev.timestamp),
    procedure_type_concept_id: 32817,
    modifier_concept_id:       0,
    modifier_source_value:     null,
    procedure_source_value:    source,
    visit_occurrence_id:       ctx.visitId,
    suggestion_source_value:   suggestionOf(ev),
  })
  const observation = (ev: typeof events[number], source: string, conceptId: number) => {
    ctx.sourceObservation(source, true, ev.timestamp, null, conceptId)
    const row = ctx.observations[ctx.observations.length - 1]
    if (row) row.suggestion_source_value = suggestionOf(ev)
  }

  for (const ev of events) {
    if (ev.type !== "clinical_event" || !ev.label) continue
    const source = `INTRAOP_EVENT:${ev.label}`
    if (ev.label === "Reintubation" && placedByEntry(ev)) continue
    if (ev.label in PROCEDURES) procedure(ev, PROCEDURES[ev.label]!, source)
    else if (ev.label === "ROSC") {
      // 44791216 Return of spontaneous circulation: a Condition-domain finding.
      ctx.conditions.push({
        condition_occurrence_id:  nextId(),
        person_id:                ctx.personId,
        condition_concept_id:     44791216,
        condition_start_date:     isoDate(ev.timestamp) ?? ctx.startDate,
        condition_start_datetime: isoInstant(ev.timestamp),
        condition_end_date:       null,
        condition_end_datetime:   null,
        condition_type_concept_id: 32817,
        condition_source_value:   source,
        visit_occurrence_id:      ctx.visitId,
        suggestion_source_value:  suggestionOf(ev),
      })
    } else if (ev.label === "ROSB") observation(ev, source, 0)
  }

  // A death in theatre: the CDM DEATH record (once per person, at the first
  // Death charted) and the event itself as 4306655 Death.
  const deaths = events.filter(ev => ev.type === "clinical_event" && ev.label === "Death (exitus letalis)")
  for (const ev of deaths) observation(ev, "INTRAOP_EVENT:Death (exitus letalis)", 4306655)
  const death = deaths[0]
  const deathDate = death ? isoDate(death.timestamp) ?? ctx.startDate : null
  if (death && deathDate && !ctx.deaths.some(row => row.person_id === ctx.personId)) {
    ctx.deaths.push({
      person_id:               ctx.personId,
      death_date:              deathDate,
      death_datetime:          isoInstant(death.timestamp),
      death_type_concept_id:   32817,
      cause_concept_id:        0,
      cause_source_value:      null,
      cause_source_concept_id: 0,
    })
  }

  // Jet ventilation: 4168475 Jet ventilation procedure at each start, with
  // its driving pressure (UCUM 9464 bar) and rate (8541 per minute) as
  // measurements at the start and at every change. No standard concept
  // names either setting, so they are concept 0 with the name in the source.
  for (const ev of events) {
    if (ev.type !== "jet_start" && ev.type !== "jet_change") continue
    const meta = (ev.metadataJson ?? {}) as Record<string, unknown>
    if (ev.type === "jet_start") procedure(ev, 4168475, "INTRAOP_JET")
    const setting = (name: string, value: unknown, unitConceptId: number, unit: string) => {
      const number = typeof value === "number" && Number.isFinite(value) ? value : null
      if (number == null) return
      ctx.measurements.push({
        measurement_id:              nextId(),
        person_id:                   ctx.personId,
        measurement_concept_id:      0,
        measurement_date:            isoDate(ev.timestamp),
        measurement_datetime:        isoInstant(ev.timestamp),
        measurement_type_concept_id: 32817,
        value_as_number:             number,
        value_as_concept_id:         null,
        unit_concept_id:             unitConceptId,
        unit_source_value:           unit,
        measurement_source_value:    `INTRAOP_JET:${name}`,
        value_source_value:          `${number} ${unit}`,
        range_low:                   null,
        range_high:                  null,
        visit_occurrence_id:         ctx.visitId,
        suggestion_source_value:     suggestionOf(ev),
      })
    }
    setting("driving_pressure", meta.jetPressureBar, 9464, "bar")
    setting("rate", meta.jetRate, 8541, "/min")
  }
}

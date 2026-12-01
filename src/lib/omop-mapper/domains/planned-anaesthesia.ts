import { normalizePlannedAnaesthesia } from "@lospor/core/preop-plan"
import type { CaseMapperCtx } from "../case-context"
import type { CaseRow } from "../types"
import { isoDate } from "../date-helpers"
import { nextId } from "../ids"
import { AIRWAY_DEVICE_CONCEPTS, AIRWAY_TOOL_CONCEPTS, techniqueConceptFor, vascularAccessConceptFor } from "../concepts"

/** SNOMED 405613005 "Planned procedure": the same concept the planned operation is exported under. */
export const PLANNED_PROCEDURE_CONCEPT = 4226140
/**
 * SNOMED 40617009 "Artificial ventilation" (Procedure). The plan says only that
 * ventilation after the operation is planned, not how, so the broad concept is the
 * honest one; the source value says it is the planned postoperative kind.
 */
export const PLANNED_POSTOP_VENTILATION_CONCEPT = 4230167

/**
 * The anaesthesia planned at the preoperative visit (10.10.0) -> OBSERVATION.
 *
 * A plan is not an action, so as with the planned operation these are observations of
 * "Planned procedure" and never PROCEDURE_OCCURRENCE or DEVICE_EXPOSURE rows: what was
 * done leaves from the intraoperative record. The plan uses the same menus and codes
 * the intraoperative record uses, so each planned item resolves to the SAME concept as
 * its performed counterpart. A researcher can set the two side by side: a spinal planned
 * and general given, a central line planned and none placed, ventilation not planned and
 * needed.
 *
 * One row per planned item, the item's concept as the value, the menu code in the source
 * value. A menu code with no concept of its own keeps its row with value concept 0, as
 * everywhere else, so the gap is visible rather than dropped.
 *
 * Free text never leaves: a hospital's own option ("OTHER:...") is exported as the bare
 * word OTHER, with no concept. Size and depth of a planned line are not exported, and
 * neither is the line's typed site label; the site code is the fact.
 */
export function mapPlannedAnaesthesiaToOmop(ctx: CaseMapperCtx, c: CaseRow, preop: NonNullable<CaseRow["preop"]>): void {
  const plan = normalizePlannedAnaesthesia(preop.plannedAnaesthesia)
  const date = isoDate(c.createdAt)
  const row = (kind: string, code: string, valueConceptId: number) => {
    // A hospital's own menu entry carries typed text after "OTHER:", which must not leave.
    const safe = code.startsWith("OTHER:") ? "OTHER" : code
    ctx.observations.push({
      observation_id: nextId(), person_id: ctx.personId,
      observation_concept_id: PLANNED_PROCEDURE_CONCEPT, observation_date: date, observation_type_concept_id: 32817,
      value_as_number: null, value_as_string: safe === "OTHER" ? null : safe,
      value_as_concept_id: safe === "OTHER" ? 0 : valueConceptId,
      qualifier_concept_id: 0, qualifier_source_value: null, unit_concept_id: 0, unit_source_value: null,
      observation_source_value: `LOSPOR:PLANNED_ANAESTHESIA:${kind}:${safe}`, visit_occurrence_id: ctx.visitId,
    })
  }

  for (const code of plan.techniques) row("TECHNIQUE", code, techniqueConceptFor(code))
  for (const code of plan.airwayDevices) row("AIRWAY_DEVICE", code, AIRWAY_DEVICE_CONCEPTS[code] ?? 0)
  for (const code of plan.airwayTools) row("AIRWAY_TOOL", code, AIRWAY_TOOL_CONCEPTS[code] ?? 0)
  for (const access of plan.vascularAccesses) row("VASCULAR_ACCESS", access.site, vascularAccessConceptFor(access.site))
  if (plan.postopVentilation) row("POSTOP_VENTILATION", "YES", PLANNED_POSTOP_VENTILATION_CONCEPT)
}

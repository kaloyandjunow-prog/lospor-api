import { describe, expect, it } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { ASA_SUGGESTION_RULES_VERSION } from "@lospor/core/asa"
import { mapPreop, mapPreopUpdate, mapIntraop, mapIntraopUpdate } from "./_mappers"

describe("mapPreop — mobile/legacy aliases → canonical fields", () => {
  it("maps ulbt / difficultAirway / familyProblems aliases", () => {
    const r = mapPreop({ ulbt: "II", difficultAirway: true, familyProblems: true, familyProblemNotes: "MH risk" })
    expect(r.upperLipBiteTest).toBe("CLASS_II")
    expect(r.difficultAirwayHistory).toBe(true)
    expect(r.familyAnesthesiaProblems).toBe(true)
    expect(r.familyAnesthesiaDetails).toBe("MH risk")
  })

  it("drops family details when there is no family problem", () => {
    const r = mapPreop({ familyProblems: false, familyProblemNotes: "ignored" })
    expect(r.familyAnesthesiaProblems).toBe(false)
    expect(r.familyAnesthesiaDetails).toBeNull()
  })
})

describe("mapPreop — BMI validation", () => {
  it("computes BMI from height+weight when none supplied", () => {
    const r = mapPreop({ heightCm: 180, weightKg: 80 })
    expect(r.bmi).toBeCloseTo(24.69, 1)
  })
  it("keeps a client BMI within 10% of computed", () => {
    const r = mapPreop({ heightCm: 180, weightKg: 80, bmi: 24.7 })
    expect(r.bmi).toBe(24.7)
  })
  it("discards a client BMI that diverges >10%", () => {
    const r = mapPreop({ heightCm: 180, weightKg: 80, bmi: 50 })
    expect(r.bmi).toBeCloseTo(24.69, 1)
  })
  it("BMI null when biometrics missing", () => {
    expect(mapPreop({}).bmi).toBeNull()
  })
})

describe("mapPreop — biometrics + enums + structured lists", () => {
  it("uses null (not 0) for missing biometrics and UNKNOWN for missing sex", () => {
    const r = mapPreop({})
    expect(r.ageYears).toBeNull()
    expect(r.heightCm).toBeNull()
    expect(r.weightKg).toBeNull()
    // Not OTHER: "nobody recorded it" and "recorded as other" are different
    // facts, and a research register must not merge them.
    expect(r.sex).toBe("UNKNOWN")
  })

  it("keeps an explicitly recorded OTHER distinct from unrecorded", () => {
    expect(mapPreop({ sex: "OTHER" }).sex).toBe("OTHER")
    expect(mapPreop({}).sex).toBe("UNKNOWN")
  })

  it("validates blood-type enum", () => {
    expect(mapPreop({ bloodType: "A" }).bloodType).toBe("A")
    expect(mapPreop({ bloodType: "Z" }).bloodType).toBeNull()
  })

  it("builds legacy strings + JSON columns + icdCode from diagnoses/procedures", () => {
    const r = mapPreop({
      diagnoses: [{ label: "Appendicitis", sub: "K35.8" }],
      procedures: [{ label: "Appendectomy", code: "0DTJ4ZZ" }],
    })
    expect(r.diagnosis).toBe("Appendicitis")
    expect(r.plannedProcedure).toBe("Appendectomy")
    expect(r.icdCode).toBe("K35.8")
    expect(Array.isArray(r.diagnosesJson)).toBe(true)
  })

  it("uses Prisma.JsonNull for empty diagnosis/procedure arrays", () => {
    const r = mapPreop({})
    expect(r.diagnosesJson).toBe(Prisma.JsonNull)
    expect(r.proceduresJson).toBe(Prisma.JsonNull)
    expect(r.diagnosis).toBe("")
  })

  it("serializes tagged medication lists to JSON storage", () => {
    const r = mapPreop({ currentMedications: [{ label: "Aspirin", atcCode: "B01AC06" }] })
    expect(typeof r.currentMedications).toBe("string")
    expect(JSON.parse(r.currentMedications as string)[0]).toMatchObject({ label: "Aspirin", atcCode: "B01AC06" })
  })

  it("preserves per-item clinical source through the medication/allergy rebuild", () => {
    // taggedListToStorage rebuilds each item from a fixed key list, so a new
    // key silently drops unless named — this pins that `source` survives for
    // both currentMedications and allergyDetails (allergies must be true for
    // allergyDetails to reach storage at all).
    const r = mapPreop({
      currentMedications: [{ label: "Aspirin", atcCode: "B01AC06", source: "ai-scan" }],
      allergies: true,
      allergyDetails: [{ label: "Penicillin", source: "manual" }],
    })
    expect(JSON.parse(r.currentMedications as string)[0]).toMatchObject({ label: "Aspirin", source: "ai-scan" })
    expect(JSON.parse(r.allergyDetails as string)[0]).toMatchObject({ label: "Penicillin", source: "manual" })
  })
})

// ── Start/end times ──────────────────────────────────────────────────────────
//
// Two bugs shared one cause: the column could not express "not started yet", so
// the code faked it as midnight — and a JS Date is always truthy, so every
// `if (startTime)` guard in the app passed for a case nobody had started. On the
// web that locked the Timing field to "00:00" with no way back.
//
// The second, quieter half: a bare wall clock has no timezone, so it could not
// be compared against event timestamps, which are real instants.

/**
 * The API used to store whatever rcriScore/apfelScore/stopBangScore a client
 * sent, unchecked against the individual factors beside it -- a stale,
 * buggy, or tampered client could persist a total inconsistent with its own
 * recorded answers. Pediatric POVOC/COLDS were already derived server-side;
 * these three now are too.
 */
describe("mapPreop — adult risk totals are derived server-side, not trusted from the client", () => {
  it("ignores whatever total the client sent and recomputes it from the factors", () => {
    const r = mapPreop({
      sex: "MALE",
      highRiskSurgery: true,
      rcriIschemicHeart: true,
      // A client-supplied total that does not match the two factors above.
      rcriScore: 99,
    })
    expect(r.rcriScore).toBe(2)
  })

  it("scores an adult record with nothing else answered as zero, not null", () => {
    expect(mapPreop({}).rcriScore).toBe(0)
    expect(mapPreop({}).apfelScore).toBe(0)
    expect(mapPreop({}).stopBangScore).toBe(0)
  })

  it("stores no adult score for a pediatric record", () => {
    const r = mapPreop({ clinicalMode: "PEDIATRIC", sex: "FEMALE", smoking: false })
    expect(r.rcriScore).toBeNull()
    expect(r.apfelScore).toBeNull()
    expect(r.stopBangScore).toBeNull()
  })

  /**
   * `smoking` is tri-state and the Apfel factor is "non-smoker" -- the
   * negation of the question actually asked. Treating an unanswered `null` as
   * a confirmed non-smoker awarded a real point to a question nobody had
   * answered, silently inflating the stored score.
   */
  it("never awards the Apfel non-smoker point to an unanswered smoking question", () => {
    expect(mapPreop({ sex: "MALE" }).apfelScore).toBe(0)
    expect(mapPreop({ sex: "MALE", smoking: null }).apfelScore).toBe(0)
    expect(mapPreop({ sex: "MALE", smoking: true }).apfelScore).toBe(0)
    expect(mapPreop({ sex: "MALE", smoking: false }).apfelScore).toBe(1)
  })

  // Gupta is now derived from its stored inputs where it is shown or
  // exported (lib/preop/gupta-record.ts); a client-sent total is not stored.
  it("ignores a client-sent gutaScore", () => {
    expect(mapPreop({ gutaScore: 42 }).gutaScore).toBeNull()
  })
})

describe("mapPreop — the ASA suggestion is stored beside the class chosen", () => {
  it("records the suggested class, its deciding rules and the rule version", () => {
    const r = mapPreop({ heightCm: 175, weightKg: 70, asaScore: "II", comorbidities: [{ label: "COPD", code: "J44.9" }, { label: "Hypertension", code: "I10" }] })
    expect(r.asaSuggestedScore).toBe("III")
    expect(r.asaSuggestionReasons).toEqual(["copd"])
    expect(r.asaSuggestionRulesVersion).toBe(ASA_SUGGESTION_RULES_VERSION)
    expect(r.asaScore).toBe("II")
  })

  it("records no suggestion when there is nothing to base one on", () => {
    const r = mapPreop({ heightCm: 175, weightKg: 70, comorbidities: [] })
    expect(r.asaSuggestedScore).toBeNull()
    expect(r.asaSuggestionReasons).toEqual([])
    expect(r.asaSuggestionRulesVersion).toBeNull()
  })

  it("reads the severe conditions among the diagnoses, sent or stored (10.18.0)", () => {
    expect(mapPreop({ diagnoses: [{ label: "Ruptured AAA", code: "I71.3" }] } as never).asaSuggestedScore).toBe("V")
    expect(mapPreop({ diagnoses: [{ label: "Inguinal hernia", code: "K40.9" }] } as never).asaSuggestedScore).toBeNull()
    expect(mapPreopUpdate({ diagnoses: [{ label: "Sepsis", code: "A41.9" }] }, { clinicalMode: "ADULT" })).toMatchObject({ asaSuggestedScore: "IV", asaSuggestionReasons: ["sepsis"] })
    expect(mapPreopUpdate({ comorbidities: [{ label: "Hypertension", code: "I10" }] }, { clinicalMode: "ADULT", diagnosesJson: [{ label: "Shock", code: "R57.0" }] }).asaSuggestedScore).toBe("IV")
  })

  it("recomputes it when a save changes the conditions, from the whole record", () => {
    const update = mapPreopUpdate({ comorbidities: [{ label: "Heart failure", code: "I50.9" }] }, { heightCm: 175, weightKg: 70, clinicalMode: "ADULT" })
    expect(update.asaSuggestedScore).toBe("III")
    expect(mapPreopUpdate({ notes: "No change to the conditions" }, {})).not.toHaveProperty("asaSuggestedScore")
  })
})

describe("mapIntraop — start time is never fabricated", () => {
  it("leaves startTime null when the payload does not mention it", () => {
    // The first intraop autosave fires on any watched field — a monitoring
    // checkbox is enough — long before Timing is touched.
    const r = mapIntraop({ ecg: true })
    expect(r.startTime).toBeNull()
    expect(r.startedAt ?? null).toBeNull()
  })

  it("leaves startTime null for a malformed time rather than defaulting", () => {
    expect(mapIntraop({ startTime: "" }).startTime).toBeNull()
    expect(mapIntraop({ startTime: "8:00" }).startTime).toBeNull()
    expect(mapIntraop({ startTime: "25:00" }).startTime).toBeNull()
  })

  it("never writes the old midnight sentinel", () => {
    // The specific value that caused the lockout.
    const sentinel = new Date("2000-01-01T00:00:00.000Z").getTime()
    expect((mapIntraop({}).startTime as Date | null)?.getTime()).not.toBe(sentinel)
  })

  it("still stores a real wall clock in the legacy column", () => {
    const r = mapIntraop({ startTime: "08:00" })
    expect((r.startTime as Date).toISOString()).toBe("2000-01-01T08:00:00.000Z")
  })

  it("accepts a genuine midnight start", () => {
    // Night lists are real. "00:00" must remain distinguishable from "unset",
    // which is exactly what the sentinel made impossible.
    const r = mapIntraop({ startTime: "00:00", timezone: "UTC", caseDay: new Date("2026-07-21T00:00:00.000Z") })
    expect(r.startTime).not.toBeNull()
    expect((r.startedAt as Date).toISOString()).toBe("2026-07-21T00:00:00.000Z")
  })
})

describe("mapIntraop — wall clock resolves to a real instant", () => {
  const day = new Date("2026-07-21T05:25:00.000Z") // 08:25 in Sofia

  it("converts local time to the correct UTC instant (UTC+3)", () => {
    const r = mapIntraop({ startTime: "08:00", timezone: "Europe/Sofia", caseDay: day })
    expect((r.startedAt as Date).toISOString()).toBe("2026-07-21T05:00:00.000Z")
    expect(r.timezone).toBe("Europe/Sofia")
  })

  it("computes duration from the instants, not the wall clock", () => {
    const r = mapIntraop({
      startTime: "08:00", endTime: "09:30",
      timezone: "Europe/Sofia", caseDay: day,
    })
    expect(r.durationMinutes).toBe(90)
  })

  it("leaves instants null when no usable zone is supplied", () => {
    // A guessed timestamp is worse than a missing one: it cannot be told apart
    // from a real one later.
    const r = mapIntraop({ startTime: "08:00", caseDay: day })
    expect(r.startedAt).toBeNull()
    expect(r.timezone).toBeNull()
    expect((r.startTime as Date).toISOString()).toBe("2000-01-01T08:00:00.000Z")
  })

  it("ignores a bogus timezone rather than falling back to UTC", () => {
    const r = mapIntraop({ startTime: "08:00", timezone: "Mars/Olympus_Mons", caseDay: day })
    expect(r.startedAt).toBeNull()
    expect(r.timezone).toBeNull()
  })

  it("accepts a full ISO instant sent directly by a client", () => {
    const r = mapIntraop({ startedAt: "2026-07-21T05:00:00.000Z", timezone: "Europe/Sofia" })
    expect((r.startedAt as Date).toISOString()).toBe("2026-07-21T05:00:00.000Z")
  })
})

describe("mapIntraopUpdate — a partial save never blanks a stored time", () => {
  it("omits startTime entirely when the payload does not mention it", () => {
    const r = mapIntraopUpdate({ ecg: true })
    expect("startTime" in r).toBe(false)
    expect("startedAt" in r).toBe(false)
  })

  it("omits startTime when the value is present but malformed", () => {
    // Otherwise an autosave carrying a half-typed time would erase a real one.
    const r = mapIntraopUpdate({ startTime: "" })
    expect(r.startTime).toBeUndefined()
  })

  it("writes both forms when the client supplies a wall clock and real instant", () => {
    const r = mapIntraopUpdate({
      startTime: "08:00",
      startedAt: "2026-07-21T05:00:00.000Z",
      timezone: "Europe/Sofia",
    })
    expect((r.startTime as Date).toISOString()).toBe("2000-01-01T08:00:00.000Z")
    expect((r.startedAt as Date).toISOString()).toBe("2026-07-21T05:00:00.000Z")
    expect(r.timezone).toBe("Europe/Sofia")
  })
})

describe("mapIntraopUpdate — the airway list is authoritative", () => {
  it("clears legacy airway fields when the smart list is explicitly empty", () => {
    const r = mapIntraopUpdate({ airwayDeviceEntries: [] })
    expect(r.airwayDeviceEntries).toEqual([])
    expect(r.airwayDevices).toEqual([])
    expect(r.airwayDevice).toBeNull()
    expect(r.lmaSize).toBeNull()
    expect(r.oralTubeSize).toBeNull()
    expect(r.oralCuffed).toBeNull()
    expect(r.nasalTubeSize).toBeNull()
    expect(r.nasalCuffed).toBeNull()
    expect(r.dltType).toBeNull()
    expect(r.dltSide).toBeNull()
    expect(r.dltSize).toBeNull()
    expect(r.endobronchialSize).toBeNull()
  })

  it("keeps no-airway intervention exclusive with devices and tools", () => {
    const cleared = mapIntraopUpdate({ airwayNotApplicable: true, airwayDevices: ["ORAL_ETT"], airwayTools: ["VIDEO_LARY"] })
    expect(cleared).toMatchObject({ airwayNotApplicable: true, airwayDevices: [], airwayTools: [], airwayDevice: null })
    expect(cleared.airwayDeviceEntries).toEqual([])

    expect(mapIntraopUpdate({ airwayNotApplicable: true, airwayDevices: ["LMA"] })).toMatchObject({ airwayNotApplicable: true, airwayDevices: [] })
    expect(mapIntraopUpdate({ airwayDevices: ["LMA"] })).toMatchObject({ airwayNotApplicable: false, airwayDevices: ["LMA"] })
  })
})

describe("planned anaesthesia", () => {
  it("stores the plan in its full shape, codes once", () => {
    expect(mapPreop({ plannedAnaesthesia: { techniques: ["GENERAL_TIVA", "GENERAL_TIVA"], vascularAccesses: [{ site: "ART_RADIAL" }] } }).plannedAnaesthesia)
      .toEqual({ techniques: ["GENERAL_TIVA"], airwayDevices: [], airwayTools: [], vascularAccesses: [{ site: "ART_RADIAL" }], postopVentilation: false })
    expect(mapPreop({}).plannedAnaesthesia).toEqual({ techniques: [], airwayDevices: [], airwayTools: [], vascularAccesses: [], postopVentilation: false })
  })

  it("is written by an update only when sent", () => {
    expect(mapPreopUpdate({ plannedAnaesthesia: { airwayDevices: ["LMA"] } }, {}).plannedAnaesthesia).toMatchObject({ airwayDevices: ["LMA"] })
    expect(mapPreopUpdate({ notes: "x" }, { plannedAnaesthesia: { airwayDevices: ["LMA"] } })).not.toHaveProperty("plannedAnaesthesia")
  })
})

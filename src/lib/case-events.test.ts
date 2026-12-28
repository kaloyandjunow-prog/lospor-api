import { describe, expect, it, vi } from "vitest"
import { isAutomaticVital,
  CASE_EVENT_SCHEMA_VERSION,
  cascadeDeleteIds,
  timelineIssuesFor,
  buildRow,
  caseEventDrugAuditColumns,
  deletedCaseLog,
  projectTimetable,
  reserveIntraopRevision,
  sortLogDeterministic,
  structuredPatchAfterEventDeletion,
} from "./case-events"
import type { LogEvent } from "@/types/timetable"

const START = new Date("2026-01-01T08:00:00.000Z")
const at = (min: number) => new Date(START.getTime() + min * 60_000).toISOString()

describe("projectTimetable", () => {
  it("places a drug at its 5-minute column", () => {
    const t = projectTimetable([{ type: "drug", name: "Propofol", dose: "150", unit: "mg", ts: at(10) }], START)
    expect(t.drugs).toEqual([expect.objectContaining({ colIdx: 2, name: "Propofol", dose: "150", unit: "mg" })])
  })

  it("records a vital at its column", () => {
    const t = projectTimetable([{ type: "vital", systolic: 120, diastolic: 80, heartRate: 60, ts: at(0) }], START)
    expect(t.vitals[0]).toMatchObject({ systolic: 120, diastolic: 80, heartRate: 60 })
  })

  it("builds an infusion segment with rate changes between start and stop", () => {
    const log: LogEvent[] = [
      { type: "infusion_start", infId: "i1", name: "Noradrenaline", rate: "5", unit: "mcg/min", color: "#f00", ts: at(0) },
      { type: "infusion_rate", infId: "i1", rate: "8", unit: "mcg/min", ts: at(15) },
      { type: "infusion_stop", infId: "i1", ts: at(30) },
    ]
    const t = projectTimetable(log, START)
    expect(t.infusions).toHaveLength(1)
    expect(t.infusions[0]).toMatchObject({ id: "i1", name: "Noradrenaline", rate: 5, unit: "mcg/min", startCol: 0, endCol: 6 })
    expect(t.infusions[0].rateChanges).toEqual([expect.objectContaining({ col: 3, rate: 8, unit: "mcg/min" })])
  })

  // 1.4.9: a running item ends in the last column read, inclusive -- never one
  // beyond it, which drew it five minutes long and overcounted its total.
  it("leaves an unstopped infusion open to the last recorded column", () => {
    const log: LogEvent[] = [
      { type: "infusion_start", infId: "i1", name: "Propofol", rate: "6", unit: "mg/kg/hr", ts: at(0) },
      { type: "drug", name: "Fentanyl", dose: "100", unit: "mcg", ts: at(20) }, // maxCol = 4
    ]
    const t = projectTimetable(log, START)
    expect(t.infusions[0]).toMatchObject({ startCol: 0, endCol: 4 })
  })

  it("projects fluids, agents and clinical events", () => {
    const log: LogEvent[] = [
      { type: "fluid_start", fluidId: "f1", name: "Ringer", category: "Crystalloids", volume: "1000", ts: at(0) },
      { type: "fluid_end", fluidId: "f1", ts: at(25) },
      { type: "agent_start", name: "Sevoflurane", value: "2", ts: at(0) },
      { type: "agent_stop", ts: at(20) },
      { type: "clinical_event", label: "Incision", ts: at(5) },
    ]
    const t = projectTimetable(log, START)
    expect(t.fluids[0]).toMatchObject({ id: "f1", name: "Ringer", startCol: 0, endCol: 5 })
    expect(t.agents[0]).toMatchObject({ name: "Sevoflurane", startCol: 0, endCol: 4, percent: 2 })
    expect(t.clinicalEvents).toEqual([expect.objectContaining({ colIdx: 1, label: "Incision", color: "#64748b" })])
  })

  it("sorts events chronologically regardless of input order", () => {
    const log: LogEvent[] = [
      { type: "drug", name: "B", dose: "2", unit: "mg", ts: at(20) },
      { type: "drug", name: "A", dose: "1", unit: "mg", ts: at(5) },
    ]
    const t = projectTimetable(log, START)
    expect(t.drugs.map(d => d.name)).toEqual(["A", "B"])
  })
})

describe("sortLogDeterministic", () => {
  const entry = (logicalId: string, version: number, ts: string, hr: number) =>
    ({ logicalId, version, ev: { type: "vital", heartRate: hr, ts } as LogEvent })

  it("orders equal-ts events by version then logicalId, identically across shuffles", () => {
    const a = entry("web-vital-2", 1, at(10), 70)
    const b = entry("web-vital-2", 3, at(10), 75)
    const c = entry("aaa-random", 1, at(10), 80)

    const orders = [
      [a, b, c], [c, b, a], [b, a, c], [c, a, b],
    ].map(input => sortLogDeterministic(input).map(x => `${x.logicalId}:v${x.version}`))

    for (const order of orders) {
      expect(order).toEqual(orders[0])
    }
    // Higher version sorts LAST so the projection's later-wins rule applies.
    const sorted = sortLogDeterministic([b, c, a])
    expect(sorted.indexOf(a)).toBeLessThan(sorted.indexOf(b))
  })

  it("keeps timestamp as the primary key", () => {
    const early = entry("z", 9, at(0), 60)
    const late = entry("a", 1, at(5), 65)
    expect(sortLogDeterministic([late, early])[0]).toBe(early)
  })
})

describe("reserveIntraopRevision", () => {
  it("claims the expected revision with one atomic conditional update", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const tx = { intraoperativeRecord: { updateMany } }

    await expect(reserveIntraopRevision(tx as never, "case-1", 7)).resolves.toBe(true)
    expect(updateMany).toHaveBeenCalledWith({
      where: { caseId: "case-1", syncRevision: 7 },
      data: { syncRevision: { increment: 1 } },
    })
  })

  it("integrates rate fluids by exact timestamps without counting the bag", () => {
    const exact = (seconds: number) => new Date(START.getTime() + seconds * 1_000).toISOString()
    const t = projectTimetable([
      {
        type: "fluid_start",
        fluidId: "rate-fluid",
        name: "Plasma-Lyte",
        category: "Crystalloids",
        fluidEntryMode: "RATE",
        bagVolumeMl: 1_000,
        rate: "60",
        unit: "mL/h",
        ts: exact(0),
      },
      {
        type: "fluid_rate",
        fluidId: "rate-fluid",
        rate: "120",
        unit: "mL/h",
        ts: exact(450),
      },
      {
        type: "fluid_end",
        fluidId: "rate-fluid",
        ts: exact(1_350),
      },
    ], START)
    expect(t.fluids[0]).toMatchObject({
      fluidEntryMode: "RATE",
      bagVolumeMl: 1_000,
      volume: "38",
      startTs: exact(0),
      endTs: exact(1_350),
      rateChanges: [{ col: 1, ts: exact(450), rate: 120, unit: "mL/h" }],
    })
  })

  it("uses the end event volume for a legacy partial bag", () => {
    const t = projectTimetable([
      {
        type: "fluid_start",
        fluidId: "partial-fluid",
        name: "Ringer",
        category: "Crystalloids",
        volume: "500",
        ts: at(0),
      },
      {
        type: "fluid_end",
        fluidId: "partial-fluid",
        volume: "125",
        ts: at(10),
      },
    ], START)
    expect(t.fluids[0]).toMatchObject({
      bagVolumeMl: 500,
      administeredVolumeMl: 125,
      volume: "125",
    })
  })

  it("reports a lost claim when another writer advanced first", async () => {
    const tx = { intraoperativeRecord: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) } }
    await expect(reserveIntraopRevision(tx as never, "case-1", 7)).resolves.toBe(false)
  })
})

describe("structured projection deletion", () => {
  it("removes only airway and vascular lines sourced by deleted events", () => {
    const patch = structuredPatchAfterEventDeletion({
      airwayDeviceEntries: [
        { id: "airway-1", device: "ORAL_ETT", details: { oralTubeSize: 7.5 }, status: "in_use", sourceEventId: "event-airway" },
        { id: "airway-arrival", device: "LMA", details: {}, status: "in_use" },
      ],
      airwayTools: [],
      vascularAccesses: [
        { id: "line-1", type: "CENTRAL", site: "CVK_IJV", sourceEventId: "event-line" },
        { id: "line-arrival", type: "PERIPHERAL", site: "IV_HAND", origin: "ward" },
      ],
    }, [
      { id: "event-airway", type: "clinical_event", label: "Intubated", ts: at(1), intraopPatch: { airwayDeviceEntries: [] } },
      { id: "event-line", type: "clinical_event", label: "CVC in", ts: at(2), intraopPatch: { vascularAccesses: [] } },
    ] as LogEvent[])

    expect(patch).toMatchObject({
      airwayDeviceEntries: [expect.objectContaining({ id: "airway-arrival" })],
      airwayDevices: ["LMA"],
      vascularAccesses: [expect.objectContaining({ id: "line-arrival" })],
    })
    expect(patch?.airwayDeviceEntries).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: "airway-1" })]))
  })
})

describe("buildRow", () => {
  it("normalizes value into dose for a drug event before it is stored", () => {
    // metadataJson stores the row verbatim, and reprojection reads FROM
    // that, not the typed `value` column below -- a drug event that reaches
    // this function with `value` set but no `dose` (every other event kind
    // on LogEvent uses `value`, so a server-side writer reaching for it is
    // an easy mistake) must not store and later reproject doseless.
    const row = buildRow(
      "case-1", "user-1",
      { id: "ev-1", ts: at(0), type: "drug", name: "Fentanyl", value: "100", unit: "mcg" } as LogEvent,
      1, "active", "key-1", "web",
    )
    expect(row.metadataJson).toMatchObject({ dose: "100" })
    expect(row.value).toBe("100")
  })

  it("leaves an explicit dose untouched even when value is also present", () => {
    const row = buildRow(
      "case-1", "user-1",
      { id: "ev-1", ts: at(0), type: "drug", name: "Fentanyl", dose: "50", value: "100", unit: "mcg" } as LogEvent,
      1, "active", "key-1", "web",
    )
    expect(row.metadataJson).toMatchObject({ dose: "50" })
  })

  it("does not touch value on a non-drug event", () => {
    const row = buildRow(
      "case-1", "user-1",
      { id: "ev-1", ts: at(0), type: "agent_start", name: "Sevoflurane", value: "2" } as LogEvent,
      1, "active", "key-1", "web",
    )
    expect(row.metadataJson).toEqual({ id: "ev-1", ts: at(0), type: "agent_start", name: "Sevoflurane", value: "2" })
  })
})

describe("drug route-profile event audit", () => {
  it("copies the selected formulation, calculation and rule provenance into typed columns", () => {
    expect(CASE_EVENT_SCHEMA_VERSION).toBe("3.2.0")
    expect(caseEventDrugAuditColumns({
      concentrationValue: 0.5,
      concentrationUnit: "PERCENT",
      formulation: "HYPERBARIC",
      calculationBasis: "IBW",
      calculationWeightKg: 18.25,
      calculationMethod: "MCLAREN_CDC_2000",
      clinicalRuleKey: "PEDIATRIC_DRUG_PROFILE:BUPIVACAINE:0-6575",
      clinicalRuleVersion: "rules.v2.7",
      clinicalRuleSourceIds: ["user-preset", "institution-preset", "platform-preset"],
      clinicalPresetId: "user-preset",
      clinicalPresetVersion: 7,
      clinicalPresetScope: "USER",
    })).toEqual({
      concentrationValue: 0.5,
      concentrationUnit: "PERCENT",
      formulation: "HYPERBARIC",
      calculationBasis: "IBW",
      calculationWeightKg: 18.25,
      calculationMethod: "MCLAREN_CDC_2000",
      clinicalRuleKey: "PEDIATRIC_DRUG_PROFILE:BUPIVACAINE:0-6575",
      clinicalRuleVersion: "rules.v2.7",
      clinicalRuleSourceIds: ["user-preset", "institution-preset", "platform-preset"],
      clinicalPresetId: "user-preset",
      clinicalPresetVersion: 7,
      clinicalPresetScope: "USER",
    })
  })

  it("leaves legacy events queryable with null audit columns", () => {
    expect(caseEventDrugAuditColumns({})).toEqual({
      concentrationValue: null,
      concentrationUnit: null,
      formulation: null,
      calculationBasis: null,
      calculationWeightKg: null,
      calculationMethod: null,
      clinicalRuleKey: null,
      clinicalRuleVersion: null,
      clinicalRuleSourceIds: undefined,
      clinicalPresetId: null,
      clinicalPresetVersion: null,
      clinicalPresetScope: null,
    })
  })

  it("canonicalizes safe legacy aliases and drops malformed typed audit values", () => {
    expect(caseEventDrugAuditColumns({
      concentrationValue: -1,
      concentrationUnit: "%" as never,
      formulation: "hyperbaric" as never,
      calculationBasis: "TBW_KG" as never,
      calculationWeightKg: -5,
      clinicalPresetVersion: -1,
      clinicalPresetScope: "institution" as never,
    })).toMatchObject({
      concentrationValue: null,
      concentrationUnit: "PERCENT",
      formulation: "HYPERBARIC",
      calculationBasis: "TBW",
      calculationWeightKg: null,
      clinicalPresetVersion: null,
      clinicalPresetScope: "INSTITUTION",
    })
  })
})

describe("projectTimetable reads at the case end", () => {
  it("columns start at the five-minute row of the start, as both apps draw them", () => {
    const t = projectTimetable([{ type: "drug", name: "X", dose: "1", unit: "mg", ts: new Date(START.getTime() + 7 * 60_000).toISOString() }], new Date(START.getTime() + 3 * 60_000))
    expect(t.drugs[0].colIdx).toBe(1)
  })

  it("stops a continued infusion at the end, however late it is read", () => {
    const t = projectTimetable(
      [{ type: "infusion_start", infId: "i1", name: "Propofol", rate: "6", unit: "mg/hr", ts: at(0) }],
      START,
      { endedAt: new Date(START.getTime() + 45 * 60_000), asOf: new Date(START.getTime() + 600 * 60_000) },
    )
    expect(t.infusions[0]).toMatchObject({ startCol: 0, endCol: 9 })
  })
})

describe("timeline rules on the server (1.4.9)", () => {
  const log = [
    { id: "s", type: "infusion_start", infId: "i1", name: "Propofol", rate: "6", unit: "mg/hr", ts: at(0) },
    { id: "r", type: "infusion_rate", infId: "i1", rate: "3", unit: "mg/hr", ts: at(10) },
    { id: "x", type: "infusion_stop", infId: "i1", ts: at(20) },
  ] as LogEvent[]

  it("refuses only what the write introduces", () => {
    const early = { id: "x", type: "infusion_stop", infId: "i1", ts: at(5) } as LogEvent
    expect(timelineIssuesFor(log, [...log.slice(0, 2), early]).map(issue => issue.code)).toEqual(["STOP_BEFORE_LATER_CHANGE"])
    expect(timelineIssuesFor(log, log)).toEqual([])
  })

  it("allows a device clock two minutes ahead, but not a vital in the future", () => {
    const now = new Date(START.getTime() + 60 * 60_000)
    const vital = (min: number) => ({ id: `v${min}`, type: "vital", heartRate: 70, ts: at(min) }) as LogEvent
    expect(timelineIssuesFor([], [vital(61)], now)).toEqual([])
    expect(timelineIssuesFor([], [vital(70)], now).map(issue => issue.code)).toEqual(["FUTURE_VITAL"])
  })

  it("deleting a start takes its change and stop", () => {
    expect(cascadeDeleteIds(log, "s")).toEqual(["s", "r", "x"])
    expect(cascadeDeleteIds(log, "unknown")).toEqual(["unknown"])
  })
})

describe("deletedCaseLog", () => {
  type Row = { logicalId: string; version: number; status: string; metadataJson?: unknown; madeAt?: Date | null }
  // A table that answers the way the database would for the two reads the function makes.
  const tx = (rows: Row[]) => {
    const findMany = vi.fn(async ({ where }: { where: { status: string; logicalId?: { in: string[] } } }) =>
      rows.filter(r => r.status === where.status && (!where.logicalId || where.logicalId.in.includes(r.logicalId))))
    return { client: { caseEvent: { findMany } } as unknown as Parameters<typeof deletedCaseLog>[0], findMany }
  }
  const ev = (id: string, name: string) => ({ id, type: "drug", name, dose: "10", unit: "mg", ts: at(10) })

  it("lists a deleted entry as it was, with the minute it was deleted", async () => {
    const { client } = tx([{ logicalId: "a", version: 1, status: "deleted", metadataJson: ev("a", "Fentanyl"), madeAt: new Date(at(12)) }])
    expect(await deletedCaseLog(client, "c1")).toEqual([expect.objectContaining({ id: "a", name: "Fentanyl", deletedAt: at(12) })])
  })

  it("leaves the deletion minute out for a row deleted before it was recorded", async () => {
    const { client } = tx([{ logicalId: "a", version: 1, status: "deleted", metadataJson: ev("a", "Fentanyl"), madeAt: null }])
    expect((await deletedCaseLog(client, "c1"))[0]).not.toHaveProperty("deletedAt")
  })

  it("skips an entry whose latest version is active again, and takes only the latest version of a deleted one", async () => {
    const { client } = tx([
      { logicalId: "a", version: 1, status: "deleted", metadataJson: ev("a", "Old"), madeAt: new Date(at(11)) },
      { logicalId: "a", version: 2, status: "active", metadataJson: ev("a", "Back"), madeAt: null },
      { logicalId: "b", version: 1, status: "active", metadataJson: ev("b", "Kept"), madeAt: null },
      { logicalId: "c", version: 1, status: "deleted", metadataJson: ev("c", "First"), madeAt: new Date(at(12)) },
      { logicalId: "c", version: 2, status: "deleted", metadataJson: ev("c", "Second"), madeAt: new Date(at(13)) },
    ])
    expect((await deletedCaseLog(client, "c1")).map(e => e.name)).toEqual(["Second"])
  })

  it("reads nothing more when nothing was deleted, and never loads the active events' JSON", async () => {
    const none = tx([{ logicalId: "b", version: 1, status: "active", metadataJson: ev("b", "Kept"), madeAt: null }])
    expect(await deletedCaseLog(none.client, "c1")).toEqual([])
    expect(none.findMany).toHaveBeenCalledTimes(1)

    const some = tx([
      { logicalId: "a", version: 1, status: "deleted", metadataJson: ev("a", "Gone"), madeAt: null },
      { logicalId: "b", version: 1, status: "active", metadataJson: ev("b", "Kept"), madeAt: null },
    ])
    await deletedCaseLog(some.client, "c1")
    const activeRead = some.findMany.mock.calls[1]![0] as unknown as { select: Record<string, boolean>; where: { logicalId: { in: string[] } } }
    expect(activeRead.select).toEqual({ logicalId: true, version: true })
    expect(activeRead.where.logicalId.in).toEqual(["a"])
  })
})

describe("an entry before the case start (10.9.0)", () => {
  // Started at 20:00 UTC; the chart's first column starts at 20:00 too, or a few minutes before a start like 20:03.
  const start = "2026-11-29T20:03:00.000Z"
  const drug = (id: string, ts: string) => ({ id, ts, type: "drug", name: "Fentanyl", dose: "50", unit: "mcg" }) as never

  it("is refused when more than one column (five minutes) before the start", () => {
    const issues = timelineIssuesFor([], [drug("a", "2026-11-29T19:50:00.000Z")], new Date("2026-11-29T21:00:00.000Z"), start)
    expect(issues.map(issue => issue.code)).toEqual(["BEFORE_CASE_START"])
  })

  it("is taken in the chart's first column, a few minutes before a start that is not on the five minutes", () => {
    expect(timelineIssuesFor([], [drug("a", "2026-11-29T20:00:00.000Z")], new Date("2026-11-29T21:00:00.000Z"), start)).toEqual([])
  })

  it("compares the full instant: 00:10 in a case started at 20:00 is the next day, never before it", () => {
    expect(timelineIssuesFor([], [drug("a", "2026-11-30T00:10:00.000Z")], new Date("2026-11-30T01:00:00.000Z"), start)).toEqual([])
  })

  it("does not refuse what was already there when the start was moved later, only the entry being written", () => {
    const old = drug("old", "2026-11-29T19:40:00.000Z")
    const fresh = drug("new", "2026-11-29T20:30:00.000Z")
    expect(timelineIssuesFor([old], [old, fresh], new Date("2026-11-29T21:00:00.000Z"), start)).toEqual([])
  })

  it("checks nothing about the start while the case has none", () => {
    expect(timelineIssuesFor([], [drug("a", "2026-11-29T10:00:00.000Z")], new Date("2026-11-29T21:00:00.000Z"), null)).toEqual([])
  })
})

describe("a vital sign filled in automatically (10.19.2)", () => {
  it("is told from a measured one and from other events", () => {
    expect(isAutomaticVital({ type: "vital", autoFilled: true })).toBe(true)
    expect(isAutomaticVital({ type: "vital" })).toBe(false)
    expect(isAutomaticVital({ type: "drug", autoFilled: true })).toBe(false)
  })
})

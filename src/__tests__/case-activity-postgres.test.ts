import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { config as loadDotenv } from "dotenv"
import type { CaseActivity } from "@lospor/core/case-activity"

vi.mock("server-only", () => ({}))

const runPostgres = process.env.LOSPOR_POSTGRES_INTEGRATION === "true"
if (runPostgres && !process.env.DATABASE_URL) loadDotenv({ quiet: true })

/**
 * Who is editing what (10.15.0), against PostgreSQL: off without a policy (the cloud), so presence keeps its old
 * answer and nothing is told; switched on, presence says who is where and the case says who entered and changed
 * each entry and section; switching it off forgets where everyone was.
 */
describe.skipIf(!runPostgres)("editing cues, PostgreSQL", () => {
  let prisma: typeof import("@/lib/prisma").prisma
  let activity: typeof import("@/lib/case-activity")
  let presence: typeof import("@/lib/case-presence")
  let events: typeof import("@/lib/case-events")

  const suffix = randomUUID().slice(0, 8)
  const doctorId = `ca-doctor-${suffix}`
  const nurseId = `ca-nurse-${suffix}`
  const caseId = `ca-case-${suffix}`
  let previousPolicy: { enabled: boolean } | null = null

  beforeAll(async () => {
    ;({ prisma } = await import("@/lib/prisma"))
    activity = await import("@/lib/case-activity")
    presence = await import("@/lib/case-presence")
    events = await import("@/lib/case-events")
    previousPolicy = await prisma.caseActivityPolicy.findUnique({ where: { id: "local" }, select: { enabled: true } })
    await prisma.caseActivityPolicy.deleteMany({ where: { id: "local" } })
    await prisma.user.createMany({ data: [
      { id: doctorId, email: `${doctorId}@test.invalid`, passwordHash: "x", name: "doctor", title: "д-р", firstName: "Иван", lastName: "Петров" },
      { id: nurseId, email: `${nurseId}@test.invalid`, passwordHash: "x", name: "nurse", firstName: "Мария", lastName: "Иванова" },
    ] })
    await prisma.case.create({ data: { id: caseId, userId: doctorId, createdById: doctorId } })
  })

  afterAll(async () => {
    if (!prisma) return
    await prisma.casePresence.deleteMany({ where: { caseId } })
    await prisma.caseFieldChange.deleteMany({ where: { caseId } })
    await prisma.caseEvent.deleteMany({ where: { caseId } })
    await prisma.case.deleteMany({ where: { id: caseId } })
    await prisma.auditLog.deleteMany({ where: { userId: { in: [doctorId, nurseId] } } })
    await prisma.user.deleteMany({ where: { id: { in: [doctorId, nurseId] } } })
    await prisma.caseActivityPolicy.deleteMany({ where: { id: "local" } })
    if (previousPolicy) await prisma.caseActivityPolicy.create({ data: { id: "local", ...previousPolicy } })
  })

  it("is off without a policy: presence keeps its old answer and the case tells nothing", async () => {
    const answer = await presence.touchCasePresence({ caseId, userId: nurseId, deviceId: "tablet", section: "preop:airway" })
    expect(answer).toEqual({ people: [{ name: "nurse", you: true }], screens: 1 })
    const row = await prisma.casePresence.findFirst({ where: { caseId, userId: nurseId } })
    expect(row?.section).toBeNull()
    expect(await activity.readCaseActivity(caseId, doctorId)).toEqual({ enabled: false })
  })

  it("switched on, says who is where", async () => {
    await activity.writeCaseActivityPolicy({ enabled: true }, doctorId)
    await presence.touchCasePresence({ caseId, userId: nurseId, deviceId: "tablet", section: "preop:airway" })
    const answer = await presence.touchCasePresence({ caseId, userId: doctorId, deviceId: "pc", section: "not a section" })
    expect(answer.activity).toBe(true)
    expect(answer.people).toEqual([
      { name: "Мария Иванова", you: false, userId: nurseId, section: "preop:airway" },
      { name: "д-р Иван Петров", you: true, userId: doctorId, section: null },
    ])
    await expect(prisma.$executeRawUnsafe(`UPDATE "CasePresence" SET "section" = 'free text' WHERE "caseId" = $1`, caseId)).rejects.toThrow()
  })

  it("says who entered and who changed each entry and section, and 'unchanged' when nothing is newer", async () => {
    const drug = { id: `drug-${suffix}`, ts: "2026-12-12T08:12:00.000Z", type: "drug" as const, name: "Propofol", dose: "150", unit: "mg" }
    await prisma.$transaction(tx => events.addEvent(tx, caseId, nurseId, drug, "test"))
    await new Promise(resolve => setTimeout(resolve, 5))
    await prisma.$transaction(tx => events.addEvent(tx, caseId, doctorId, { ...drug, dose: "120" }, "test"))
    await prisma.caseFieldChange.createMany({ data: [
      { caseId, section: "preop", field: "mallampati", oldValue: null, newValue: "2", userId: nurseId },
      { caseId, section: "postop", field: "disposition", oldValue: null, newValue: "WARD", userId: doctorId },
    ] })

    const answer = await activity.readCaseActivity(caseId, doctorId) as CaseActivity
    expect(answer.you).toBe(doctorId)
    expect(answer.names).toEqual({ [nurseId]: "Мария Иванова", [doctorId]: "д-р Иван Петров" })
    expect(answer.entries[drug.id]).toMatchObject({ addedBy: nurseId, changedBy: doctorId })
    expect(answer.sections["preop:airway"]).toMatchObject({ by: nurseId, fields: ["mallampati"] })
    expect(answer.sections["postop:discharge"]).toMatchObject({ by: doctorId, fields: ["disposition"] })
    expect(answer.fields["preop.mallampati"].by).toBe(nurseId)

    expect(await activity.readCaseActivity(caseId, doctorId, answer.latestAt)).toEqual({ enabled: true, unchanged: true, latestAt: answer.latestAt })
  })

  it("notices a row stamped before the last answer that only became visible after it", async () => {
    const first = await activity.readCaseActivity(caseId, doctorId) as CaseActivity
    expect(first.revision).toBeTruthy()
    expect(await activity.readCaseActivity(caseId, doctorId, null, undefined, first.revision)).toMatchObject({ unchanged: true })
    // A change stamped an hour earlier than everything seen so far: the time alone calls it unchanged, the revision does not.
    await prisma.caseFieldChange.create({
      data: { caseId, section: "preop", field: "asaScore", oldValue: null, newValue: "2", userId: nurseId, at: new Date(Date.parse(first.latestAt!) - 3600_000) },
    })
    expect(await activity.readCaseActivity(caseId, doctorId, first.latestAt)).toMatchObject({ unchanged: true })
    const second = await activity.readCaseActivity(caseId, doctorId, first.latestAt, undefined, first.revision) as CaseActivity
    expect("unchanged" in second).toBe(false)
    expect(second.fields["preop.asaScore"]?.by).toBe(nurseId)
  })

  it("keeps a colleague's change as the news when the person who entered the entry touches it again", async () => {
    const mine = { id: `own-${suffix}`, ts: "2026-12-12T08:20:00.000Z", type: "drug" as const, name: "Fentanyl", dose: "100", unit: "mcg" }
    await prisma.$transaction(tx => events.addEvent(tx, caseId, doctorId, mine, "test"))
    await prisma.$transaction(tx => events.addEvent(tx, caseId, nurseId, { ...mine, dose: "50" }, "test"))
    await prisma.$transaction(tx => events.addEvent(tx, caseId, doctorId, { ...mine, dose: "75" }, "test"))
    const answer = await activity.readCaseActivity(caseId, doctorId) as CaseActivity
    expect(answer.entries[mine.id]).toMatchObject({ addedBy: doctorId, changedBy: nurseId })
  })

  it("a correction straight after, by the same person, still tells the other screens when", async () => {
    const mine = { id: `quick-${suffix}`, ts: "2026-12-12T08:25:00.000Z", type: "vital" as const, systolic: 120, diastolic: 70 }
    await prisma.$transaction(tx => events.addEvent(tx, caseId, doctorId, mine, "test"))
    const before = await activity.readCaseActivity(caseId, nurseId) as CaseActivity
    await prisma.$transaction(tx => events.addEvent(tx, caseId, doctorId, { ...mine, systolic: 90 }, "test"))
    const after = await activity.readCaseActivity(caseId, nurseId) as CaseActivity
    expect(before.entries[mine.id]).toMatchObject({ changedBy: null, changedAt: null })
    expect(after.entries[mine.id]).toMatchObject({ addedBy: doctorId, changedBy: null, changedAt: expect.any(String) })
  })

  it("answers anew when the case ends with no entry for it (10.18.0)", async () => {
    await prisma.intraoperativeRecord.upsert({ where: { caseId }, create: { caseId }, update: { endedAt: null } })
    const running = await activity.readCaseActivity(caseId, doctorId) as CaseActivity
    expect(running.endedAt).toBeNull()
    await prisma.intraoperativeRecord.update({ where: { caseId }, data: { endedAt: new Date("2026-12-12T09:00:00.000Z") } })
    const ended = await activity.readCaseActivity(caseId, doctorId, null, undefined, running.revision) as CaseActivity
    expect(ended.endedAt).toBe("2026-12-12T09:00:00.000Z")
  })

  it("switched off again, forgets where everyone was and tells nothing", async () => {
    await activity.writeCaseActivityPolicy({ enabled: false }, doctorId)
    expect(await prisma.casePresence.count({ where: { caseId, section: { not: null } } })).toBe(0)
    expect(await activity.readCaseActivity(caseId, doctorId)).toEqual({ enabled: false })
    const audit = await prisma.auditLog.count({ where: { userId: doctorId, action: "CASE_ACTIVITY_POLICY_UPDATE" } })
    expect(audit).toBe(2)
  })
})

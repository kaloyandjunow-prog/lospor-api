import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { config as loadDotenv } from "dotenv"

const { afterMock, getAuthUserMock } = vi.hoisted(() => ({
  afterMock: vi.fn(),
  getAuthUserMock: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("next/server", async importOriginal => {
  const actual = await importOriginal<typeof import("next/server")>()
  return { ...actual, after: afterMock }
})
vi.mock("@/lib/mobile-auth", () => ({ getAuthUser: getAuthUserMock }))

// The database refuses writes to a finalised case as well (its own tests
// cover that). Switched off where a test proves the route's own check: with
// it off, only the route can answer 403.
const databaseLayer = vi.hoisted(() => ({ translate: true }))
vi.mock("@/lib/clinical-transaction", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/clinical-transaction")>()
  return { ...actual, isCaseFinalizedDatabaseError: (error: unknown) => databaseLayer.translate && actual.isCaseFinalizedDatabaseError(error) }
})

const runPostgres = process.env.LOSPOR_POSTGRES_INTEGRATION === "true"
if (runPostgres && !process.env.DATABASE_URL) loadDotenv({ quiet: true })

/**
 * Editing and deleting one chart entry through the routes (coverage review
 * 9.13.0): the timeline rules apply to an edit as to a new entry, the last
 * change made wins across devices whatever order they arrive in, and a
 * finalised case takes no edits.
 */
describe.skipIf(!runPostgres)("event edit and delete routes, PostgreSQL", () => {
  let prisma: typeof import("@/lib/prisma").prisma
  let disconnectClinicalPrismaForTests: typeof import("@/lib/clinical-transaction").disconnectClinicalPrismaForTests
  let events: typeof import("@/lib/case-events")
  let postEvent: typeof import("@/app/v1/cases/[id]/events/route").POST
  let postBatchEvent: typeof import("@/app/v1/cases/[id]/events/batch/route").POST
  let putEvent: typeof import("@/app/v1/cases/[id]/events/[eventId]/route").PUT
  let deleteEvent: typeof import("@/app/v1/cases/[id]/events/[eventId]/route").DELETE

  const suffix = randomUUID()
  const userId = `event-routes-user-${suffix}`
  const caseId = `event-routes-case-${suffix}`
  const finalCaseId = `event-routes-final-${suffix}`
  const atomicCaseId = `event-routes-atomic-${suffix}`
  const batchCaseId = `event-routes-batch-${suffix}`
  const startedAt = new Date(Date.now() - 60 * 60_000)
  const at = (minutes: number) => new Date(startedAt.getTime() + minutes * 60_000).toISOString()
  const madeAt = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

  // Entries are added as the apps add them: with when they were entered.
  const post = (id: string, event: Record<string, unknown>) => postEvent(
    new Request(`http://localhost/v1/cases/${id}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-lospor-made-at": madeAt(30) },
      body: JSON.stringify(event),
    }) as never,
    { params: Promise.resolve({ id }) },
  )
  const postBatch = (id: string, body: Record<string, unknown>, revision?: number) => postBatchEvent(
    new Request(`http://localhost/v1/cases/${id}/events/batch`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(revision != null ? { "x-lospor-intraop-revision": String(revision) } : {}),
      },
      body: JSON.stringify(body),
    }) as never,
    { params: Promise.resolve({ id }) },
  )
  const put = (id: string, eventId: string, event: Record<string, unknown>, made?: string, revision?: number) => putEvent(
    new Request(`http://localhost/v1/cases/${id}/events/${eventId}`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        ...(made ? { "x-lospor-made-at": made } : {}),
        ...(revision != null ? { "x-lospor-intraop-revision": String(revision) } : {}),
      },
      body: JSON.stringify(event),
    }) as never,
    { params: Promise.resolve({ id, eventId }) },
  )
  const remove = (id: string, eventId: string, made?: string) => deleteEvent(
    new Request(`http://localhost/v1/cases/${id}/events/${eventId}`, {
      method: "DELETE",
      headers: made ? { "x-lospor-made-at": made } : {},
    }) as never,
    { params: Promise.resolve({ id, eventId }) },
  )
  const active = async (id: string) => prisma.caseEvent.findMany({
    where: { caseId: id, status: "active" },
    select: { logicalId: true, timestamp: true },
    orderBy: { logicalId: "asc" },
  })

  beforeAll(async () => {
    ;({ prisma } = await import("@/lib/prisma"))
    ;({ disconnectClinicalPrismaForTests } = await import("@/lib/clinical-transaction"))
    events = await import("@/lib/case-events")
    ;({ POST: postEvent } = await import("@/app/v1/cases/[id]/events/route"))
    ;({ POST: postBatchEvent } = await import("@/app/v1/cases/[id]/events/batch/route"))
    ;({ PUT: putEvent, DELETE: deleteEvent } = await import("@/app/v1/cases/[id]/events/[eventId]/route"))
    getAuthUserMock.mockResolvedValue({
      id: userId, role: "MEMBER", institutionId: null, institutionName: null,
      firstName: null, lastName: null, title: null, jti: null,
    })
    await prisma.user.create({
      data: { id: userId, email: `${userId}@example.test`, username: userId, usernameCanonical: userId.toLowerCase(), name: "Event routes test", passwordHash: "not-a-real-password" },
    })
    for (const id of [caseId, finalCaseId, atomicCaseId, batchCaseId]) {
      await prisma.case.create({ data: { id, userId, createdById: userId, status: "IN_PROGRESS" } })
      await prisma.intraoperativeRecord.create({ data: { caseId: id, startedAt, timezone: "UTC", techniques: [], syncRevision: 1 } })
    }
  })

  afterAll(async () => {
    if (!prisma) return
    await prisma.$executeRaw`UPDATE "Case" SET "status" = 'IN_PROGRESS' WHERE "id" = ${finalCaseId}`.catch(() => {})
    await prisma.case.deleteMany({ where: { id: { in: [caseId, finalCaseId, atomicCaseId, batchCaseId] } } })
    await prisma.auditLog.deleteMany({ where: { entityId: { in: [caseId, finalCaseId, atomicCaseId, batchCaseId] } } })
    await prisma.user.deleteMany({ where: { id: userId } })
    await disconnectClinicalPrismaForTests()
    await prisma.$disconnect()
  })

  it("an edit applies; an edit that breaks the timeline is refused and changes nothing", async () => {
    expect((await post(caseId, { id: "start", type: "infusion_start", infId: "i1", name: "Propofol", rate: "6", unit: "mg/hr", ts: at(10) })).status).toBe(200)
    expect((await post(caseId, { id: "stop", type: "infusion_stop", infId: "i1", ts: at(40) })).status).toBe(200)

    const moved = await put(caseId, "stop", { type: "infusion_stop", infId: "i1", ts: at(45) }, madeAt(10))
    expect(moved.status).toBe(200)

    const broken = await put(caseId, "stop", { type: "infusion_stop", infId: "i1", ts: at(5) }, madeAt(9))
    expect(broken.status).toBe(400)
    expect(await broken.json()).toMatchObject({ error: "timeline_rule", code: "STOP_BEFORE_START" })
    const stop = (await active(caseId)).find(row => row.logicalId === "stop")
    expect(stop?.timestamp.toISOString()).toBe(at(45))
  }, 30_000)

  it("an edit made before the latest one arrives late and is refused; the newer one stands", async () => {
    const newer = await put(caseId, "stop", { type: "infusion_stop", infId: "i1", ts: at(50) }, madeAt(2))
    expect(newer.status).toBe(200)
    const older = await put(caseId, "stop", { type: "infusion_stop", infId: "i1", ts: at(42) }, madeAt(5))
    expect(older.status).toBe(412)
    expect(await older.json()).toMatchObject({ code: "SUPERSEDED" })
    const stop = (await active(caseId)).find(row => row.logicalId === "stop")
    expect(stop?.timestamp.toISOString()).toBe(at(50))
  }, 30_000)

  it("a deletion made before the latest edit does not undo it; a later one does", async () => {
    expect((await remove(caseId, "stop", madeAt(4))).status).toBe(412)
    expect((await active(caseId)).some(row => row.logicalId === "stop")).toBe(true)
    expect((await remove(caseId, "stop", madeAt(1))).status).toBe(200)
    expect((await active(caseId)).some(row => row.logicalId === "stop")).toBe(false)
  }, 30_000)

  it("an edit made before the deletion cannot bring the entry back", async () => {
    const late = await put(caseId, "stop", { type: "infusion_stop", infId: "i1", ts: at(48) }, madeAt(3))
    expect(late.status).toBe(412)
    expect((await active(caseId)).some(row => row.logicalId === "stop")).toBe(false)
  }, 30_000)

  it("an add sent again after its reply was lost cannot undo a later deletion or edit", async () => {
    const add = (event: Record<string, unknown>, made: string) => postEvent(
      new Request(`http://localhost/v1/cases/${caseId}/events`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-lospor-made-at": made },
        body: JSON.stringify(event),
      }) as never,
      { params: Promise.resolve({ id: caseId }) },
    )
    const deleted = { id: "resent-deleted", type: "drug", name: "Ondansetron", dose: "4", unit: "mg", ts: at(15) }
    expect((await add(deleted, madeAt(30))).status).toBe(200)
    // A retry of the very same add is harmless.
    expect((await add(deleted, madeAt(30))).status).toBe(200)
    expect((await remove(caseId, "resent-deleted", madeAt(5))).status).toBe(200)
    const resurrect = await add(deleted, madeAt(30))
    expect(resurrect.status).toBe(412)
    expect(await resurrect.json()).toMatchObject({ code: "SUPERSEDED" })
    expect((await active(caseId)).some(row => row.logicalId === "resent-deleted")).toBe(false)

    const edited = { id: "resent-edited", type: "drug", name: "Fentanyl", dose: "50", unit: "mcg", ts: at(20) }
    expect((await add(edited, madeAt(30))).status).toBe(200)
    expect((await put(caseId, "resent-edited", { ...edited, id: undefined, dose: "100" }, madeAt(5))).status).toBe(200)
    expect((await add(edited, madeAt(30))).status).toBe(412)
    const row = await prisma.caseEvent.findFirst({ where: { caseId, logicalId: "resent-edited", status: "active" }, select: { value: true, metadataJson: true } })
    expect(JSON.stringify(row)).toContain("100")
  }, 30_000)

  it("a delete that changes nothing leaves the revision where it was", async () => {
    // A superseded delete advanced the revision though it changed nothing,
    // and every other screen then met a conflict it had no reason for.
    const revision = async () => (await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId }, select: { syncRevision: true } })).syncRevision
    const removeAt = async (made: string) => deleteEvent(
      new Request(`http://localhost/v1/cases/${caseId}/events/rev-drug`, {
        method: "DELETE",
        headers: { "x-lospor-made-at": made, "x-lospor-intraop-revision": String(await revision()) },
      }) as never,
      { params: Promise.resolve({ id: caseId, eventId: "rev-drug" }) },
    )
    const drug = { type: "drug", name: "Ondansetron", dose: "4", unit: "mg", ts: at(25) }
    expect((await post(caseId, { id: "rev-drug", ...drug })).status).toBe(200)
    expect((await put(caseId, "rev-drug", { ...drug, dose: "8" }, madeAt(2))).status).toBe(200)

    const before = await revision()
    expect((await removeAt(madeAt(5))).status).toBe(412)
    expect(await revision()).toBe(before)

    const removed = await removeAt(madeAt(1))
    expect(removed.status).toBe(200)
    expect(await revision()).toBe(before + 1)
    expect((await removed.json()).intraopRevision).toBe(before + 1)

    // The same delete again, as a client whose reply was lost sends it.
    const again = await removeAt(madeAt(0))
    expect(again.status).toBe(200)
    expect(await revision()).toBe(before + 1)
  }, 30_000)

  it("rebases a stale atomic airway event and keeps the newer structured record", async () => {
    const revision = async () => (await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId: atomicCaseId }, select: { syncRevision: true } })).syncRevision
    const atRevision = async (event: Record<string, unknown>, expected: number) => postEvent(
      new Request(`http://localhost/v1/cases/${atomicCaseId}/events`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-lospor-made-at": madeAt(1),
          "x-lospor-intraop-revision": String(expected),
        },
        body: JSON.stringify(event),
      }) as never,
      { params: Promise.resolve({ id: atomicCaseId }) },
    )

    const staleRevision = await revision()
    expect((await atRevision({
      id: "atomic-first",
      type: "clinical_event",
      label: "Intubated",
      ts: at(10),
      intraopPatch: {
        airwayDeviceEntries: [{ id: "atomic-first-tube", device: "ORAL_ETT", details: { oralTubeSize: 7 }, insertedAt: at(10), status: "in_use" }],
        airwayDevices: ["ORAL_ETT"],
      },
    }, staleRevision)).status).toBe(200)

    // Another screen advances the record after the first client read.
    expect((await post(atomicCaseId, { id: "atomic-remote", type: "clinical_event", label: "Positioned", ts: at(11) })).status).toBe(200)

    const staleSecond = await atRevision({
      id: "atomic-second",
      type: "clinical_event",
      label: "Reintubation",
      ts: at(12),
      intraopPatch: {
        airwayDeviceEntries: [
          { id: "atomic-first-tube", device: "ORAL_ETT", details: { oralTubeSize: 7 }, insertedAt: at(10), status: "failed", endedAt: at(12), replacedBy: "atomic-second-tube" },
          { id: "atomic-second-tube", device: "ORAL_ETT", details: { oralTubeSize: 8 }, insertedAt: at(12), status: "in_use" },
        ],
        airwayDevices: ["ORAL_ETT"],
      },
    }, staleRevision + 1)
    expect(staleSecond.status).toBe(200)
    const stored = await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId: atomicCaseId }, select: { airwayDeviceEntries: true, syncRevision: true } })
    expect(stored.syncRevision).toBe(staleRevision + 3)
    expect(stored.airwayDeviceEntries).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "atomic-first-tube", status: "failed" }),
      expect.objectContaining({ id: "atomic-second-tube", status: "in_use" }),
    ]))

    // Web edits the same logical event through PUT. The structured patch must
    // follow that path too, including when the client is one revision behind.
    const stalePutRevision = await revision()
    expect((await post(atomicCaseId, { id: "atomic-put-remote", type: "clinical_event", label: "Positioned", ts: at(13) })).status).toBe(200)
    const putResult = await put(atomicCaseId, "atomic-put", {
      type: "clinical_event",
      label: "CVC in",
      ts: at(14),
      intraopPatch: {
        vascularAccesses: [{ id: "atomic-cvc", site: "IJ_RIGHT", siteLabel: "Right IJ", size: "7", sizeUnit: "Fr", depthCm: "15", insertedAt: at(14), origin: "here" }],
      },
    }, madeAt(0), stalePutRevision)
    expect(putResult.status).toBe(200)
    const afterPut = await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId: atomicCaseId }, select: { vascularAccesses: true } })
    expect(afterPut.vascularAccesses).toEqual(expect.arrayContaining([expect.objectContaining({ id: "atomic-cvc" })]))
  }, 30_000)

  it("does not conflict or reserve a revision when an automation batch is replayed", async () => {
    const airway = {
      id: "batch-airway",
      type: "clinical_event",
      label: "Intubated",
      ts: at(16),
      suggestion: "context:airway-record",
      clinicalRelation: "airway-record",
      sourceEventId: "airway-source",
      intraopPatch: {
        airwayDeviceEntries: [{ id: "batch-tube", device: "ORAL_ETT", details: {}, insertedAt: at(16), status: "in_use" }],
        airwayDevices: ["ORAL_ETT"],
      },
    }
    const first = await postBatch(batchCaseId, { add: [airway], update: [], remove: [] }, 1)
    expect(first.status).toBe(200)
    const afterFirst = await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId: batchCaseId }, select: { syncRevision: true } })
    const retry = await postBatch(batchCaseId, { add: [airway], update: [], remove: [] }, 1)
    expect(retry.status).toBe(200)
    const afterRetry = await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId: batchCaseId }, select: { syncRevision: true, airwayDeviceEntries: true } })
    expect(afterRetry.syncRevision).toBe(afterFirst.syncRevision)
    expect(afterRetry.airwayDeviceEntries).toEqual(expect.arrayContaining([expect.objectContaining({ id: "batch-tube" })]))
    expect(await prisma.caseEvent.count({ where: { caseId: batchCaseId, logicalId: "batch-airway", status: "active" } })).toBe(1)
  }, 30_000)

  it("refuses a contradictory inferred technique while keeping the first automation result", async () => {
    const first = await post(batchCaseId, {
      id: "context-technique-first", type: "clinical_event", label: "Induction", ts: at(20),
      suggestion: "context:induction-agent", clinicalRelation: "anaesthesia-technique", sourceEventId: "propofol-1",
      intraopPatch: { techniques: ["GENERAL_TIVA"] },
    })
    expect(first.status).toBe(200)
    const conflictResult = await post(batchCaseId, {
      id: "context-technique-second", type: "clinical_event", label: "Induction", ts: at(21),
      suggestion: "context:induction-agent", clinicalRelation: "anaesthesia-technique", sourceEventId: "propofol-2",
      intraopPatch: { techniques: ["GENERAL_BALANCED"] },
    })
    expect(conflictResult.status).toBe(409)
    expect(await conflictResult.json()).toMatchObject({ error: "automation_conflict", kind: "technique" })
    expect(await prisma.intraoperativeRecord.findUniqueOrThrow({ where: { caseId: batchCaseId }, select: { techniques: true } })).toMatchObject({ techniques: ["GENERAL_TIVA"] })
    expect(await prisma.caseEvent.count({ where: { caseId: batchCaseId, logicalId: "context-technique-second", status: "active" } })).toBe(0)
  }, 30_000)

  it("an edit of a reading keeps what another screen corrected meanwhile, whichever way it is sent", async () => {
    const stored = async () => (await events.activeCaseLog(prisma as never, caseId)).find(event => event.id === "bp") as unknown as Record<string, unknown>
    const reading = { id: "bp", type: "vital", ts: at(20), systolic: 120, diastolic: 70, heartRate: 80 }
    expect((await post(caseId, reading)).status).toBe(200)
    // The phone corrects the pressure; the web still shows 120/70.
    expect((await put(caseId, "bp", { ...reading, systolic: 90, diastolic: 50, changedVitals: ["systolic", "diastolic"] })).status).toBe(200)

    expect((await put(caseId, "bp", { ...reading, heartRate: 60, changedVitals: ["heartRate"] })).status).toBe(200)
    expect(await stored()).toMatchObject({ systolic: 90, diastolic: 50, heartRate: 60 })

    expect((await postBatch(caseId, { update: [{ ...reading, spO2: 97, changedVitals: ["spO2"] }] })).status).toBe(200)
    expect((await postBatch(caseId, { add: [{ ...reading, etco2: 35, changedVitals: ["etco2"] }] })).status).toBe(200)
    expect(await stored()).toMatchObject({ systolic: 90, diastolic: 50, heartRate: 60, spO2: 97, etco2: 35 })
    expect(await stored()).not.toHaveProperty("changedVitals")

    // An older app sends the whole reading, as before.
    expect((await put(caseId, "bp", reading)).status).toBe(200)
    expect(await stored()).toMatchObject({ systolic: 120, heartRate: 80 })
  }, 30_000)

  it("a finalised case takes no edit and no deletion -- refused by the route itself", async () => {
    expect((await post(finalCaseId, { id: "dose", type: "drug", name: "Ondansetron", dose: "4", unit: "mg", ts: at(20) })).status).toBe(200)
    await prisma.case.update({ where: { id: finalCaseId }, data: { status: "COMPLETE" } })
    databaseLayer.translate = false
    try {
      expect((await put(finalCaseId, "dose", { type: "drug", name: "Ondansetron", dose: "8", unit: "mg", ts: at(20) })).status).toBe(403)
      expect((await remove(finalCaseId, "dose")).status).toBe(403)
    } finally {
      databaseLayer.translate = true
    }
  }, 30_000)
})

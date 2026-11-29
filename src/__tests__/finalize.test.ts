import { beforeEach, describe, expect, it, vi } from "vitest"

const getAuthUserMock = vi.fn()
const findUniqueMock  = vi.fn()
const findPreopMock   = vi.fn()
const findIntraopMock = vi.fn()
const findPostopMock  = vi.fn()
const updateMock      = vi.fn()
const writeSnapshotAsyncMock = vi.fn()
const canAccessCaseMock = vi.fn()
const logAuditMock    = vi.fn()
const syncCaseRelationalMock = vi.fn()

vi.mock("next/server", async importOriginal => {
  const actual = await importOriginal<typeof import("next/server")>()
  return { ...actual, after: vi.fn() }
})
vi.mock("@/lib/mobile-auth", () => ({ getAuthUser: getAuthUserMock }))
vi.mock("@/lib/clinical-transaction", () => ({
  CaseWriteError: class CaseWriteError extends Error {
    constructor(readonly code: string, readonly status: number, message: string) {
      super(message)
    }
  },
  withLockedCaseTransaction: vi.fn((_caseId: string, operation: (tx: unknown) => Promise<unknown>) =>
    operation({
      case: { findUnique: findUniqueMock, update: updateMock },
      preoperativeAssessment: { findUnique: findPreopMock },
      // No published profile: the pre-10.6.0 vitals rule, all three required.
      preopAssessmentProfile: { findFirst: vi.fn().mockResolvedValue(null) },
      intraoperativeRecord: { findUnique: findIntraopMock },
      postoperativeRecord: { findUnique: findPostopMock },
    })),
}))
vi.mock("@/lib/case-audit", () => ({ writeSnapshotAsync: writeSnapshotAsyncMock }))
vi.mock("@/lib/relational-sync", () => ({ syncCaseRelational: syncCaseRelationalMock }))
// Closing open vitals episodes at finalisation has its own tests (10.1.0).
const invalidateCachesMock = vi.hoisted(() => vi.fn())
const tallyCaseMock = vi.hoisted(() => vi.fn().mockResolvedValue(true))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/intraop-automation", () => ({ closeOpenVitalEpisodes: vi.fn().mockResolvedValue(0), invalidateIntraopAutomationCaches: invalidateCachesMock, tallyFinalisedCase: tallyCaseMock }))
vi.mock("@/lib/access-control", () => ({ canWriteCaseWithOwnerFallback: canAccessCaseMock }))
vi.mock("@/lib/audit", () => ({ logAudit: logAuditMock, logAuditInTransaction: logAuditMock }))

const VALID_CASE = {
  userId: "user-1",
  status: "IN_PROGRESS",
  user: { institutionId: "inst-1" },
  // A complete assessment, not merely a row. Finalisation used to check only
  // that the preoperative record existed, so `{ id }` was enough to mark a case
  // COMPLETE through the API while the clients refused to.
  preop: {
    id: "preop-1",
    ageYears: 44,
    sex: "FEMALE",
    heightCm: 168,
    weightKg: 70,
    diagnoses: ["K80.2"],
    procedures: ["0FT44ZZ"],
    bpSystolic: 128,
    bpDiastolic: 76,
    heartRate: 72,
    respiratoryRate: 14,
    mallampati: "II",
    asaScore: 2,
  },
  intraop: {
    id: "intraop-1",
    startTime: new Date("2026-01-01T08:00:00Z"),
    endTime:   new Date("2026-01-01T10:00:00Z"),
    techniques: ["GA"],
  },
  // Every component. One subscore with the rest null used to be enough, and
  // the missing ones were then counted as zero — documenting a patient nobody
  // had assessed as unresponsive and apnoeic.
  postop: {
    aldreteActivity: 2,
    aldreteRespiration: 2,
    aldreteCirculation: 2,
    aldreteConsciousness: 2,
    aldreteSpO2: 2,
    disposition: "WARD",
  },
}

// Deliberately omit `clinicalMode` from the pre-op row. Imported pediatric
// assessments can have the precise age but no row-level mode; the Case row is
// the authority the finalization gate must use.
const COMPLETE_PAEDIATRIC_PREOP = {
  ageValue: 7, ageUnit: "YEARS",
  sex: "MALE", heightCm: 122, weightKg: 24,
  diagnoses: ["J03.9"], procedures: ["TONSILLECTOMY"],
  bpSystolic: 106, bpDiastolic: 68, heartRate: 88, respiratoryRate: 20,
  mallampati: "II", asaScore: 2,
}

function makeRequest(caseId = "case-1", clientVersion?: string) {
  return new Request(`http://localhost/api/cases/${caseId}/finalize`, {
    method: "POST",
    headers: clientVersion ? { "X-LOSPOR-Client-Version": clientVersion } : undefined,
  }) as Parameters<typeof POST>[0]
}

let POST: (req: never, ctx: { params: Promise<{ id: string }> }) => Promise<Response>

describe("POST /api/cases/:id/finalize", () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    getAuthUserMock.mockResolvedValue({ id: "user-1", role: "MEMBER", institutionId: "inst-1" })
    canAccessCaseMock.mockResolvedValue(true)
    findUniqueMock.mockResolvedValue({
      userId: VALID_CASE.userId,
      status: VALID_CASE.status,
      institutionId: "inst-1",
      clinicalMode: "ADULT",
    })
    findPreopMock.mockResolvedValue(VALID_CASE.preop)
    findIntraopMock.mockResolvedValue(VALID_CASE.intraop)
    findPostopMock.mockResolvedValue(VALID_CASE.postop)
    syncCaseRelationalMock.mockResolvedValue(undefined)
    writeSnapshotAsyncMock.mockResolvedValue(undefined)
    updateMock.mockResolvedValue({ id: "case-1", status: "COMPLETE" })
    const mod = await import("@/app/v1/cases/[id]/finalize/route")
    POST = mod.POST
  })

  it("succeeds with a fully populated case", async () => {
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(200)
    expect(writeSnapshotAsyncMock).toHaveBeenCalled()
    // The automation statistics read finalised cases, so finalising refreshes them.
    expect(invalidateCachesMock).toHaveBeenCalled()
    expect(tallyCaseMock).toHaveBeenCalledWith(expect.anything(), "case-1")
    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "COMPLETE" }) }))
  })

  it("uses the Case pediatric mode when the imported pre-op row has no mode", async () => {
    findUniqueMock.mockResolvedValue({
      userId: VALID_CASE.userId,
      status: VALID_CASE.status,
      institutionId: "inst-1",
      clinicalMode: "PEDIATRIC",
    })
    findPreopMock.mockResolvedValue(COMPLETE_PAEDIATRIC_PREOP)
    // A child is scored on Steward (10.0.0).
    findPostopMock.mockResolvedValue({ stewardConsciousness: 2, stewardAirway: 2, stewardMovement: 2, disposition: "WARD" })

    const res = await POST(makeRequest("case-1", "9.13.4"), { params: Promise.resolve({ id: "case-1" }) })

    expect(res.status).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "COMPLETE" }),
    }))
  })

  it("asks a child for the Steward score, which an Aldrete score does not replace", async () => {
    findUniqueMock.mockResolvedValue({
      userId: VALID_CASE.userId,
      status: VALID_CASE.status,
      institutionId: "inst-1",
      clinicalMode: "PEDIATRIC",
    })
    findPreopMock.mockResolvedValue(COMPLETE_PAEDIATRIC_PREOP)
    findPostopMock.mockResolvedValue({ ...VALID_CASE.postop, stewardMovement: null })

    const res = await POST(makeRequest("case-1", "9.13.4"), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    expect((await res.json()).reason).toBe("missing_steward")
    // The gate reads the three components from the record.
    expect(findPostopMock.mock.calls[0]?.[0]).toMatchObject({
      select: { stewardConsciousness: true, stewardAirway: true, stewardMovement: true },
    })
  })

  it("accepts the current startedAt and endedAt fields", async () => {
    findIntraopMock.mockResolvedValue({
      ...VALID_CASE.intraop,
      startedAt: new Date("2026-01-01T08:00:00Z"),
      endedAt: new Date("2026-01-01T10:00:00Z"),
      startTime: null,
      endTime: null,
    })
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(200)
    expect(findIntraopMock.mock.calls[0]?.[0]).toMatchObject({
      select: {
        startedAt: true,
        endedAt: true,
      },
    })
  })

  it("returns 403 when user does not own the case", async () => {
    canAccessCaseMock.mockResolvedValue(false)
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(403)
    expect(writeSnapshotAsyncMock).not.toHaveBeenCalled()
  })

  it("returns 422 when preop is missing", async () => {
    findPreopMock.mockResolvedValue(null)
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("missing_preop")
  })

  it("returns 422 when intraop has no startTime", async () => {
    findIntraopMock.mockResolvedValue({ ...VALID_CASE.intraop, startTime: null })
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("missing_start_time")
  })

  it("returns 422, in words, when something was still running at the end of the case (10.9.0)", async () => {
    findIntraopMock.mockResolvedValue({
      ...VALID_CASE.intraop,
      startedAt: VALID_CASE.intraop.startTime,
      endedAt: VALID_CASE.intraop.endTime,
      keyEvents: { log: [{ id: "i1", ts: "2026-01-01T08:10:00.000Z", type: "infusion_start", infId: "prop", name: "Propofol", rate: "4", unit: "mg/kg/hr" }] },
    })
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("running_at_case_end")
    expect(body.error).toContain("still running at the end of the case")
  })

  it("returns 422 when intraop has no technique", async () => {
    findIntraopMock.mockResolvedValue({ ...VALID_CASE.intraop, techniques: [] })
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("missing_technique")
  })

  it("returns 422 when postop has no Aldrete subscore", async () => {
    findPostopMock.mockResolvedValue({ aldreteActivity: null, aldreteRespiration: null, aldreteCirculation: null, aldreteConsciousness: null, aldreteSpO2: null, disposition: "WARD" })

    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("missing_aldrete")
  })

  it("returns 422 when the Aldrete assessment is only partly done", async () => {
    // One subscore used to be enough, and core then counted the other four as
    // zero — a finalised record describing a patient nobody had assessed as
    // unresponsive and apnoeic.
    findPostopMock.mockResolvedValue({ ...VALID_CASE.postop, aldreteSpO2: null })

    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("missing_aldrete")
  })

  it("returns 422 when the preoperative assessment exists but is incomplete", async () => {
    // Existence was the only test, so a draft with nothing but an id could be
    // finalised through the API while every client refused to.
    findPreopMock.mockResolvedValue({ id: "preop-1" })

    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("incomplete_preop")
    // Every gap, not just the first: fixing them one at a time is a guessing game.
    expect(body.blockers.length).toBeGreaterThan(1)
    expect(body.blockers.flatMap((item: { path: string[] }) => item.path)).toContain("preop.demographics")
  })

  it("returns 422 when postop has no disposition", async () => {
    findPostopMock.mockResolvedValue({ ...VALID_CASE.postop, disposition: null })

    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.reason).toBe("missing_disposition")
  })

  it("writes the COMPLETE state before snapshotting inside one transaction", async () => {
    const order: string[] = []
    syncCaseRelationalMock.mockImplementation(() => { order.push("sync"); return Promise.resolve() })
    writeSnapshotAsyncMock.mockImplementation(() => { order.push("snapshot"); return Promise.resolve() })
    updateMock.mockImplementation(() => { order.push("update"); return Promise.resolve({ id: "case-1", status: "COMPLETE" }) })
    await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(order).toEqual(["sync", "update", "snapshot"])
  })

  it("blocks finalization when relational sync fails", async () => {
    syncCaseRelationalMock.mockRejectedValue(new Error("mirror failed"))
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toContain("relational clinical rows")
    expect(writeSnapshotAsyncMock).not.toHaveBeenCalled()
    expect(updateMock).not.toHaveBeenCalled()
  })

  it("returns 409 when case is already COMPLETE", async () => {
    findUniqueMock.mockResolvedValue({ userId: VALID_CASE.userId, status: "COMPLETE", institutionId: "inst-1" })
    const res = await POST(makeRequest(), { params: Promise.resolve({ id: "case-1" }) })
    expect(res.status).toBe(409)
    expect(writeSnapshotAsyncMock).not.toHaveBeenCalled()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const caseNurseFindMany = vi.fn()
const shiftFindMany = vi.fn()
vi.mock("@/lib/prisma", () => ({
  prisma: { caseNurse: { findMany: (...args: unknown[]) => caseNurseFindMany(...args) }, theatreNurseShift: { findMany: (...args: unknown[]) => shiftFindMany(...args) } },
}))

import { loadNurseScope } from "./nurse-scope"

const original = process.env.LOSPOR_CLOCK_TIMEZONE

beforeEach(() => {
  caseNurseFindMany.mockReset().mockResolvedValue([{ caseId: "c1" }, { caseId: "c2" }])
  shiftFindMany.mockReset().mockResolvedValue([{ theatreId: "t1" }])
})
afterEach(() => {
  if (original === undefined) delete process.env.LOSPOR_CLOCK_TIMEZONE
  else process.env.LOSPOR_CLOCK_TIMEZONE = original
})

describe("a nurse's cases and theatres today (10.9.0: the day is the hospital's)", () => {
  it("reads today's shifts for the hospital's calendar day, not UTC's", async () => {
    process.env.LOSPOR_CLOCK_TIMEZONE = "Europe/Sofia"
    // 23:30 UTC on 29 Nov is already 30 Nov, 01:30 in Sofia.
    const scope = await loadNurseScope("nurse-1", new Date("2026-11-29T23:30:00Z"))
    expect(scope.shiftDate).toBe("2026-11-30")
    expect(shiftFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "nurse-1", shiftDate: new Date("2026-11-30T00:00:00.000Z") } }))
  })

  it("follows another hospital zone, and the same instant is still the 29th west of UTC", async () => {
    process.env.LOSPOR_CLOCK_TIMEZONE = "America/New_York"
    const scope = await loadNurseScope("nurse-1", new Date("2026-11-29T23:30:00Z"))
    expect(scope.shiftDate).toBe("2026-11-29")
  })

  it("lists the cases still open to the nurse and the theatres of her shift", async () => {
    process.env.LOSPOR_CLOCK_TIMEZONE = "Europe/Sofia"
    const scope = await loadNurseScope("nurse-1", new Date("2026-11-29T10:00:00Z"))
    expect(scope).toEqual({ caseIds: ["c1", "c2"], theatreIds: ["t1"], shiftDate: "2026-11-29" })
    expect(caseNurseFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "nurse-1", case: { finalizedAt: null } } }))
  })
})

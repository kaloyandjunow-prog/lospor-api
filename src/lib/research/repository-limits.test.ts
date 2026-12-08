import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const db = vi.hoisted(() => ({ caseFindMany: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { case: { findMany: db.caseFindMany } } }))

import { RESEARCH_MAX_DISTRIBUTION_ROWS, ResearchQueryTooLargeError } from "./limits"
import { readResearchDistribution } from "./repository"
import { researchRouteError } from "./request"

vi.mock("@/lib/mobile-auth", () => ({ getAuthUser: vi.fn() }))
vi.mock("@/lib/hospital/status-events", () => ({ emitStatusEvent: vi.fn() }))

beforeEach(() => vi.clearAllMocks())

describe("how much one research request may hold", () => {
  it("asks the database for one row past the limit, so the limit can be seen", async () => {
    db.caseFindMany.mockResolvedValue([])
    await readResearchDistribution({}, "status")
    expect(db.caseFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: RESEARCH_MAX_DISTRIBUTION_ROWS + 1 }))
  })

  it("refuses a distribution over the limit instead of counting it", async () => {
    db.caseFindMany.mockResolvedValue(Array.from({ length: RESEARCH_MAX_DISTRIBUTION_ROWS + 1 }, (_, i) => ({ id: `c${i}`, status: "COMPLETE" })))
    await expect(readResearchDistribution({}, "status")).rejects.toBeInstanceOf(ResearchQueryTooLargeError)
  })

  it("counts a distribution within the limit as before", async () => {
    db.caseFindMany.mockResolvedValue([
      ...Array.from({ length: 60 }, (_, i) => ({ id: `a${i}`, status: "COMPLETE" })),
      ...Array.from({ length: 40 }, (_, i) => ({ id: `b${i}`, status: "DRAFT" })),
    ])
    const result = await readResearchDistribution({}, "status")
    expect(result.buckets.map(bucket => bucket.count).sort()).toEqual([40, 60])
  })

  it("answers a request that is too large with 413 and a code, not a generic failure", async () => {
    const response = researchRouteError(new ResearchQueryTooLargeError(10))
    expect(response.status).toBe(413)
    expect(await response.json()).toMatchObject({ code: "RESEARCH_QUERY_TOO_LARGE" })
  })
})

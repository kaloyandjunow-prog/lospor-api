import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const db = vi.hoisted(() => ({
  institutionFindMany: vi.fn(),
  caseFindMany: vi.fn(),
  readAll: vi.fn(),
}))

vi.mock("@/lib/prisma", () => ({
  prisma: {
    institution: { findMany: db.institutionFindMany },
    case: { findMany: db.caseFindMany },
  },
}))
vi.mock("./repository", async importOriginal => ({
  ...(await importOriginal<typeof import("./repository")>()),
  readAllResearchSummaries: db.readAll,
  readBenchmarkFieldStatusCounts: vi.fn().mockResolvedValue(new Map()),
}))
vi.mock("./cohort-where", async importOriginal => ({
  ...(await importOriginal<typeof import("./cohort-where")>()),
  compileResearchWhere: vi.fn().mockResolvedValue({}),
}))

import type { ResearchContext } from "./access"
import { benchmarkResearchCohort } from "./service"

const request = (institutionIds?: string[]) => ({
  metric: "caseCount",
  interval: "month",
  cohort: {},
  ...(institutionIds ? { institutionIds } : {}),
}) as never

function context(scopeKind: "ALL" | "INSTITUTIONS", institutionIds: string[]): ResearchContext {
  const scope = { allInstitutions: scopeKind === "ALL", institutionIds }
  return { scopeKind, institutionIds, actionScopes: { query: scope, inspectCases: scope } } as unknown as ResearchContext
}

beforeEach(() => {
  vi.clearAllMocks()
  db.readAll.mockResolvedValue([])
  db.institutionFindMany.mockResolvedValue([])
  db.caseFindMany.mockResolvedValue([])
})

describe("a benchmark that names institutions", () => {
  it("returns nothing, and reads nothing, when none of them is one the user may see", async () => {
    const result = await benchmarkResearchCohort(request(["inst-b"]), context("INSTITUTIONS", ["inst-a"]))
    expect(result.points).toEqual([])
    expect(db.readAll).not.toHaveBeenCalled()
  })

  it("is limited to the named institutions that the user may see", async () => {
    await benchmarkResearchCohort(request(["inst-a", "inst-b"]), context("INSTITUTIONS", ["inst-a"]))
    expect(db.institutionFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ["inst-a"] } } }))
  })

  it("still answers over the user's whole scope when no institution was named", async () => {
    await benchmarkResearchCohort(request(), context("INSTITUTIONS", ["inst-a"]))
    expect(db.readAll).toHaveBeenCalledTimes(1)
  })

  it("lets a user with the whole database name any institution", async () => {
    await benchmarkResearchCohort(request(["inst-b"]), context("ALL", []))
    expect(db.readAll).toHaveBeenCalledTimes(1)
  })
})

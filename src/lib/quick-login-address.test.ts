import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/audit", () => ({ logAuditInTransaction: vi.fn() }))

import { quickLoginClientAddress } from "./quick-login"

describe("the address quick login limits by", () => {
  it("takes the last hop, the one the nearest proxy added, not what the caller wrote first", () => {
    expect(quickLoginClientAddress(new Headers({ "x-forwarded-for": "6.6.6.6, 10.0.0.7" }))).toBe("10.0.0.7")
    expect(quickLoginClientAddress(new Headers({ "x-forwarded-for": "10.0.0.7" }))).toBe("10.0.0.7")
    expect(quickLoginClientAddress(new Headers())).toBe("unknown")
  })
})

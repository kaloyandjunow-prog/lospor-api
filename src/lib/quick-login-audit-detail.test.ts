import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
const audit = vi.hoisted(() => vi.fn())
vi.mock("@/lib/audit", () => ({ logAuditInTransaction: audit }))

import { dropQuickLoginPinOnPasswordChange } from "./quick-login"

// A hospital appliance refuses audit details whose key ends in reason, note, message, name, link, url, token or secret
// (free text could carry a patient's details), and an audit write that is refused aborts the password change.
const REFUSED_KEY = /(reason|note|message|name|link|url|token|secret|password|credential)$/i

describe("the audit row of a PIN that goes with the password", () => {
  it("carries no key a hospital's audit would refuse, or the password change would fail for anyone with a PIN", async () => {
    const tx = { quickLoginPin: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) } }
    await dropQuickLoginPinOnPasswordChange(tx as never, "user-1")
    expect(audit).toHaveBeenCalledTimes(1)
    const detail = audit.mock.calls[0][4] as Record<string, unknown>
    expect(Object.keys(detail).filter(key => REFUSED_KEY.test(key))).toEqual([])
  })
})

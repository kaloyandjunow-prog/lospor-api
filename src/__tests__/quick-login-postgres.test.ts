import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { config as loadDotenv } from "dotenv"
import bcrypt from "bcryptjs"

vi.mock("server-only", () => ({}))

const runPostgres = process.env.LOSPOR_POSTGRES_INTEGRATION === "true"
if (runPostgres && !process.env.DATABASE_URL) loadDotenv({ quiet: true })
// Signs the test sessions only; never a real secret.
process.env.LOSPOR_AUTH_SECRET ??= "quick-login-postgres-test-secret-0123456789abcdef"

/**
 * Quick login on registered tablets (2026-12-11), against PostgreSQL: off until switched on; a tablet pairs once
 * with a one-time code; a password sign-in there makes the person a name on it; name + PIN signs in, the person
 * before is signed out; wrong PINs lock it until the full password; the password expires the PIN; removing the
 * tablet signs everyone out; administrators never.
 */
describe.skipIf(!runPostgres)("quick login, PostgreSQL", () => {
  let prisma: typeof import("@/lib/prisma").prisma
  let ql: typeof import("@/lib/quick-login")
  let route: typeof import("@/app/v1/auth/quick-login/route")

  const suffix = randomUUID().slice(0, 8)
  const doctorId = `ql-doctor-${suffix}`
  const nurseId = `ql-nurse-${suffix}`
  const adminId = `ql-admin-${suffix}`
  const operatorId = `ql-operator-${suffix}`
  const strangerId = `ql-stranger-${suffix}`
  const people = [doctorId, nurseId, adminId, operatorId, strangerId]
  let previousPolicy: Awaited<ReturnType<typeof prisma.quickLoginPolicy.findUnique>> = null
  let tabletId = ""
  let secret = ""

  const passwordLogin = (userId: string, role: string, tabletSecret: string | null, now = new Date()) =>
    prisma.$transaction(async tx => {
      const tablet = await ql.recordPasswordLogin(tx, { userId, role, tabletSecret, now })
      const jti = randomUUID()
      await tx.authSession.create({
        data: { jti, userId, clientType: "PWA", deviceLabel: "test", issuedAt: now, expiresAt: new Date(now.getTime() + 8 * 3600_000), quickLoginTabletId: tablet },
      })
      return jti
    })
  const quickLogin = async (userId: string, pin: string, tabletSecret = secret) => {
    const response = await route.POST(new Request("http://localhost/v1/auth/quick-login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-lospor-tablet": tabletSecret, "x-lospor-client": "pwa", "x-forwarded-for": `ql-${suffix}` },
      body: JSON.stringify({ userId, pin }),
    }) as never)
    return { status: response.status, body: await response.json() as Record<string, unknown>, cookie: response.headers.get("set-cookie") }
  }
  const openSessions = (userId: string) => prisma.authSession.count({ where: { userId, revokedAt: null } })

  beforeAll(async () => {
    ;({ prisma } = await import("@/lib/prisma"))
    ql = await import("@/lib/quick-login")
    route = await import("@/app/v1/auth/quick-login/route")
    previousPolicy = await prisma.quickLoginPolicy.findUnique({ where: { id: "local" } })
    await prisma.quickLoginPolicy.deleteMany({ where: { id: "local" } })
    const hash = await bcrypt.hash("not-used", 4)
    for (const [id, role, firstName] of [[doctorId, "MEMBER", "Иван"], [nurseId, "MEMBER", "Мария"], [adminId, "ADMIN", "Админ"], [operatorId, "ADMIN", "Оператор"], [strangerId, "MEMBER", "Непознат"]] as const) {
      await prisma.user.create({
        data: { id, email: `${id}@example.test`, username: id, usernameCanonical: id.toLowerCase(), name: firstName, firstName, lastName: "Тест", passwordHash: hash, role, activatedAt: new Date() },
      })
    }
  })

  afterAll(async () => {
    if (!prisma) return
    await prisma.quickLoginTablet.deleteMany({ where: { createdById: operatorId } })
    await prisma.auditLog.deleteMany({ where: { userId: { in: people } } })
    await prisma.authSession.deleteMany({ where: { userId: { in: people } } })
    await prisma.user.deleteMany({ where: { id: { in: people } } })
    await prisma.quickLoginPolicy.deleteMany({ where: { id: "local" } })
    if (previousPolicy) await prisma.quickLoginPolicy.create({ data: previousPolicy })
    await prisma.$disconnect()
  })

  it("is unavailable while switched off, even to a paired tablet", async () => {
    expect(await ql.quickLoginTabletView(null)).toMatchObject({ enabled: false, available: false })
    await expect(ql.setQuickLoginPin({ userId: doctorId, role: "MEMBER", pin: "2580" })).rejects.toMatchObject({ code: "UNAVAILABLE" })
    expect(await ql.pairQuickLoginTablet({ code: "ABCD2345" })).toBeNull()
  })

  it("pairs a tablet once with its one-time code", async () => {
    await ql.writeQuickLoginPolicy({ enabled: true, pinLength: 4, maxAttempts: 3, passwordEveryDays: 30, recentDays: 14, idleLogoutMinutes: 30 }, operatorId)
    const added = await ql.addQuickLoginTablet("  Операционна   3 ", operatorId)
    tabletId = added.id
    expect(added.name).toBe("Операционна 3")
    expect(await ql.pairQuickLoginTablet({ code: "ZZZZ2222" })).toBeNull()
    const paired = await ql.pairQuickLoginTablet({ code: added.pairingCode.toLowerCase().replace(/^(....)/, "$1-") })
    expect(paired?.tabletName).toBe("Операционна 3")
    secret = paired!.secret
    expect(await ql.pairQuickLoginTablet({ code: added.pairingCode })).toBeNull() // used
    const stored = await prisma.quickLoginTablet.findUniqueOrThrow({ where: { id: tabletId } })
    expect(stored.secretDigest).toBe(ql.quickLoginDigest(secret))
    expect(stored.pairingCodeDigest).toBeNull()
    expect(JSON.stringify(stored)).not.toContain(secret)
    const view = await ql.quickLoginTabletView(secret)
    expect(view).toMatchObject({ enabled: true, available: true, tabletName: "Операционна 3", pinLength: 4, idleLogoutMinutes: 30, people: [] })
  })

  it("offers a person on the tablet after a password sign-in there, once they have a PIN", async () => {
    await passwordLogin(doctorId, "MEMBER", secret)
    expect((await ql.quickLoginTabletView(secret)).people).toEqual([]) // no PIN yet
    await expect(ql.setQuickLoginPin({ userId: doctorId, role: "MEMBER", pin: "1234" })).rejects.toMatchObject({ code: "SEQUENCE" })
    await ql.setQuickLoginPin({ userId: doctorId, role: "MEMBER", pin: "2580" })
    expect((await prisma.quickLoginPin.findUniqueOrThrow({ where: { userId: doctorId } })).pinHash).not.toContain("2580")
    expect((await ql.quickLoginTabletView(secret)).people).toEqual([{ id: doctorId, name: "Иван Тест" }])
  })

  it("never lets an administrator in with a PIN or onto a tablet's names", async () => {
    await passwordLogin(adminId, "ADMIN", secret)
    await expect(ql.setQuickLoginPin({ userId: adminId, role: "ADMIN", pin: "2580" })).rejects.toMatchObject({ code: "NOT_ALLOWED" })
    await prisma.quickLoginPin.create({ data: { userId: adminId, pinHash: await bcrypt.hash("2580", 4), passwordVerifiedAt: new Date() } })
    expect((await ql.quickLoginTabletView(secret)).people.map(p => p.id)).not.toContain(adminId)
    const refused = await quickLogin(adminId, "2580")
    expect(refused).toMatchObject({ status: 401, body: { code: "WRONG_PIN" } }) // not told apart from any other refusal
  })

  it("answers someone this tablet does not list as a wrong PIN, uncounted, never as an error", async () => {
    // A PIN set elsewhere, never signed in on this tablet: even the right PIN is refused, and nothing is counted.
    await prisma.quickLoginPin.create({ data: { userId: strangerId, pinHash: await bcrypt.hash("2580", 4), passwordVerifiedAt: new Date() } })
    expect(await quickLogin(strangerId, "2580")).toMatchObject({ status: 401, body: { code: "WRONG_PIN" } })
    expect(await quickLogin(`nobody-${suffix}`, "2580")).toMatchObject({ status: 401, body: { code: "WRONG_PIN" } })
    expect((await prisma.quickLoginPin.findUniqueOrThrow({ where: { userId: strangerId } })).failedAttempts).toBe(0)
    // Listed, but not signed in here within the hospital's days: the tablet no longer offers the name, nor accepts it.
    await prisma.quickLoginTabletUser.update({
      where: { tabletId_userId: { tabletId, userId: doctorId } },
      data: { lastLoginAt: new Date(Date.now() - 15 * 86_400_000) },
    })
    expect((await quickLogin(doctorId, "2580")).body.code).toBe("WRONG_PIN")
    await passwordLogin(doctorId, "MEMBER", secret) // signing in there again brings the name back
  })

  it("signs in with name + PIN, and the next person signs the one before out", async () => {
    const ok = await quickLogin(doctorId, "2580")
    expect(ok.status).toBe(200)
    expect(ok.cookie).toMatch(/HttpOnly/i)
    expect(await openSessions(doctorId)).toBeGreaterThanOrEqual(1)

    await passwordLogin(nurseId, "MEMBER", secret)
    expect(await openSessions(doctorId)).toBe(0) // the nurse's password sign-in on this tablet ended the doctor's
    await ql.setQuickLoginPin({ userId: nurseId, role: "MEMBER", pin: "7391" })
    expect((await quickLogin(doctorId, "2580")).status).toBe(200)
    expect(await openSessions(nurseId)).toBe(0)
    expect(await prisma.auditLog.count({ where: { userId: doctorId, action: "QUICK_LOGIN", entityId: tabletId } })).toBe(2)
  })

  it("drops a PIN when the password is changed or reset", async () => {
    await prisma.$transaction(tx => ql.dropQuickLoginPinOnPasswordChange(tx, strangerId))
    expect(await prisma.quickLoginPin.count({ where: { userId: strangerId } })).toBe(0)
    expect(await prisma.auditLog.count({ where: { userId: strangerId, action: "QUICK_LOGIN_PIN_REMOVE" } })).toBe(1)
    await prisma.$transaction(tx => ql.dropQuickLoginPinOnPasswordChange(tx, strangerId)) // none left: nothing to do
  })

  it("refuses an unknown tablet the same way it refuses a switched-off one", async () => {
    expect((await quickLogin(doctorId, "2580", "x".repeat(64))).body.code).toBe("UNAVAILABLE")
  })

  it("locks after the hospital's number of wrong PINs until the full password", async () => {
    expect((await quickLogin(nurseId, "0001")).body).toMatchObject({ code: "WRONG_PIN", attemptsLeft: 2 })
    expect((await quickLogin(nurseId, "0002")).body).toMatchObject({ code: "WRONG_PIN", attemptsLeft: 1 })
    expect((await quickLogin(nurseId, "0003")).body.code).toBe("LOCKED")
    expect((await quickLogin(nurseId, "7391")).body.code).toBe("LOCKED") // the right PIN no longer helps
    expect(await prisma.auditLog.count({ where: { userId: nurseId, action: "QUICK_LOGIN_LOCKED" } })).toBe(1)
    await passwordLogin(nurseId, "MEMBER", null) // anywhere
    expect((await quickLogin(nurseId, "7391")).status).toBe(200)
  })

  it("asks for the full password again once it is older than the hospital allows", async () => {
    await prisma.quickLoginPin.update({ where: { userId: doctorId }, data: { passwordVerifiedAt: new Date(Date.now() - 31 * 86_400_000) } })
    expect((await quickLogin(doctorId, "2580")).body.code).toBe("PASSWORD_DUE")
    await passwordLogin(doctorId, "MEMBER", null)
    expect((await quickLogin(doctorId, "2580")).status).toBe(200)
  })

  it("signs everyone out of a removed tablet and forgets its secret", async () => {
    expect(await openSessions(doctorId)).toBeGreaterThanOrEqual(1)
    await ql.removeQuickLoginTablet(tabletId, operatorId)
    expect(await prisma.authSession.count({ where: { quickLoginTabletId: tabletId, revokedAt: null } })).toBe(0)
    expect((await ql.quickLoginTabletView(secret)).available).toBe(false)
    expect((await quickLogin(doctorId, "2580")).body.code).toBe("UNAVAILABLE")
    expect(await ql.listQuickLoginTablets()).toEqual(expect.not.arrayContaining([expect.objectContaining({ id: tabletId })]))
  })

  it("ends the sessions opened through it when switched off", async () => {
    const again = await ql.addQuickLoginTablet("Операционна 4", operatorId)
    const paired = await ql.pairQuickLoginTablet({ code: again.pairingCode })
    secret = paired!.secret
    await passwordLogin(doctorId, "MEMBER", secret)
    expect((await quickLogin(doctorId, "2580")).status).toBe(200)
    const password = await passwordLogin(nurseId, "MEMBER", null) // not on a tablet: stays
    await ql.writeQuickLoginPolicy({ enabled: false }, operatorId)
    expect(await prisma.authSession.count({ where: { quickLoginTabletId: again.id, revokedAt: null } })).toBe(0)
    expect(await prisma.authSession.count({ where: { jti: password, revokedAt: null } })).toBe(1)
    expect((await ql.quickLoginTabletView(secret)).available).toBe(false)
  })
})

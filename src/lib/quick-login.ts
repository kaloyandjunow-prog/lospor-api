import "server-only"
import { createHash, randomBytes, randomInt } from "node:crypto"
import bcrypt from "bcryptjs"
import {
  QUICK_LOGIN_DEVICE_HEADER,
  QUICK_LOGIN_MAX_PEOPLE,
  QUICK_LOGIN_PAIRING_CODE_ALPHABET,
  QUICK_LOGIN_PAIRING_CODE_LENGTH,
  QUICK_LOGIN_PAIRING_TTL_MINUTES,
  normalizeQuickLoginPairingCode,
  normalizeQuickLoginPolicy,
  quickLoginAllowedForRole,
  quickLoginPasswordDue,
  quickLoginPinProblem,
  type QuickLoginFailure,
  type QuickLoginPolicy,
  type QuickLoginTabletView,
} from "@lospor/core/quick-login"
import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { logAuditInTransaction } from "@/lib/audit"
import { buildDisplayName } from "@/lib/account-profile"
import { AUTH_TOKEN_TTL_SECONDS } from "@/lib/mobile-auth"

/**
 * Quick login on a hospital's registered tablets (2026-12-11). A tablet holds a random secret it was given once,
 * when it was paired with a one-time code from Status; people who signed in on it with their password appear as
 * names there, and sign in again with name + PIN. The cloud never has a policy row, so every path here answers
 * "unavailable" there.
 *
 * Kept: SHA-256 digests of the tablet secret and pairing code (both random and long, so a fast digest is enough),
 * and a bcrypt hash of the PIN. A PIN is short, so what protects it is that it only works on a registered tablet,
 * locks after the hospital's number of wrong tries, and expires with the full password.
 */

type Db = PrismaClient | Prisma.TransactionClient

const POLICY_ID = "local"
const PIN_BCRYPT_ROUNDS = 10
// A real hash of nothing anyone can type, made once: a missing person or PIN is compared against it.
let dummyPinHash: string | null = null
function dummyPin(): string { return (dummyPinHash ??= bcrypt.hashSync(randomBytes(16).toString("hex"), PIN_BCRYPT_ROUNDS)) }
const DAY_MS = 24 * 60 * 60 * 1000

export function quickLoginDigest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex")
}

export async function readQuickLoginPolicy(db: Db = prisma): Promise<QuickLoginPolicy> {
  const row = await db.quickLoginPolicy.findUnique({ where: { id: POLICY_ID } })
  return normalizeQuickLoginPolicy(row)
}

/** The tablet secret a request carries, if it is shaped like one. */
export function quickLoginTabletSecret(headers: Headers): string | null {
  const value = headers.get(QUICK_LOGIN_DEVICE_HEADER)?.trim() ?? ""
  return /^[A-Za-z0-9_-]{40,100}$/.test(value) ? value : null
}

/** The registered, paired, not removed tablet a secret belongs to. */
export async function findQuickLoginTablet(secret: string | null, db: Db = prisma) {
  if (!secret) return null
  const tablet = await db.quickLoginTablet.findUnique({ where: { secretDigest: quickLoginDigest(secret) } })
  return tablet && tablet.pairedAt && !tablet.revokedAt ? tablet : null
}

function accountCanSignIn(user: {
  activatedAt: Date | null
  deletedAt: Date | null
  suspendedAt: Date | null
  recoveryRequiredAt: Date | null
  anonymizedAt: Date | null
  role: string
  accountKind: string
}): boolean {
  // A research-only account never enters the clinical app, so it never gets a PIN way in either.
  return user.accountKind !== "RESEARCH_ONLY" && !!user.activatedAt && !user.deletedAt && !user.suspendedAt && !user.recoveryRequiredAt && !user.anonymizedAt
    && quickLoginAllowedForRole(user.role)
}

/** What a tablet shows before anyone signs in: whether quick login works here, and whose names. */
export async function quickLoginTabletView(secret: string | null, now: Date = new Date()): Promise<QuickLoginTabletView> {
  const policy = await readQuickLoginPolicy()
  const closed: QuickLoginTabletView = {
    enabled: policy.enabled, available: false, tabletName: null, pinLength: policy.pinLength, idleLogoutMinutes: null, people: [],
  }
  if (!policy.enabled) return closed
  const tablet = await findQuickLoginTablet(secret)
  if (!tablet) return closed
  const rows = await prisma.quickLoginTabletUser.findMany({
    where: { tabletId: tablet.id, lastLoginAt: { gte: new Date(now.getTime() - policy.recentDays * DAY_MS) }, user: { quickLoginPin: { isNot: null } } },
    orderBy: { lastLoginAt: "desc" },
    take: QUICK_LOGIN_MAX_PEOPLE * 2,
    select: {
      user: {
        select: {
          id: true, title: true, firstName: true, lastName: true, role: true, accountKind: true,
          activatedAt: true, deletedAt: true, suspendedAt: true, recoveryRequiredAt: true, anonymizedAt: true,
        },
      },
    },
  })
  const people = rows
    .map(row => row.user)
    .filter(accountCanSignIn)
    .slice(0, QUICK_LOGIN_MAX_PEOPLE)
    .map(user => ({ id: user.id, name: buildDisplayName(user) || "—" }))
  return { enabled: true, available: true, tabletName: tablet.name, pinLength: policy.pinLength, idleLogoutMinutes: policy.idleLogoutMinutes, people }
}

/**
 * After a correct full password (any device): the PIN is trusted again for the hospital's number of days, and a
 * lock from wrong PINs is lifted. On a registered tablet, the person is also remembered there, and the session is
 * tied to the tablet so the next person to sign in on it ends it. Returns the tablet id for the session row.
 */
export async function recordPasswordLogin(
  tx: Prisma.TransactionClient,
  input: { userId: string; role: string; tabletSecret: string | null; now: Date },
): Promise<string | null> {
  await tx.quickLoginPin.updateMany({
    where: { userId: input.userId },
    data: { passwordVerifiedAt: input.now, failedAttempts: 0, lockedAt: null },
  })
  if (!input.tabletSecret || !quickLoginAllowedForRole(input.role)) return null
  const policy = await readQuickLoginPolicy(tx)
  if (!policy.enabled) return null
  const tablet = await findQuickLoginTablet(input.tabletSecret, tx)
  if (!tablet) return null
  await tx.quickLoginTabletUser.upsert({
    where: { tabletId_userId: { tabletId: tablet.id, userId: input.userId } },
    create: { tabletId: tablet.id, userId: input.userId, lastLoginAt: input.now },
    update: { lastLoginAt: input.now },
  })
  await endTabletSessions(tx, tablet.id, input.now, "QUICK_LOGIN_NEXT_PERSON", input.userId)
  await tx.quickLoginTablet.update({ where: { id: tablet.id }, data: { lastUsedAt: input.now } })
  return tablet.id
}

/** End the sessions open on a tablet (the next person signed in there, or the tablet was removed). */
export async function endTabletSessions(
  tx: Prisma.TransactionClient,
  tabletId: string,
  now: Date,
  reason: string,
  exceptUserId?: string,
): Promise<number> {
  const result = await tx.authSession.updateMany({
    where: { quickLoginTabletId: tabletId, revokedAt: null, expiresAt: { gt: now }, ...(exceptUserId ? { userId: { not: exceptUserId } } : {}) },
    data: { revokedAt: now, revokedReason: reason },
  })
  return result.count
}

export type QuickLoginUser = NonNullable<Awaited<ReturnType<typeof loadQuickLoginUser>>>

function loadQuickLoginUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: { institution: true, legalAcceptances: { orderBy: { acceptedAt: "desc" } }, quickLoginPin: true },
  })
}

export type QuickLoginAttempt =
  | { ok: true; user: QuickLoginUser; tabletId: string }
  | { ok: false; failure: QuickLoginFailure; attemptsLeft?: number }

/**
 * Check a name + PIN on a tablet. Someone this tablet does not list (unknown, no PIN, not signed in here within the
 * hospital's number of days, or an account that cannot sign in) is answered as a wrong PIN, uncounted, so a tablet's
 * secret cannot be used to find out who has a PIN. For someone it does list, a lock or an overdue password is told,
 * as the tablet lists that person anyway. A wrong PIN is counted with an atomic increment, so two guesses at once
 * cannot both slip under the limit.
 */
export async function attemptQuickLogin(input: { tabletSecret: string | null; userId: string; pin: string; now?: Date }): Promise<QuickLoginAttempt> {
  const now = input.now ?? new Date()
  const policy = await readQuickLoginPolicy()
  if (!policy.enabled) return { ok: false, failure: "UNAVAILABLE" }
  const tablet = await findQuickLoginTablet(input.tabletSecret)
  if (!tablet) return { ok: false, failure: "UNAVAILABLE" }

  const user = await loadQuickLoginUser(input.userId)
  const pin = user?.quickLoginPin ?? null
  const remembered = user
    ? await prisma.quickLoginTabletUser.findUnique({
      where: { tabletId_userId: { tabletId: tablet.id, userId: user.id } },
      select: { lastLoginAt: true },
    })
    : null
  const listed = !!remembered && remembered.lastLoginAt.getTime() >= now.getTime() - policy.recentDays * DAY_MS
  // Compare even when there is nothing to compare against, so a missing person or PIN takes the same time.
  const pinMatches = await bcrypt.compare(input.pin, pin?.pinHash ?? dummyPin())
  if (!user || !pin || !listed || !accountCanSignIn(user)) return { ok: false, failure: "WRONG_PIN" }
  if (pin.lockedAt) return { ok: false, failure: "LOCKED" }
  if (quickLoginPasswordDue(pin.passwordVerifiedAt, policy, now)) return { ok: false, failure: "PASSWORD_DUE" }

  // Every try, right or wrong, is counted first, in one statement that also refuses once the limit is reached or
  // the PIN is locked. Parallel guesses therefore cannot all get past a check made before any of them was counted,
  // and a correct guess in a burst cannot succeed after the lock. A good sign-in resets the count.
  const reserved = await prisma.quickLoginPin.updateMany({
    where: { userId: user.id, lockedAt: null, failedAttempts: { lt: policy.maxAttempts } },
    data: { failedAttempts: { increment: 1 } },
  })
  if (reserved.count === 0) return { ok: false, failure: "LOCKED" }

  if (!pinMatches) {
    return prisma.$transaction(async tx => {
      const counted = await tx.quickLoginPin.findUniqueOrThrow({ where: { userId: user.id }, select: { failedAttempts: true } })
      const attemptsLeft = Math.max(0, policy.maxAttempts - counted.failedAttempts)
      if (attemptsLeft === 0) {
        // Parallel tries can all see the limit reached: the lock, and its audit row, are made once.
        const locked = await tx.quickLoginPin.updateMany({ where: { userId: user.id, lockedAt: null }, data: { lockedAt: now } })
        if (locked.count > 0) await logAuditInTransaction(tx, user.id, "QUICK_LOGIN_LOCKED", tablet.id, { tablet: tablet.name, attempts: counted.failedAttempts })
        return { ok: false as const, failure: "LOCKED" as const }
      }
      await logAuditInTransaction(tx, user.id, "QUICK_LOGIN_FAILED", tablet.id, { tablet: tablet.name, attemptsLeft })
      return { ok: false as const, failure: "WRONG_PIN" as const, attemptsLeft }
    })
  }
  return { ok: true, user, tabletId: tablet.id }
}

/**
 * The address a request came from, for rate limiting: the last hop of x-forwarded-for, the one the nearest proxy added.
 * Anything before it is whatever the caller wrote, so it cannot be used to start a fresh bucket for every request.
 */
export function quickLoginClientAddress(headers: Headers): string {
  const hops = (headers.get("x-forwarded-for") ?? "").split(",").map(hop => hop.trim()).filter(Boolean)
  return hops[hops.length - 1] ?? "unknown"
}

/** Whether this person is on this tablet's list now (signed in there with their password recently, and has a PIN). */
export async function quickLoginPersonListed(tabletId: string, userId: string, now: Date = new Date()): Promise<boolean> {
  const policy = await readQuickLoginPolicy()
  const row = await prisma.quickLoginTabletUser.findFirst({
    where: { tabletId, userId, lastLoginAt: { gte: new Date(now.getTime() - policy.recentDays * DAY_MS) }, user: { quickLoginPin: { isNot: null } } },
    select: { userId: true },
  })
  return !!row
}

/** The bookkeeping of a quick login that succeeded, inside the transaction that opens its session. */
export async function recordQuickLogin(
  tx: Prisma.TransactionClient,
  input: { userId: string; tabletId: string; jti: string; now: Date },
): Promise<void> {
  await tx.quickLoginPin.update({ where: { userId: input.userId }, data: { failedAttempts: 0 } })
  await endTabletSessions(tx, input.tabletId, input.now, "QUICK_LOGIN_NEXT_PERSON", input.userId)
  const tablet = await tx.quickLoginTablet.update({ where: { id: input.tabletId }, data: { lastUsedAt: input.now } })
  await tx.quickLoginTabletUser.update({
    where: { tabletId_userId: { tabletId: input.tabletId, userId: input.userId } },
    data: { lastLoginAt: input.now },
  })
  await logAuditInTransaction(tx, input.userId, "QUICK_LOGIN", input.tabletId, { tablet: tablet.name, session: input.jti })
}

/**
 * Ends the sessions opened with a PIN, and leaves those opened with the full password. A session row only names its
 * tablet, whichever way it was opened, so the PIN ones are read from the audit row each quick login writes in the
 * same transaction. A row from before it named the session ends that person's sessions on that tablet.
 */
async function endPinSessions(tx: Prisma.TransactionClient, now: Date, reason: string): Promise<void> {
  const opened = await tx.auditLog.findMany({
    // Every session older than its lifetime has ended by itself; the extra hour covers a clock difference.
    where: { action: "QUICK_LOGIN", createdAt: { gt: new Date(now.getTime() - AUTH_TOKEN_TTL_SECONDS * 1000 - 3600_000) } },
    select: { userId: true, entityId: true, detail: true },
  })
  const jtis: string[] = []
  const unnamed: { userId: string; quickLoginTabletId: string }[] = []
  for (const row of opened) {
    const session = (row.detail as { session?: unknown } | null)?.session
    if (typeof session === "string") jtis.push(session)
    else unnamed.push({ userId: row.userId, quickLoginTabletId: row.entityId })
  }
  if (jtis.length === 0 && unnamed.length === 0) return
  await tx.authSession.updateMany({
    where: { revokedAt: null, expiresAt: { gt: now }, OR: [{ jti: { in: jtis } }, ...unnamed] },
    data: { revokedAt: now, revokedReason: reason },
  })
}

/** A person's own PIN state, for Settings. */
export async function quickLoginPinState(userId: string, role: string, now: Date = new Date()) {
  const policy = await readQuickLoginPolicy()
  const pin = await prisma.quickLoginPin.findUnique({ where: { userId } })
  return {
    available: policy.enabled && quickLoginAllowedForRole(role),
    pinLength: policy.pinLength,
    hasPin: !!pin,
    locked: !!pin?.lockedAt,
    passwordDue: pin ? quickLoginPasswordDue(pin.passwordVerifiedAt, policy, now) : false,
  }
}

export class QuickLoginPinError extends Error {
  constructor(readonly code: "UNAVAILABLE" | "NOT_ALLOWED" | "LENGTH" | "DIGITS" | "SAME_DIGIT" | "SEQUENCE") {
    super(code)
  }
}

/** Check a PIN against the policy and the person's role, and hash it; throws QuickLoginPinError. Nothing is stored. */
export async function prepareQuickLoginPin(input: { role: string; pin: string }): Promise<{ pinHash: string; pinLength: number }> {
  const policy = await readQuickLoginPolicy()
  if (!policy.enabled) throw new QuickLoginPinError("UNAVAILABLE")
  if (!quickLoginAllowedForRole(input.role)) throw new QuickLoginPinError("NOT_ALLOWED")
  const problem = quickLoginPinProblem(input.pin, policy.pinLength)
  if (problem) throw new QuickLoginPinError(problem)
  return { pinHash: await bcrypt.hash(input.pin, PIN_BCRYPT_ROUNDS), pinLength: policy.pinLength }
}

/** Store a prepared PIN inside the caller's transaction. The password was verified or set just now. */
export async function storeQuickLoginPin(
  tx: Prisma.TransactionClient,
  input: { userId: string; pinHash: string; pinLength: number; now: Date },
): Promise<void> {
  await tx.quickLoginPin.upsert({
    where: { userId: input.userId },
    create: { userId: input.userId, pinHash: input.pinHash, passwordVerifiedAt: input.now },
    update: { pinHash: input.pinHash, passwordVerifiedAt: input.now, failedAttempts: 0, lockedAt: null },
  })
  await logAuditInTransaction(tx, input.userId, "QUICK_LOGIN_PIN_SET", input.userId, { pinLength: input.pinLength })
}

/** Set or replace a PIN. The caller has just checked the current password, which also counts as a password sign-in. */
export async function setQuickLoginPin(input: { userId: string; role: string; pin: string; now?: Date }): Promise<void> {
  const now = input.now ?? new Date()
  const prepared = await prepareQuickLoginPin(input)
  await prisma.$transaction(tx => storeQuickLoginPin(tx, { userId: input.userId, now, ...prepared }))
}

/**
 * A password was changed or reset: the PIN that went with the old one stops working, and the person sets a new one
 * after signing in with the new password. Called inside the transaction that changes the password.
 */
export async function dropQuickLoginPinOnPasswordChange(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const removed = await tx.quickLoginPin.deleteMany({ where: { userId } })
  if (removed.count > 0) await logAuditInTransaction(tx, userId, "QUICK_LOGIN_PIN_REMOVE", userId, { cause: "password changed" })
}

export async function removeQuickLoginPin(userId: string): Promise<boolean> {
  return prisma.$transaction(async tx => {
    const removed = await tx.quickLoginPin.deleteMany({ where: { userId } })
    if (removed.count === 0) return false
    await logAuditInTransaction(tx, userId, "QUICK_LOGIN_PIN_REMOVE", userId)
    return true
  })
}

// ---- Status (through the hospital control plane) ----------------------------------------------------------------

function newPairingCode(): string {
  let code = ""
  for (let i = 0; i < QUICK_LOGIN_PAIRING_CODE_LENGTH; i++) code += QUICK_LOGIN_PAIRING_CODE_ALPHABET[randomInt(QUICK_LOGIN_PAIRING_CODE_ALPHABET.length)]
  return code
}

export async function writeQuickLoginPolicy(input: unknown, actorId: string, now: Date = new Date()): Promise<QuickLoginPolicy> {
  const policy = normalizeQuickLoginPolicy(input)
  return prisma.$transaction(async tx => {
    const data = { ...policy, changedAt: now, changedById: actorId }
    // A PIN is stored only as a hash, so its length cannot be checked later: PINs made under another length would
    // be refused at every try and count towards the lock. They are removed instead; people choose a new one in
    // Settings after their next password sign-in (and the tablet no longer lists them until then).
    const previous = await tx.quickLoginPolicy.findUnique({ where: { id: POLICY_ID }, select: { pinLength: true } })
    const pinsRemoved = previous && previous.pinLength !== policy.pinLength ? (await tx.quickLoginPin.deleteMany({})).count : 0
    await tx.quickLoginPolicy.upsert({ where: { id: POLICY_ID }, create: { id: POLICY_ID, ...data }, update: data })
    if (!policy.enabled) {
      // Switching it off ends the sessions opened through it at once; password sessions stay.
      await endPinSessions(tx, now, "QUICK_LOGIN_SWITCHED_OFF")
    }
    await logAuditInTransaction(tx, actorId, "QUICK_LOGIN_POLICY_UPDATE", POLICY_ID, { ...policy, pinsRemoved })
    return policy
  })
}

/** Register a tablet: returns its one-time pairing code, shown once in Status and never stored readably. */
export async function addQuickLoginTablet(name: string, actorId: string, now: Date = new Date()) {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 60)
  if (!clean) throw new Error("A tablet needs a name")
  return prisma.$transaction(async tx => {
    const code = newPairingCode()
    const expiresAt = new Date(now.getTime() + QUICK_LOGIN_PAIRING_TTL_MINUTES * 60_000)
    const tablet = await tx.quickLoginTablet.create({
      data: { name: clean, pairingCodeDigest: quickLoginDigest(code), pairingExpiresAt: expiresAt, createdById: actorId },
    })
    await logAuditInTransaction(tx, actorId, "QUICK_LOGIN_TABLET_ADD", tablet.id, { tablet: clean })
    return { id: tablet.id, name: clean, pairingCode: code, pairingExpiresAt: expiresAt }
  })
}

/** A new pairing code for a tablet (a new tablet in the same place, or the old one was reset). Unpairs the old one. */
export async function renewQuickLoginTabletCode(id: string, actorId: string, now: Date = new Date()) {
  return prisma.$transaction(async tx => {
    const code = newPairingCode()
    const expiresAt = new Date(now.getTime() + QUICK_LOGIN_PAIRING_TTL_MINUTES * 60_000)
    const tablet = await tx.quickLoginTablet.update({
      where: { id, revokedAt: null },
      data: { pairingCodeDigest: quickLoginDigest(code), pairingExpiresAt: expiresAt, secretDigest: null, pairedAt: null },
    })
    await endTabletSessions(tx, id, now, "QUICK_LOGIN_TABLET_REPAIRED")
    await logAuditInTransaction(tx, actorId, "QUICK_LOGIN_TABLET_ADD", id, { tablet: tablet.name, newCode: true })
    return { id, name: tablet.name, pairingCode: code, pairingExpiresAt: expiresAt }
  })
}

export async function renameQuickLoginTablet(id: string, name: string, actorId: string) {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 60)
  if (!clean) throw new Error("A tablet needs a name")
  return prisma.$transaction(async tx => {
    await tx.quickLoginTablet.update({ where: { id, revokedAt: null }, data: { name: clean } })
    await logAuditInTransaction(tx, actorId, "QUICK_LOGIN_TABLET_RENAME", id, { tablet: clean })
  })
}

/** Remove a tablet: its secret stops working and anyone signed in on it is signed out at once. */
export async function removeQuickLoginTablet(id: string, actorId: string, now: Date = new Date()) {
  return prisma.$transaction(async tx => {
    const tablet = await tx.quickLoginTablet.update({
      where: { id, revokedAt: null },
      data: { revokedAt: now, secretDigest: null, pairingCodeDigest: null, pairingExpiresAt: null },
    })
    const ended = await endTabletSessions(tx, id, now, "QUICK_LOGIN_TABLET_REMOVED")
    await tx.quickLoginTabletUser.deleteMany({ where: { tabletId: id } })
    await logAuditInTransaction(tx, actorId, "QUICK_LOGIN_TABLET_REMOVE", id, { tablet: tablet.name, sessionsEnded: ended })
  })
}

export async function listQuickLoginTablets(now: Date = new Date()) {
  const tablets = await prisma.quickLoginTablet.findMany({
    where: { revokedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, pairedAt: true, pairingExpiresAt: true, lastUsedAt: true, createdAt: true, _count: { select: { users: true } } },
  })
  return tablets.map(tablet => ({
    id: tablet.id,
    name: tablet.name,
    state: tablet.pairedAt ? "PAIRED" as const : tablet.pairingExpiresAt && tablet.pairingExpiresAt > now ? "WAITING" as const : "CODE_EXPIRED" as const,
    pairedAt: tablet.pairedAt?.toISOString() ?? null,
    pairingExpiresAt: tablet.pairingExpiresAt?.toISOString() ?? null,
    lastUsedAt: tablet.lastUsedAt?.toISOString() ?? null,
    people: tablet._count.users,
  }))
}

/**
 * A tablet redeems its one-time code: it gets a long random secret, kept only on the tablet; the code stops working.
 * The pairing is recorded against whoever registered the tablet in Status.
 */
export async function pairQuickLoginTablet(input: { code: string; now?: Date }): Promise<{ secret: string; tabletName: string } | null> {
  const now = input.now ?? new Date()
  const code = normalizeQuickLoginPairingCode(input.code)
  if (!code) return null
  const policy = await readQuickLoginPolicy()
  if (!policy.enabled) return null
  const secret = randomBytes(48).toString("base64url")
  return prisma.$transaction(async tx => {
    const claimed = await tx.quickLoginTablet.updateMany({
      where: { pairingCodeDigest: quickLoginDigest(code), pairingExpiresAt: { gt: now }, revokedAt: null },
      data: { secretDigest: quickLoginDigest(secret), pairedAt: now, pairingCodeDigest: null, pairingExpiresAt: null },
    })
    if (claimed.count !== 1) return null
    const tablet = await tx.quickLoginTablet.findUniqueOrThrow({ where: { secretDigest: quickLoginDigest(secret) } })
    if (tablet.createdById) await logAuditInTransaction(tx, tablet.createdById, "QUICK_LOGIN_TABLET_PAIR", tablet.id, { tablet: tablet.name })
    return { secret, tabletName: tablet.name }
  })
}

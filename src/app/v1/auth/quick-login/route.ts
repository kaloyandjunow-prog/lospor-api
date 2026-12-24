import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { QUICK_LOGIN_FAILURE_TEXT } from "@lospor/core/quick-login"
import { preferredLocaleFromPreferences } from "@lospor/core/account"
import { AUTH_COOKIE_NAME, AUTH_TOKEN_TTL_SECONDS, signMobileToken } from "@/lib/mobile-auth"
import { createAuthSessionInTransaction, normalizeDeviceLabel, type AuthSessionClient } from "@/lib/auth-sessions"
import { mapLegalAcceptance } from "@/lib/legal-documents"
import { prisma } from "@/lib/prisma"
import { rateLimit } from "@/lib/rate-limit"
import {
  attemptQuickLogin,
  findQuickLoginTablet,
  quickLoginClientAddress,
  quickLoginPersonListed,
  quickLoginTabletSecret,
  quickLoginTabletView,
  recordQuickLogin,
} from "@/lib/quick-login"

/**
 * Quick login on a registered tablet (2026-12-11).
 *   GET  — whether it works on this tablet, and the names to offer.
 *   POST — { userId, pin }: opens a session tied to the tablet; the person signed in there before is signed out.
 * The tablet proves itself with its secret in the x-lospor-tablet header.
 */
export async function GET(req: NextRequest) {
  const view = await quickLoginTabletView(quickLoginTabletSecret(req.headers))
  return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } })
}

const schema = z.object({ userId: z.string().min(1).max(64), pin: z.string().min(1).max(12) }).strict()

function clientType(req: NextRequest): AuthSessionClient {
  const client = req.headers.get("x-lospor-client")?.trim().toLowerCase()
  return client === "native" ? "NATIVE" : client === "pwa" ? "PWA" : "WEB"
}

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  const secret = quickLoginTabletSecret(req.headers)
  const ip = quickLoginClientAddress(req.headers)
  // Its own, larger bucket per address: a ward's tablets share one, and shift change must not use up password sign-in's.
  const byIp = await rateLimit(`quick-login-ip:${ip}`, 300, 15 * 60 * 1000)
  if (!byIp.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  // Attempts are counted against a person only on a tablet that is really registered: anyone who merely knows a
  // user id cannot use up that person's tries and block their quick login.
  const tablet = await findQuickLoginTablet(secret)
  if (!tablet) {
    return NextResponse.json({ error: QUICK_LOGIN_FAILURE_TEXT.UNAVAILABLE.en, code: "UNAVAILABLE" }, { status: 403 })
  }
  const byTablet = await rateLimit(`quick-login-tablet:${tablet.id}`, 60, 15 * 60 * 1000)
  if (!byTablet.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  // A person is limited only on a tablet that lists them, and per tablet: naming someone who is not there, or holding
  // another tablet, can never use up a colleague's quick login. (The PIN's own try count is the guess limit.)
  if (await quickLoginPersonListed(tablet.id, parsed.data.userId)) {
    const byPerson = await rateLimit(`quick-login-user:${tablet.id}:${parsed.data.userId}`, 15, 15 * 60 * 1000)
    if (!byPerson.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  }

  const attempt = await attemptQuickLogin({ tabletSecret: secret, userId: parsed.data.userId, pin: parsed.data.pin })
  if (!attempt.ok) {
    return NextResponse.json({
      error: QUICK_LOGIN_FAILURE_TEXT[attempt.failure].en,
      code: attempt.failure,
      ...(attempt.attemptsLeft !== undefined ? { attemptsLeft: attempt.attemptsLeft } : {}),
    }, { status: attempt.failure === "UNAVAILABLE" ? 403 : 401 })
  }

  const { user, tabletId } = attempt
  const client = clientType(req)
  const loginAt = new Date()
  const jti = crypto.randomUUID()
  const expiresAt = new Date(loginAt.getTime() + AUTH_TOKEN_TTL_SECONDS * 1000)
  const preferredLocale = preferredLocaleFromPreferences(user.preferences)
  const token = await signMobileToken({
    id: user.id,
    jti,
    role: user.role,
    accountKind: user.accountKind,
    preferredLocale,
    institutionId: user.institutionId,
    institutionName: user.institution?.name ?? null,
    firstName: user.firstName,
    lastName: user.lastName,
    title: user.title,
    lastLoginAt: loginAt.toISOString(),
    clientType: client,
  })
  await prisma.$transaction(async tx => {
    await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: loginAt } })
    await recordQuickLogin(tx, { userId: user.id, tabletId, jti, now: loginAt })
    await createAuthSessionInTransaction(tx, {
      jti,
      userId: user.id,
      clientType: client,
      deviceLabel: normalizeDeviceLabel(req.headers.get("user-agent"), "Tablet"),
      issuedAt: loginAt,
      expiresAt,
      quickLoginTabletId: tabletId,
    })
  })

  if (client === "NATIVE") {
    return NextResponse.json({ access_token: token, token_type: "Bearer", expires_in: AUTH_TOKEN_TTL_SECONDS, preferredLocale })
  }
  const response = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      firstName: user.firstName,
      lastName: user.lastName,
      title: user.title,
      role: user.role,
      accountKind: user.accountKind,
      preferredLocale,
      institutionId: user.institutionId,
      institutionName: user.institution?.name ?? null,
      acceptedTermsAt: user.acceptedTermsAt?.toISOString() ?? null,
      legalAcceptances: user.legalAcceptances.map(mapLegalAcceptance),
      lastLoginAt: loginAt.toISOString(),
    },
  })
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_TOKEN_TTL_SECONDS,
  })
  return response
}

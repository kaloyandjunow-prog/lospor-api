import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getAuthUser } from "@/lib/mobile-auth"
import { verifyCurrentPassword } from "@/lib/credentials"
import { rateLimit } from "@/lib/rate-limit"
import { QuickLoginPinError, quickLoginPinState, removeQuickLoginPin, setQuickLoginPin } from "@/lib/quick-login"

/** A person's own quick-login PIN (2026-12-11): its state, set or change it (with the password), remove it. */
export async function GET(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  return NextResponse.json(await quickLoginPinState(user.id, user.role), { headers: { "Cache-Control": "no-store" } })
}

const putSchema = z.object({ pin: z.string().min(1).max(12), currentPassword: z.string().min(1).max(512) }).strict()

export async function PUT(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const limit = await rateLimit(`quick-login-pin-set:${user.id}`, 10, 15 * 60 * 1000)
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  const parsed = putSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  if (!await verifyCurrentPassword(user.id, parsed.data.currentPassword)) {
    return NextResponse.json({ error: "Current password is incorrect", code: "PASSWORD_INCORRECT" }, { status: 400 })
  }
  try {
    await setQuickLoginPin({ userId: user.id, role: user.role, pin: parsed.data.pin })
  } catch (error) {
    if (error instanceof QuickLoginPinError) {
      return NextResponse.json({ error: "PIN refused", code: error.code }, { status: error.code === "UNAVAILABLE" || error.code === "NOT_ALLOWED" ? 403 : 400 })
    }
    throw error
  }
  return NextResponse.json(await quickLoginPinState(user.id, user.role))
}

export async function DELETE(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  await removeQuickLoginPin(user.id)
  return NextResponse.json(await quickLoginPinState(user.id, user.role))
}

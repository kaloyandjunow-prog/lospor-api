import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { rateLimit } from "@/lib/rate-limit"
import { pairQuickLoginTablet, quickLoginClientAddress } from "@/lib/quick-login"

const schema = z.object({ code: z.string().min(1).max(20) }).strict()

/**
 * A tablet redeems the one-time code shown in Status (quick login, 2026-12-11) and receives its own secret, which
 * only the tablet keeps. A wrong, used or expired code, or quick login switched off, all answer the same.
 */
export async function POST(req: NextRequest) {
  const ip = quickLoginClientAddress(req.headers)
  // Behind the appliance proxy every request from outside the LAN can share one address, so a ward registering its
  // tablets must not meet a tiny per-address limit: a generous one, and a cap on the whole hospital as well.
  const [limit, overall] = await Promise.all([
    rateLimit(`quick-login-pair:${ip}`, 30, 15 * 60 * 1000),
    rateLimit("quick-login-pair:all", 120, 15 * 60 * 1000),
  ])
  if (!limit.allowed || !overall.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  const paired = await pairQuickLoginTablet({ code: parsed.data.code })
  if (!paired) return NextResponse.json({ error: "Invalid or expired code", code: "PAIRING_CODE_INVALID" }, { status: 400 })
  return NextResponse.json({ tabletSecret: paired.secret, tabletName: paired.tabletName }, { headers: { "Cache-Control": "no-store" } })
}

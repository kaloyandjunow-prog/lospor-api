import { NextRequest, NextResponse } from "next/server"
import { caseWriteWhereForUser } from "@/lib/access-control"
import { readCaseActivity } from "@/lib/case-activity"
import { corsHeaders } from "@/lib/cors"
import { getAuthUser } from "@/lib/mobile-auth"
import { prisma } from "@/lib/prisma"

/**
 * Who is editing what (10.15.0): who entered and last changed each intraoperative entry and each
 * preop/postop section. Answered only to people who may change the case, and only while the hospital has
 * editing cues on in Status; otherwise `{ enabled: false }`. `?rev=` with the previous answer's `revision`
 * (or, for older clients, `?since=` with its `latestAt`) answers `unchanged` when nothing differs, so an open case can ask every few seconds.
 */
export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getAuthUser(req)
  if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const found = await prisma.case.findFirst({ where: caseWriteWhereForUser(user, id), select: { id: true } })
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const since = req.nextUrl.searchParams.get("since")
  const validSince = since && !Number.isNaN(Date.parse(since)) ? since : null
  const rev = req.nextUrl.searchParams.get("rev")
  const validRev = rev && rev.length <= 80 ? rev : null
  return NextResponse.json(await readCaseActivity(id, user.id, validSince, undefined, validRev), { headers: { "Cache-Control": "no-store" } })
}

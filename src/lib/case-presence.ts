import { CASE_PRESENCE_TTL_MS, type CasePresence, type CasePresencePerson } from "@lospor/core/case-presence"
import { normalizeCaseActivitySection, type CaseActivitySection } from "@lospor/core/case-activity"
import { prisma } from "@/lib/prisma"
import { CASE_ACTIVITY_USER_SELECT, caseActivityName, readCaseActivityPolicy } from "@/lib/case-activity"

/**
 * One screen reports it has the case open (10.8.0), and gets back who else does. Rows older than the
 * presence window are dropped on the way, so the table stays as small as the people actually in cases.
 *
 * While the hospital has editing cues on (10.15.0) the screen also says where in the case it is, and the
 * answer says who each person is and where; otherwise neither is kept nor told.
 */
export async function touchCasePresence(
  input: { caseId: string; userId: string; deviceId: string; section?: string | null },
  now = new Date(),
): Promise<CasePresence> {
  const since = new Date(now.getTime() - CASE_PRESENCE_TTL_MS)
  const activity = (await readCaseActivityPolicy()).enabled
  const section: CaseActivitySection | null = activity ? normalizeCaseActivitySection(input.section) : null
  const key = { caseId: input.caseId, userId: input.userId, deviceId: input.deviceId }
  // This case's old rows go on every heartbeat (the (caseId, seenAt) index serves it); the whole table is swept now and
  // then, so rows of cases nobody opens again do not stay.
  await prisma.casePresence.deleteMany({ where: { caseId: input.caseId, seenAt: { lt: since } } })
  if (Math.random() < 0.02) await prisma.casePresence.deleteMany({ where: { seenAt: { lt: since } } })
  const report = () => prisma.casePresence.upsert({
    where: { caseId_userId_deviceId: key },
    create: { ...key, seenAt: now, section },
    update: { seenAt: now, section },
  })
  try { await report() } catch (error) {
    // Two heartbeats of one screen can both find no row and both create one: the second is simply an update.
    if ((error as { code?: string }).code !== "P2002") throw error
    await report()
  }
  return readCasePresence(input.caseId, input.userId, now, activity)
}

export async function readCasePresence(caseId: string, readerId: string, now = new Date(), activity?: boolean): Promise<CasePresence> {
  const since = new Date(now.getTime() - CASE_PRESENCE_TTL_MS)
  const cues = activity ?? (await readCaseActivityPolicy()).enabled
  const rows = await prisma.casePresence.findMany({
    where: { caseId, seenAt: { gte: since } },
    select: { userId: true, section: true, user: { select: { ...CASE_ACTIVITY_USER_SELECT, email: true } } },
    orderBy: { seenAt: "asc" },
  })
  const people = new Map<string, CasePresencePerson>()
  for (const row of rows) {
    if (!cues) {
      if (people.has(row.userId)) continue
      people.set(row.userId, { name: row.user.name || row.user.username || row.user.email || "?", you: row.userId === readerId })
      continue
    }
    // Rows come oldest first: a person's most recently reporting screen says where they are.
    const known = people.get(row.userId)
    people.set(row.userId, {
      name: caseActivityName(row.user),
      you: row.userId === readerId,
      userId: row.userId,
      section: normalizeCaseActivitySection(row.section) ?? known?.section ?? null,
    })
  }
  return { people: [...people.values()], screens: rows.length, ...(cues ? { activity: true } : {}) }
}

export async function leaveCasePresence(input: { caseId: string; userId: string; deviceId: string }): Promise<void> {
  await prisma.casePresence.deleteMany({ where: input })
}

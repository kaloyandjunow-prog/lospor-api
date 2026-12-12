import "server-only"
import {
  caseActivityFieldKey,
  caseActivitySections,
  normalizeCaseActivityPolicy,
  type CaseActivity,
  type CaseActivityAnswer,
  type CaseActivityEntryAuthor,
  type CaseActivityPolicy,
} from "@lospor/core/case-activity"
import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { logAuditInTransaction } from "@/lib/audit"
import { buildDisplayName } from "@/lib/account-profile"

/**
 * Who is editing what (10.15.0). Off unless the hospital switches it on in Status; the cloud version has no
 * Status and no policy row, so it never answers with more than "off".
 */

type Db = PrismaClient | Prisma.TransactionClient
const POLICY_ID = "local"

export async function readCaseActivityPolicy(db: Db = prisma): Promise<CaseActivityPolicy> {
  const row = await db.caseActivityPolicy.findUnique({ where: { id: POLICY_ID }, select: { enabled: true } })
  return normalizeCaseActivityPolicy(row)
}

/** Status switches it on or off. */
export async function writeCaseActivityPolicy(input: unknown, actorId: string): Promise<CaseActivityPolicy> {
  const policy = normalizeCaseActivityPolicy(input)
  return prisma.$transaction(async tx => {
    await tx.caseActivityPolicy.upsert({ where: { id: POLICY_ID }, create: { id: POLICY_ID, ...policy }, update: policy })
    if (!policy.enabled) await tx.casePresence.updateMany({ where: { section: { not: null } }, data: { section: null } })
    await logAuditInTransaction(tx, actorId, "CASE_ACTIVITY_POLICY_UPDATE", POLICY_ID, policy)
    return policy
  })
}

type NamedUser = { id: string; name: string | null; username: string | null; title: string | null; firstName: string | null; lastName: string | null }

/** The name colleagues see: the profile's title and names, else the account's own name or username. */
export function caseActivityName(user: Omit<NamedUser, "id">): string {
  const built = buildDisplayName({ title: user.title ?? "", firstName: user.firstName ?? "", lastName: user.lastName ?? "" })
  return built || user.name || user.username || "?"
}

export const CASE_ACTIVITY_USER_SELECT = { id: true, name: true, username: true, title: true, firstName: true, lastName: true } as const

const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null)

/** The newest intraoperative or preop/postop change in the case. */
async function latestChange(db: Db, caseId: string): Promise<Date | null> {
  const [event, field] = await Promise.all([
    db.caseEvent.aggregate({ where: { caseId }, _max: { createdAt: true } }),
    db.caseFieldChange.aggregate({ where: { caseId }, _max: { at: true } }),
  ])
  const times = [event._max.createdAt, field._max.at].filter((value): value is Date => !!value)
  return times.length ? new Date(Math.max(...times.map(time => time.getTime()))) : null
}

/**
 * Who entered and last changed each entry, and who last changed each preop/postop section. With `since` (the
 * `latestAt` of the previous answer) and nothing newer, answers "unchanged" without reading the rows.
 */
export async function readCaseActivity(caseId: string, readerId: string, since?: string | null, db: Db = prisma): Promise<CaseActivityAnswer> {
  const policy = await readCaseActivityPolicy(db)
  if (!policy.enabled) return { enabled: false }

  const latest = await latestChange(db, caseId)
  const latestAt = iso(latest)
  if (since && latestAt && Date.parse(since) >= Date.parse(latestAt)) return { enabled: true, unchanged: true, latestAt }
  if (since && !latestAt) return { enabled: true, unchanged: true, latestAt: null }

  const [versions, changes] = await Promise.all([
    db.caseEvent.findMany({
      where: { caseId },
      select: { logicalId: true, version: true, userId: true, createdAt: true },
      orderBy: [{ logicalId: "asc" }, { version: "asc" }],
    }),
    db.caseFieldChange.findMany({
      where: { caseId, section: { in: ["preop", "postop"] } },
      select: { section: true, field: true, userId: true, at: true },
      orderBy: { at: "asc" },
    }),
  ])

  const entries: Record<string, CaseActivityEntryAuthor> = {}
  const userIds = new Set<string>()
  for (const row of versions) {
    if (!row.logicalId) continue
    // When the server received it: an entry queued offline still counts as news when it arrives.
    const at = row.createdAt.toISOString()
    const known = entries[row.logicalId]
    if (!known) {
      entries[row.logicalId] = { addedBy: row.userId, addedAt: at, changedBy: null, changedAt: null }
    } else if (row.version > 1) {
      known.changedBy = row.userId
      known.changedAt = at
    }
    if (row.userId) userIds.add(row.userId)
  }
  // A later version by the person who entered it, straight after, is still their entry: no "changed by" line.
  for (const entry of Object.values(entries)) {
    if (entry.changedBy && entry.changedBy === entry.addedBy && entry.changedAt && Date.parse(entry.changedAt) - Date.parse(entry.addedAt) < 60_000) {
      entry.changedBy = null
      entry.changedAt = null
    }
  }

  const fields: Record<string, { by: string; at: string }> = {}
  for (const change of changes) {
    fields[caseActivityFieldKey(change.section as "preop" | "postop", change.field)] = { by: change.userId, at: change.at.toISOString() }
    userIds.add(change.userId)
  }

  const users = userIds.size
    ? await db.user.findMany({ where: { id: { in: [...userIds] } }, select: CASE_ACTIVITY_USER_SELECT })
    : []
  const names: Record<string, string> = {}
  for (const user of users) names[user.id] = caseActivityName(user)

  const answer: CaseActivity = {
    enabled: true,
    you: readerId,
    names,
    entries,
    sections: caseActivitySections(fields),
    fields,
    latestAt,
  }
  return answer
}

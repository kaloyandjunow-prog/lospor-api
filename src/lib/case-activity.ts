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
async function latestChange(db: Db, caseId: string): Promise<{ at: Date | null; revision: string; endedAt: string | null }> {
  const [event, field, intraop] = await Promise.all([
    db.caseEvent.aggregate({ where: { caseId }, _max: { createdAt: true }, _count: { _all: true } }),
    db.caseFieldChange.aggregate({ where: { caseId, section: { in: ["preop", "postop"] } }, _max: { at: true }, _count: { _all: true } }),
    // Ending and Resume may leave no entry on the chart (10.18.0).
    db.intraoperativeRecord.findUnique({ where: { caseId }, select: { endedAt: true } }),
  ])
  const times = [event._max.createdAt, field._max.at].filter((value): value is Date => !!value)
  const at = times.length ? new Date(Math.max(...times.map(time => time.getTime()))) : null
  // The rows are only ever added, so their number changes whenever anything does -- also for a row stamped earlier
  // than the newest one that became visible later (a long transaction, an entry queued offline).
  const endedAt = iso(intraop?.endedAt)
  return { at, endedAt, revision: `${at ? at.toISOString() : ""}|${event._count._all}|${field._count._all}|${endedAt ?? ""}` }
}

/**
 * Who entered and last changed each entry, and who last changed each preop/postop section. With `since` (the
 * `latestAt` of the previous answer) and nothing newer, answers "unchanged" without reading the rows.
 */
export async function readCaseActivity(caseId: string, readerId: string, since?: string | null, db: Db = prisma, revision?: string | null): Promise<CaseActivityAnswer> {
  const policy = await readCaseActivityPolicy(db)
  if (!policy.enabled) return { enabled: false }

  const latest = await latestChange(db, caseId)
  const latestAt = iso(latest.at)
  // A client that sends the revision is answered "unchanged" only when it is equal; the time alone is for older clients.
  if (revision) {
    if (revision === latest.revision) return { enabled: true, unchanged: true, latestAt, revision: latest.revision }
  } else {
    if (since && latestAt && Date.parse(since) >= Date.parse(latestAt)) return { enabled: true, unchanged: true, latestAt }
    if (since && !latestAt) return { enabled: true, unchanged: true, latestAt: null }
  }

  // Only what the answer needs, aggregated in the database: the first version of each entry (who entered it), the
  // newest later version (who changed it), and the newest change of each field. A long case has thousands of rows and
  // every open screen asks every few seconds, so the history itself is never read.
  const [firsts, lasts, others, latestFields] = await Promise.all([
    db.$queryRaw<{ logicalId: string; userId: string | null; createdAt: Date }[]>`
      SELECT DISTINCT ON ("logicalId") "logicalId", "userId", "createdAt"
      FROM "CaseEvent" WHERE "caseId" = ${caseId} AND "logicalId" <> ''
      ORDER BY "logicalId", "version" ASC`,
    db.$queryRaw<{ logicalId: string; userId: string | null; createdAt: Date }[]>`
      SELECT DISTINCT ON ("logicalId") "logicalId", "userId", "createdAt"
      FROM "CaseEvent" WHERE "caseId" = ${caseId} AND "logicalId" <> '' AND "version" > 1
      ORDER BY "logicalId", "version" DESC`,
    // The newest version by someone other than the person who entered the entry: their change is the news, even if
    // the creator touched the entry again afterwards.
    db.$queryRaw<{ logicalId: string; userId: string | null; createdAt: Date }[]>`
      SELECT DISTINCT ON (e."logicalId") e."logicalId", e."userId", e."createdAt"
      FROM "CaseEvent" e
      JOIN (
        SELECT DISTINCT ON ("logicalId") "logicalId", "userId" FROM "CaseEvent"
        WHERE "caseId" = ${caseId} AND "logicalId" <> '' ORDER BY "logicalId", "version" ASC
      ) f ON f."logicalId" = e."logicalId"
      WHERE e."caseId" = ${caseId} AND e."version" > 1 AND e."userId" IS DISTINCT FROM f."userId"
      ORDER BY e."logicalId", e."version" DESC`,
    db.$queryRaw<{ section: string; field: string; userId: string; at: Date }[]>`
      SELECT DISTINCT ON ("section", "field") "section", "field", "userId", "at"
      FROM "CaseFieldChange" WHERE "caseId" = ${caseId} AND "section" IN ('preop', 'postop')
      ORDER BY "section", "field", "at" DESC`,
  ])

  const entries: Record<string, CaseActivityEntryAuthor> = {}
  const userIds = new Set<string>()
  for (const row of firsts) {
    // When the server received it: an entry queued offline still counts as news when it arrives.
    entries[row.logicalId] = { addedBy: row.userId, addedAt: row.createdAt.toISOString(), changedBy: null, changedAt: null }
    if (row.userId) userIds.add(row.userId)
  }
  const byOthers = new Map(others.map(row => [row.logicalId, row]))
  for (const row of lasts) {
    const known = entries[row.logicalId]
    if (!known) continue
    const shown = byOthers.get(row.logicalId) ?? row
    known.changedBy = shown.userId
    known.changedAt = shown.createdAt.toISOString()
    if (shown.userId) userIds.add(shown.userId)
  }
  // A later version by the person who entered it, straight after, is still their entry: no "changed by" line.
  // When it changed stays, so the other screens still fetch the correction.
  for (const entry of Object.values(entries)) {
    if (entry.changedBy && entry.changedBy === entry.addedBy && entry.changedAt && Date.parse(entry.changedAt) - Date.parse(entry.addedAt) < 60_000) {
      entry.changedBy = null
    }
  }

  const fields: Record<string, { by: string; at: string }> = {}
  for (const change of latestFields) {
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
    revision: latest.revision,
    endedAt: latest.endedAt,
  }
  return answer
}

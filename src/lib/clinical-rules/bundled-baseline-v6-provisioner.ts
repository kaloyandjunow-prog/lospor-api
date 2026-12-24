import type { Prisma } from "@/generated/prisma/client"
import type { AuditActionCode } from "@/lib/audit-actions"
import {
  canonicalBundledBaselineJson,
  exactStoredRule,
} from "./bundled-baseline-contract"
import { LOSPOR_BUNDLED_BASELINE_V5_RELEASE } from "./bundled-baseline-v5"
import {
  assertBundledBaselineV6AuditDetail,
  bundledBaselineV6AuditDetail,
  LOSPOR_BUNDLED_BASELINE_V6_RELEASE,
  type BundledBaselineV6Artifact,
} from "./bundled-baseline-v6"

const AUDIT_ACTION = "CLINICAL_BUNDLED_BASELINE_PROVISION" satisfies AuditActionCode
const PUBLICATION_REASON = "Exact immutable canonical v6 baseline bundled with LOSPOR 10.18.0, superseding v5"

/** Raised as the 1.2.0 provisioner raises its own, with the same codes. */
export class BundledBaselineV6ProvisionError extends Error {
  constructor(
    readonly code: "BUNDLED_BASELINE_COLLISION" | "BUNDLED_BASELINE_PARTIAL_STATE" | "BUNDLED_BASELINE_VERIFICATION_FAILED",
    message: string,
  ) {
    super(message)
  }
}

export type BundledBaselineV6ProvisionResult = {
  outcome: "installed" | "verified"
  releaseVersion: "10.18.0"
  technicalPrincipalId: "lospor-release:10.18.0"
  baselines: Array<{
    clinicalMode: "PEDIATRIC"
    presetId: string
    presetVersion: 6
    ruleCount: number
    contentSha256: string
    /** Whether this release moved the platform selection from v5 to v6. */
    selected: boolean
  }>
}

function publicationEvidenceId(artifact: BundledBaselineV6Artifact): string {
  return `${LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal.id}:${artifact.identity.clinicalMode.toLowerCase()}:publication`
}

function auditEvidenceId(artifact: BundledBaselineV6Artifact): string {
  return `${LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal.id}:${artifact.identity.clinicalMode.toLowerCase()}:audit`
}

function sameInstant(left: Date | null, right: Date | null): boolean {
  return left instanceof Date && right instanceof Date && left.getTime() === right.getTime()
}

/**
 * A platform selection this release made: v6, by the 10.18.0 principal. The
 * 1.2.0 verification accepts its own selection having been moved on to one.
 */
export function isBundledV6Selection(selection: {
  presetId: string
  selectedByTechnicalPrincipalId: string | null
}, artifacts: readonly BundledBaselineV6Artifact[]): boolean {
  return selection.selectedByTechnicalPrincipalId === LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal.id
    && artifacts.some(artifact => artifact.identity.presetId === selection.presetId)
}

async function inspectV6State(tx: Prisma.TransactionClient, artifacts: readonly BundledBaselineV6Artifact[]) {
  const principal = LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal
  const presetIds = artifacts.map(artifact => artifact.identity.presetId)
  // One query at a time: a transaction holds one connection, and pg is dropping support for overlapping queries on it (pg 9).
  const principals = await tx.technicalPrincipal.findMany({
      where: { OR: [{ id: principal.id }, { kind: principal.kind, releaseVersion: LOSPOR_BUNDLED_BASELINE_V6_RELEASE.releaseVersion }] },
      orderBy: { id: "asc" },
    })
  const accountCount = await tx.user.count({ where: { id: principal.id } })
  const sessionCount = await tx.authSession.count({ where: { userId: principal.id } })
  const presets = await tx.clinicalPreset.findMany({
      where: {
        OR: [
          ...artifacts.flatMap(artifact => [
            { id: artifact.identity.presetId },
            {
              key: artifact.identity.presetKey,
              clinicalMode: artifact.identity.clinicalMode,
              scope: "PLATFORM" as const,
              version: artifact.identity.presetVersion,
            },
          ]),
          { publicationEvidence: { is: { id: { in: artifacts.map(publicationEvidenceId) } } } },
        ],
      },
      include: { rules: { orderBy: { ruleKey: "asc" } }, publicationEvidence: true },
      orderBy: { id: "asc" },
    })
  const selections = await tx.platformClinicalPresetSelection.findMany({
      where: { clinicalMode: { in: artifacts.map(artifact => artifact.identity.clinicalMode) } },
      orderBy: { clinicalMode: "asc" },
    })
  const audits = await tx.auditLog.findMany({
      where: {
        OR: [
          { id: { in: artifacts.map(auditEvidenceId) } },
          { action: AUDIT_ACTION, entityId: { in: presetIds } },
          { userId: principal.id },
        ],
      },
      orderBy: { createdAt: "asc" },
    })
  return { principals, accountCount, sessionCount, presets, selections, audits }
}

type V6Inspection = Awaited<ReturnType<typeof inspectV6State>>

function isV6Pristine(inspection: V6Inspection): boolean {
  return inspection.principals.length === 0
    && inspection.accountCount === 0
    && inspection.sessionCount === 0
    && inspection.presets.length === 0
    && inspection.audits.length === 0
}

async function installV6(
  tx: Prisma.TransactionClient,
  artifacts: readonly BundledBaselineV6Artifact[],
  selections: V6Inspection["selections"],
  installedAt: Date,
): Promise<boolean[]> {
  const principal = LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal
  await tx.technicalPrincipal.create({
    data: {
      id: principal.id,
      kind: principal.kind,
      displayName: principal.displayName,
      releaseVersion: LOSPOR_BUNDLED_BASELINE_V6_RELEASE.releaseVersion,
      createdAt: installedAt,
    },
  })
  const selected: boolean[] = []
  for (const artifact of artifacts) {
    await tx.clinicalPreset.create({
      data: {
        id: artifact.identity.presetId,
        key: artifact.identity.presetKey,
        name: artifact.name,
        description: artifact.description,
        clinicalMode: artifact.identity.clinicalMode,
        scope: "PLATFORM",
        version: artifact.identity.presetVersion,
        status: "DRAFT",
        createdByTechnicalPrincipalId: principal.id,
        createdAt: installedAt,
        rules: {
          create: artifact.rules.map(rule => ({
            ruleKey: rule.ruleKey,
            ruleVersion: rule.ruleVersion,
            payload: rule.payload as Prisma.InputJsonValue,
            sourceRefs: rule.sourceRefs as Prisma.InputJsonValue,
          })),
        },
      },
    })
    await tx.clinicalRulesetPublicationEvidence.create({
      data: {
        id: publicationEvidenceId(artifact),
        presetId: artifact.identity.presetId,
        baselinePresetId: artifact.identity.previousPresetId,
        baselinePresetVersion: 5,
        reason: PUBLICATION_REASON,
        contentSha256: artifact.contentSha256,
        diffSha256: artifact.diffSha256,
        exactDiff: artifact.exactDiff as unknown as Prisma.InputJsonValue,
        confirmedByTechnicalPrincipalId: principal.id,
        confirmedAt: installedAt,
      },
    })
    await tx.clinicalPreset.update({
      where: { id: artifact.identity.presetId },
      data: {
        status: "PUBLISHED",
        publishedByTechnicalPrincipalId: principal.id,
        publishedAt: installedAt,
        updatedAt: installedAt,
      },
    })
    // The platform follows the bundled baseline only where the bundled 10.7.0
    // release chose it (v5); a selection a person made is never overwritten.
    // This is what makes v6 active by itself after an update.
    const current = selections.find(selection => selection.clinicalMode === artifact.identity.clinicalMode)
    const move = current?.presetId === artifact.identity.previousPresetId
      && current.selectedByTechnicalPrincipalId === LOSPOR_BUNDLED_BASELINE_V5_RELEASE.technicalPrincipal.id
    if (move) {
      await tx.platformClinicalPresetSelection.update({
        where: { clinicalMode: artifact.identity.clinicalMode },
        data: {
          presetId: artifact.identity.presetId,
          selectedById: null,
          selectedByTechnicalPrincipalId: principal.id,
          selectedAt: installedAt,
          updatedAt: installedAt,
        },
      })
    }
    selected.push(move)
    await tx.auditLog.create({
      data: {
        id: auditEvidenceId(artifact),
        userId: principal.id,
        action: AUDIT_ACTION,
        entityId: artifact.identity.presetId,
        detail: bundledBaselineV6AuditDetail(artifact, move) as unknown as Prisma.InputJsonValue,
        createdAt: installedAt,
      },
    })
  }
  return selected
}

function verifyV6(inspection: V6Inspection, artifacts: readonly BundledBaselineV6Artifact[]): boolean[] {
  const principal = LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal
  const fail = (message: string): never => {
    throw new BundledBaselineV6ProvisionError("BUNDLED_BASELINE_VERIFICATION_FAILED", message)
  }
  if (inspection.accountCount !== 0 || inspection.sessionCount !== 0) {
    throw new BundledBaselineV6ProvisionError("BUNDLED_BASELINE_COLLISION", "The LOSPOR 10.18.0 release principal collides with a login-capable account or session")
  }
  if (inspection.principals.length !== 1
    || inspection.presets.length !== artifacts.length
    || inspection.audits.length !== artifacts.length) {
    throw new BundledBaselineV6ProvisionError("BUNDLED_BASELINE_PARTIAL_STATE", "Bundled v6 baseline state is partial or collides with another platform v6; no rows were repaired or overwritten")
  }
  const stored = inspection.principals[0]
  if (stored?.id !== principal.id
    || stored.kind !== principal.kind
    || stored.displayName !== principal.displayName
    || stored.releaseVersion !== LOSPOR_BUNDLED_BASELINE_V6_RELEASE.releaseVersion
    || !(stored.createdAt instanceof Date)) {
    throw new BundledBaselineV6ProvisionError("BUNDLED_BASELINE_COLLISION", "LOSPOR 10.18.0 technical principal identity collision")
  }
  return artifacts.map(artifact => {
    const preset = inspection.presets.find(item => item.id === artifact.identity.presetId)
    if (!preset) {
      throw new BundledBaselineV6ProvisionError("BUNDLED_BASELINE_COLLISION", `Bundled ${artifact.identity.clinicalMode} v6 identity collision`)
    }
    if (preset.key !== artifact.identity.presetKey
      || preset.name !== artifact.name
      || preset.description !== artifact.description
      || preset.clinicalMode !== artifact.identity.clinicalMode
      || preset.scope !== "PLATFORM"
      || preset.ownerInstitutionId !== null
      || preset.ownerUserId !== null
      || preset.version !== artifact.identity.presetVersion
      || preset.status !== "PUBLISHED"
      || preset.createdById !== null
      || preset.publishedById !== null
      || preset.createdByTechnicalPrincipalId !== principal.id
      || preset.publishedByTechnicalPrincipalId !== principal.id
      || !sameInstant(preset.createdAt, stored.createdAt)
      || !sameInstant(preset.publishedAt, stored.createdAt)
      || preset.rules.length !== artifact.rules.length) {
      fail(`Stored ${artifact.identity.clinicalMode} v6 baseline metadata is not the exact release`)
    }
    const storedRules = new Map(preset.rules.map(rule => [rule.ruleKey, rule]))
    for (const rule of artifact.rules) {
      const found = storedRules.get(rule.ruleKey)
      if (!found || !exactStoredRule(found, rule)) fail(`Stored ${artifact.identity.clinicalMode} v6 rule content or source references differ`)
    }
    const evidence = preset.publicationEvidence
    if (!evidence
      || evidence.id !== publicationEvidenceId(artifact)
      || evidence.baselinePresetId !== artifact.identity.previousPresetId
      || evidence.baselinePresetVersion !== 5
      || evidence.reason !== PUBLICATION_REASON
      || evidence.contentSha256 !== artifact.contentSha256
      || evidence.diffSha256 !== artifact.diffSha256
      || evidence.confirmedById !== null
      || evidence.confirmedByTechnicalPrincipalId !== principal.id
      || !sameInstant(evidence.confirmedAt, stored.createdAt)
      || canonicalBundledBaselineJson(evidence.exactDiff) !== canonicalBundledBaselineJson(artifact.exactDiff)) {
      fail(`Stored ${artifact.identity.clinicalMode} v6 publication evidence differs`)
    }
    const audit = inspection.audits.find(item => item.id === auditEvidenceId(artifact))
    if (!audit
      || audit.userId !== principal.id
      || audit.action !== AUDIT_ACTION
      || audit.entityId !== artifact.identity.presetId
      || !sameInstant(audit.createdAt, stored.createdAt)) {
      fail(`Stored ${artifact.identity.clinicalMode} v6 audit evidence is missing or ambiguous`)
    }
    const detail = audit!.detail as Record<string, unknown> | null
    const selected = detail?.operation === "INSTALL_PUBLISH_SELECT"
    try {
      assertBundledBaselineV6AuditDetail(detail, bundledBaselineV6AuditDetail(artifact, selected))
    } catch (error) {
      fail(error instanceof Error ? error.message : "Invalid bundled v6 baseline audit evidence")
    }
    // A selection made later by an administrator is theirs to make; the 1.2.0
    // verification decides whether it is acceptable, as it always has.
    return selected
  })
}

/**
 * Installs the paediatric v6 baseline beside the verified earlier ones, or
 * verifies it. Runs inside the caller's SERIALIZABLE transaction, after
 * the 10.7.0 step.
 */
export async function provisionBundledBaselineV6InTransaction(
  tx: Prisma.TransactionClient,
  artifacts: readonly BundledBaselineV6Artifact[],
  installedAt: Date,
): Promise<BundledBaselineV6ProvisionResult> {
  const inspection = await inspectV6State(tx, artifacts)
  let outcome: BundledBaselineV6ProvisionResult["outcome"] = "verified"
  let selected: boolean[]
  if (isV6Pristine(inspection)) {
    await installV6(tx, artifacts, inspection.selections, installedAt)
    selected = verifyV6(await inspectV6State(tx, artifacts), artifacts)
    outcome = "installed"
  } else {
    selected = verifyV6(inspection, artifacts)
  }
  return {
    outcome,
    releaseVersion: LOSPOR_BUNDLED_BASELINE_V6_RELEASE.releaseVersion,
    technicalPrincipalId: LOSPOR_BUNDLED_BASELINE_V6_RELEASE.technicalPrincipal.id,
    baselines: artifacts.map((artifact, index) => ({
      clinicalMode: artifact.identity.clinicalMode,
      presetId: artifact.identity.presetId,
      presetVersion: 6,
      ruleCount: artifact.ruleCount,
      contentSha256: artifact.contentSha256,
      selected: selected[index] ?? false,
    })),
  }
}

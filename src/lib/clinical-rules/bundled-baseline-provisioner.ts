import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { Prisma as PrismaNamespace } from "@/generated/prisma/client"
import type { AuditActionCode } from "@/lib/audit-actions"
import {
  assertBundledBaselineAuditDetail,
  assertExactBundledBaselineArtifacts,
  bundledBaselineAuditDetail,
  canonicalBundledBaselineJson,
  computeBundledBaselineArtifacts,
  exactStoredRule,
  LOSPOR_BUNDLED_BASELINE_RELEASE,
  type BundledBaselineArtifact,
} from "./bundled-baseline-contract"
import {
  assertExactBundledBaselineV3Artifacts,
  computeBundledBaselineV3Artifacts,
  type BundledBaselineV3Artifact,
} from "./bundled-baseline-v3"
import {
  isBundledV3Selection,
  provisionBundledBaselineV3InTransaction,
  type BundledBaselineV3ProvisionResult,
} from "./bundled-baseline-v3-provisioner"
import {
  assertExactBundledBaselineV4Artifacts,
  computeBundledBaselineV4Artifacts,
  type BundledBaselineV4Artifact,
} from "./bundled-baseline-v4"
import {
  isBundledV4Selection,
  provisionBundledBaselineV4InTransaction,
  type BundledBaselineV4ProvisionResult,
} from "./bundled-baseline-v4-provisioner"
import {
  assertExactBundledBaselineV5Artifacts,
  computeBundledBaselineV5Artifacts,
  type BundledBaselineV5Artifact,
} from "./bundled-baseline-v5"
import {
  isBundledV5Selection,
  provisionBundledBaselineV5InTransaction,
  type BundledBaselineV5ProvisionResult,
} from "./bundled-baseline-v5-provisioner"
import {
  assertExactBundledBaselineV6Artifacts,
  computeBundledBaselineV6Artifacts,
  type BundledBaselineV6Artifact,
} from "./bundled-baseline-v6"
import {
  isBundledV6Selection,
  provisionBundledBaselineV6InTransaction,
  type BundledBaselineV6ProvisionResult,
} from "./bundled-baseline-v6-provisioner"
import {
  assertExactBundledBaselineAdultV6Artifacts,
  computeBundledBaselineAdultV6Artifacts,
  type BundledBaselineAdultV6Artifact,
} from "./bundled-baseline-adult-v6"
import {
  isBundledAdultV6Selection,
  provisionBundledBaselineAdultV6InTransaction,
  type BundledBaselineAdultV6ProvisionResult,
} from "./bundled-baseline-adult-v6-provisioner"

const AUDIT_ACTION = "CLINICAL_BUNDLED_BASELINE_PROVISION" satisfies AuditActionCode
const PUBLICATION_REASON = "Exact immutable canonical baseline bundled with LOSPOR 1.2.0"
const MAX_SERIALIZABLE_ATTEMPTS = 3

function publicationEvidenceId(artifact: BundledBaselineArtifact): string {
  return `${LOSPOR_BUNDLED_BASELINE_RELEASE.technicalPrincipal.id}:${artifact.identity.clinicalMode.toLowerCase()}:publication`
}

function auditEvidenceId(artifact: BundledBaselineArtifact): string {
  return `${LOSPOR_BUNDLED_BASELINE_RELEASE.technicalPrincipal.id}:${artifact.identity.clinicalMode.toLowerCase()}:audit`
}

export type BundledBaselineProvisionErrorCode =
  | "BUNDLED_BASELINE_COLLISION"
  | "BUNDLED_BASELINE_PARTIAL_STATE"
  | "BUNDLED_BASELINE_SELECTION_CONFLICT"
  | "BUNDLED_BASELINE_VERIFICATION_FAILED"

export class BundledBaselineProvisionError extends Error {
  constructor(
    readonly code: BundledBaselineProvisionErrorCode,
    message: string,
  ) {
    super(message)
  }
}

type TransactionRunner = {
  $transaction<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
    options: { isolationLevel: "Serializable"; maxWait: number; timeout: number },
  ): Promise<T>
}

type Inspection = Awaited<ReturnType<typeof inspectState>>

export type BundledBaselineProvisionResult = {
  outcome: "installed" | "verified"
  releaseVersion: "1.2.0"
  technicalPrincipalId: "lospor-release:1.2.0"
  baselines: Array<{
    clinicalMode: "ADULT" | "PEDIATRIC"
    presetId: string
    presetVersion: 2
    ruleCount: number
    contentSha256: string
    descriptorSha256: string
  }>
  /** The v3 baselines of LOSPOR 9.15.0, installed beside these or verified. */
  v3: BundledBaselineV3ProvisionResult
  /** The v4 baselines of LOSPOR 10.2.0, installed beside those or verified. */
  v4: BundledBaselineV4ProvisionResult
  /** The v5 baselines of LOSPOR 10.7.0, installed beside those or verified. */
  v5: BundledBaselineV5ProvisionResult
  /** The paediatric v6 baseline of LOSPOR 10.18.0, installed beside those or verified. */
  v6: BundledBaselineV6ProvisionResult
  /** The adult v6 baseline of LOSPOR 10.22.0, installed beside those or verified. */
  adultV6: BundledBaselineAdultV6ProvisionResult
  /** Age groups moved to their newest set from an older choice, a person's included. */
  switched: ReleaseSetSwitch[]
}

export type ReleaseSetSwitch = { clinicalMode: "ADULT" | "PEDIATRIC"; presetId: string; previousPresetId: string }

function result(
  outcome: BundledBaselineProvisionResult["outcome"],
  artifacts: readonly BundledBaselineArtifact[],
  v3: BundledBaselineV3ProvisionResult,
  v4: BundledBaselineV4ProvisionResult,
  v5: BundledBaselineV5ProvisionResult,
  v6: BundledBaselineV6ProvisionResult,
  adultV6: BundledBaselineAdultV6ProvisionResult,
  switched: ReleaseSetSwitch[],
): BundledBaselineProvisionResult {
  return {
    switched,
    v3,
    v4,
    v5,
    v6,
    adultV6,
    outcome,
    releaseVersion: LOSPOR_BUNDLED_BASELINE_RELEASE.releaseVersion,
    technicalPrincipalId: LOSPOR_BUNDLED_BASELINE_RELEASE.technicalPrincipal.id,
    baselines: artifacts.map(artifact => ({
      clinicalMode: artifact.identity.clinicalMode,
      presetId: artifact.identity.presetId,
      presetVersion: artifact.identity.presetVersion,
      ruleCount: artifact.ruleCount,
      contentSha256: artifact.contentSha256,
      descriptorSha256: artifact.descriptorSha256,
    })),
  }
}

async function inspectState(
  tx: Prisma.TransactionClient,
  artifacts: readonly BundledBaselineArtifact[],
) {
  const principal = LOSPOR_BUNDLED_BASELINE_RELEASE.technicalPrincipal
  const presetIds = artifacts.map(artifact => artifact.identity.presetId)
  const publicationIds = artifacts.map(publicationEvidenceId)
  const auditIds = artifacts.map(auditEvidenceId)
  const clinicalModes = artifacts.map(artifact => artifact.identity.clinicalMode)
  // One query at a time: a transaction holds one connection, and pg is dropping support for overlapping queries on it (pg 9).
  const principals = await tx.technicalPrincipal.findMany({
      where: {
        OR: [
          { id: principal.id },
          { kind: principal.kind, releaseVersion: LOSPOR_BUNDLED_BASELINE_RELEASE.releaseVersion },
        ],
      },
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
          { publicationEvidence: { is: { id: { in: publicationIds } } } },
        ],
      },
      include: {
        rules: { orderBy: { ruleKey: "asc" } },
        publicationEvidence: true,
      },
      orderBy: { id: "asc" },
    })
  const selections = await tx.platformClinicalPresetSelection.findMany({
      where: { clinicalMode: { in: clinicalModes } },
      orderBy: { clinicalMode: "asc" },
    })
  const audits = await tx.auditLog.findMany({
      where: {
        OR: [
          { id: { in: auditIds } },
          { action: AUDIT_ACTION, entityId: { in: presetIds } },
          { userId: principal.id },
        ],
      },
      orderBy: { createdAt: "asc" },
    })
  return { principals, accountCount, sessionCount, presets, selections, audits }
}

function isPristine(inspection: Inspection): boolean {
  return inspection.principals.length === 0
    && inspection.accountCount === 0
    && inspection.sessionCount === 0
    && inspection.presets.length === 0
    && inspection.selections.length === 0
    && inspection.audits.length === 0
}

function sameInstant(left: Date | null, right: Date | null): boolean {
  return left instanceof Date && right instanceof Date && left.getTime() === right.getTime()
}

function verifyCompleteState(
  inspection: Inspection,
  artifacts: readonly BundledBaselineArtifact[],
  v3Artifacts: readonly BundledBaselineV3Artifact[],
  v4Artifacts: readonly BundledBaselineV4Artifact[],
  v5Artifacts: readonly BundledBaselineV5Artifact[],
  v6Artifacts: readonly BundledBaselineV6Artifact[],
  adultV6Artifacts: readonly BundledBaselineAdultV6Artifact[],
): void {
  // A later release moves this release's own selection on (9.15.0 to v3,
  // 10.2.0 from there to v4, 10.7.0 to v5, 10.18.0 to paediatric v6); each verifies the selection it made.
  const movedOn = (selection: { presetId: string; selectedByTechnicalPrincipalId: string | null }) =>
    isBundledV3Selection(selection, v3Artifacts)
    || isBundledV4Selection(selection, v4Artifacts)
    || isBundledV5Selection(selection, v5Artifacts)
    || isBundledV6Selection(selection, v6Artifacts)
    || isBundledAdultV6Selection(selection, adultV6Artifacts)
  // A set that a person chose is no conflict, whichever it is (10.18.0 refused here, and paediatric v6 never reached the
  // list). The releases after this one are installed beside it, and selectNewestSets decides whether it stays.
  const chosenByPerson = (selection: { selectedById: string | null; selectedByTechnicalPrincipalId: string | null }) =>
    typeof selection.selectedById === "string" && selection.selectedByTechnicalPrincipalId === null
  const principal = LOSPOR_BUNDLED_BASELINE_RELEASE.technicalPrincipal
  if (inspection.accountCount !== 0 || inspection.sessionCount !== 0) {
    throw new BundledBaselineProvisionError(
      "BUNDLED_BASELINE_COLLISION",
      "The LOSPOR release principal collides with a login-capable account or session",
    )
  }

  for (const artifact of artifacts) {
    const selection = inspection.selections.find(item => (
      item.clinicalMode === artifact.identity.clinicalMode
    ))
    if (selection && selection.presetId !== artifact.identity.presetId
      && !movedOn(selection) && !chosenByPerson(selection)) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_SELECTION_CONFLICT",
        `Refusing to replace the governed ${artifact.identity.clinicalMode} platform selection`,
      )
    }
  }

  if (inspection.principals.length !== 1
    || inspection.presets.length !== artifacts.length
    || inspection.selections.length !== artifacts.length
    || inspection.audits.length !== artifacts.length) {
    throw new BundledBaselineProvisionError(
      "BUNDLED_BASELINE_PARTIAL_STATE",
      "Bundled baseline state is partial; no rows were repaired or overwritten",
    )
  }
  const storedPrincipal = inspection.principals[0]
  if (storedPrincipal?.id !== principal.id
    || storedPrincipal.kind !== principal.kind
    || storedPrincipal.displayName !== principal.displayName
    || storedPrincipal.releaseVersion !== LOSPOR_BUNDLED_BASELINE_RELEASE.releaseVersion
    || !(storedPrincipal.createdAt instanceof Date)) {
    throw new BundledBaselineProvisionError(
      "BUNDLED_BASELINE_COLLISION",
      "LOSPOR 1.2.0 technical principal identity collision",
    )
  }

  for (const artifact of artifacts) {
    const matching = inspection.presets.filter(preset => (
      preset.id === artifact.identity.presetId
      || (
        preset.key === artifact.identity.presetKey
        && preset.clinicalMode === artifact.identity.clinicalMode
        && preset.scope === "PLATFORM"
        && preset.ownerInstitutionId === null
        && preset.ownerUserId === null
        && preset.version === artifact.identity.presetVersion
      )
    ))
    if (matching.length !== 1 || matching[0]?.id !== artifact.identity.presetId) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_COLLISION",
        `Bundled ${artifact.identity.clinicalMode} baseline identity collision`,
      )
    }
    const preset = matching[0]
    if (preset.key !== artifact.identity.presetKey
      || preset.name !== artifact.name
      || preset.description !== artifact.description
      || preset.clinicalMode !== artifact.identity.clinicalMode
      || preset.scope !== "PLATFORM"
      || preset.ownerInstitutionId !== null
      || preset.ownerUserId !== null
      || preset.copiedFromPresetId !== null
      || preset.copiedFromVersion !== null
      || preset.version !== artifact.identity.presetVersion
      || preset.status !== "PUBLISHED"
      || preset.createdById !== null
      || preset.publishedById !== null
      || preset.createdByTechnicalPrincipalId !== principal.id
      || preset.publishedByTechnicalPrincipalId !== principal.id
      || !(preset.publishedAt instanceof Date)
      || !sameInstant(preset.createdAt, storedPrincipal.createdAt)
      || !sameInstant(preset.updatedAt, storedPrincipal.createdAt)
      || preset.rules.length !== artifact.rules.length) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_VERIFICATION_FAILED",
        `Stored ${artifact.identity.clinicalMode} baseline metadata is not the exact release`,
      )
    }
    const storedRulesByKey = new Map(preset.rules.map(rule => [rule.ruleKey, rule]))
    if (storedRulesByKey.size !== preset.rules.length) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_VERIFICATION_FAILED",
        `Stored ${artifact.identity.clinicalMode} baseline has duplicate rule keys`,
      )
    }
    for (const expectedRule of artifact.rules) {
      const storedRule = storedRulesByKey.get(expectedRule.ruleKey)
      if (!storedRule || !exactStoredRule(storedRule, expectedRule)) {
        throw new BundledBaselineProvisionError(
          "BUNDLED_BASELINE_VERIFICATION_FAILED",
          `Stored ${artifact.identity.clinicalMode} rule content or source references differ`,
        )
      }
    }

    const evidence = preset.publicationEvidence
    if (!evidence
      || evidence.id !== publicationEvidenceId(artifact)
      || evidence.baselinePresetId !== null
      || evidence.baselinePresetVersion !== null
      || evidence.reason !== PUBLICATION_REASON
      || evidence.contentSha256 !== artifact.contentSha256
      || evidence.diffSha256 !== artifact.diffSha256
      || evidence.confirmedById !== null
      || evidence.confirmedByTechnicalPrincipalId !== principal.id
      || !sameInstant(evidence.confirmedAt, preset.publishedAt)
      || canonicalBundledBaselineJson(evidence.exactDiff)
        !== canonicalBundledBaselineJson(artifact.exactDiff)) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_VERIFICATION_FAILED",
        `Stored ${artifact.identity.clinicalMode} publication evidence differs`,
      )
    }

    const selection = inspection.selections.find(item => (
      item.clinicalMode === artifact.identity.clinicalMode
    ))
    // Superseded by a later release, which verifies the selection it made, or by a person's choice.
    const superseded = !!selection && (movedOn(selection) || chosenByPerson(selection))
    if (!superseded && (!selection
      || selection.presetId !== artifact.identity.presetId
      || selection.selectedById !== null
      || selection.selectedByTechnicalPrincipalId !== principal.id
      || !sameInstant(selection.selectedAt, preset.publishedAt)
      || !sameInstant(selection.selectedAt, storedPrincipal.createdAt)
      || !sameInstant(selection.updatedAt, storedPrincipal.createdAt))) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_VERIFICATION_FAILED",
        `Stored ${artifact.identity.clinicalMode} platform selection differs`,
      )
    }

    const matchingAudits = inspection.audits.filter(audit => (
      audit.id === auditEvidenceId(artifact)
      && audit.entityId === artifact.identity.presetId
      && audit.userId === principal.id
      && audit.action === AUDIT_ACTION
      && sameInstant(audit.createdAt, storedPrincipal.createdAt)
    ))
    if (matchingAudits.length !== 1) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_VERIFICATION_FAILED",
        `Stored ${artifact.identity.clinicalMode} audit evidence is missing or ambiguous`,
      )
    }
    try {
      assertBundledBaselineAuditDetail(
        matchingAudits[0]?.detail,
        bundledBaselineAuditDetail(artifact),
      )
    } catch (error) {
      throw new BundledBaselineProvisionError(
        "BUNDLED_BASELINE_VERIFICATION_FAILED",
        error instanceof Error ? error.message : "Invalid bundled baseline audit evidence",
      )
    }
  }
}

async function installPristineState(
  tx: Prisma.TransactionClient,
  artifacts: readonly BundledBaselineArtifact[],
  installedAt: Date,
): Promise<void> {
  const principal = LOSPOR_BUNDLED_BASELINE_RELEASE.technicalPrincipal
  await tx.technicalPrincipal.create({
    data: {
      id: principal.id,
      kind: principal.kind,
      displayName: principal.displayName,
      releaseVersion: LOSPOR_BUNDLED_BASELINE_RELEASE.releaseVersion,
      createdAt: installedAt,
    },
  })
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
        baselinePresetId: null,
        baselinePresetVersion: null,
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
    await tx.platformClinicalPresetSelection.create({
      data: {
        clinicalMode: artifact.identity.clinicalMode,
        presetId: artifact.identity.presetId,
        selectedByTechnicalPrincipalId: principal.id,
        selectedAt: installedAt,
        updatedAt: installedAt,
      },
    })
    await tx.auditLog.create({
      data: {
        id: auditEvidenceId(artifact),
        userId: principal.id,
        action: AUDIT_ACTION,
        entityId: artifact.identity.presetId,
        detail: bundledBaselineAuditDetail(artifact) as unknown as Prisma.InputJsonValue,
        createdAt: installedAt,
      },
    })
  }
}

function retryableSerialization(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String(error.code) : ""
  return code === "P2034" || code === "P2002"
}

function prismaErrorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("code" in error)) return ""
  return String(error.code)
}

/** Its own actor: each release's principal may have written only its own installation row, and is verified for that. */
const UPDATE_ACTOR = "lospor:update"

/**
 * Every update switches each age group to the newest set, whoever chose the one in use and whenever (clinical owner,
 * 2026-12-28). An administrator may go back to another set afterwards; that choice holds until the next update. Only
 * install and update run this, never a restart.
 */
async function selectNewestSets(
  tx: Prisma.TransactionClient,
  /** Oldest first; the last one of an age group is its newest. */
  artifacts: ReadonlyArray<BundledBaselineV5Artifact | BundledBaselineV6Artifact | BundledBaselineAdultV6Artifact>,
  now: Date,
): Promise<ReleaseSetSwitch[]> {
  const switched: ReleaseSetSwitch[] = []
  for (const clinicalMode of ["ADULT", "PEDIATRIC"] as const) {
    const newest = artifacts.filter(artifact => artifact.identity.clinicalMode === clinicalMode).at(-1)
    if (!newest) continue
    const presetId = newest.identity.presetId
    const [selection] = await tx.platformClinicalPresetSelection.findMany({ where: { clinicalMode: { in: [clinicalMode] } } })
    const [preset] = await tx.clinicalPreset.findMany({ where: { id: presetId } })
    if (!selection || selection.presetId === presetId) continue
    if (!preset?.publishedAt || !preset.publishedByTechnicalPrincipalId) continue
    const previousPresetId = selection.presetId
    await tx.platformClinicalPresetSelection.update({
      where: { clinicalMode },
      data: { presetId, selectedById: null, selectedByTechnicalPrincipalId: preset.publishedByTechnicalPrincipalId, selectedAt: now, updatedAt: now },
    })
    await tx.auditLog.create({
      data: {
        userId: UPDATE_ACTOR, action: "CLINICAL_RULESET_SELECT", entityId: presetId, createdAt: now,
        detail: { scope: "PLATFORM", clinicalMode, previousPresetId, contentSha256: newest.contentSha256 },
      },
    })
    switched.push({ clinicalMode, presetId, previousPresetId })
  }
  return switched
}

async function provisionInTransaction(
  tx: Prisma.TransactionClient,
  artifacts: readonly BundledBaselineArtifact[],
  v3Artifacts: readonly BundledBaselineV3Artifact[],
  v4Artifacts: readonly BundledBaselineV4Artifact[],
  v5Artifacts: readonly BundledBaselineV5Artifact[],
  v6Artifacts: readonly BundledBaselineV6Artifact[],
  adultV6Artifacts: readonly BundledBaselineAdultV6Artifact[],
  installedAt: Date,
): Promise<BundledBaselineProvisionResult> {
  const inspection = await inspectState(tx, artifacts)
  let outcome: BundledBaselineProvisionResult["outcome"] = "verified"
  if (isPristine(inspection)) {
    await installPristineState(tx, artifacts, installedAt)
    verifyCompleteState(await inspectState(tx, artifacts), artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts)
    outcome = "installed"
  } else {
    verifyCompleteState(inspection, artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts)
  }
  // Then the later release, on top of the verified 1.2.0 state.
  const v3 = await provisionBundledBaselineV3InTransaction(tx, v3Artifacts, installedAt)
  // And the next, on top of the verified 9.15.0 state.
  const v4 = await provisionBundledBaselineV4InTransaction(tx, v4Artifacts, installedAt)
  // And the next, on top of the verified 10.2.0 state: the one that makes v5 the
  // platform's rules where v4 was the bundled selection.
  const v5 = await provisionBundledBaselineV5InTransaction(tx, v5Artifacts, installedAt)
  // And paediatric v6, on top of the verified 10.7.0 state.
  const v6 = await provisionBundledBaselineV6InTransaction(tx, v6Artifacts, installedAt)
  // And adult v6 (10.22.0).
  const adultV6 = await provisionBundledBaselineAdultV6InTransaction(tx, adultV6Artifacts, installedAt)
  const switched = await selectNewestSets(tx, [...v5Artifacts, ...v6Artifacts, ...adultV6Artifacts], installedAt)
  return result(outcome, artifacts, v3, v4, v5, v6, adultV6, switched)
}

function releaseArtifacts() {
  const artifacts = computeBundledBaselineArtifacts()
  assertExactBundledBaselineArtifacts(artifacts)
  const v3Artifacts = computeBundledBaselineV3Artifacts(artifacts)
  assertExactBundledBaselineV3Artifacts(v3Artifacts)
  const v4Artifacts = computeBundledBaselineV4Artifacts(v3Artifacts)
  assertExactBundledBaselineV4Artifacts(v4Artifacts)
  const v5Artifacts = computeBundledBaselineV5Artifacts(v4Artifacts)
  assertExactBundledBaselineV5Artifacts(v5Artifacts)
  const v6Artifacts = computeBundledBaselineV6Artifacts(v5Artifacts)
  assertExactBundledBaselineV6Artifacts(v6Artifacts)
  const adultV6Artifacts = computeBundledBaselineAdultV6Artifacts(v5Artifacts)
  assertExactBundledBaselineAdultV6Artifacts(adultV6Artifacts)
  return { artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts }
}

/**
 * Transaction-level composition point for migration and integration tooling.
 * The caller must provide a real SERIALIZABLE Prisma transaction. Ordinary
 * callers should use provisionBundledClinicalBaselines, which enforces that.
 */
export async function provisionBundledClinicalBaselinesInSerializableTransaction(
  tx: Prisma.TransactionClient,
  options: { installedAt?: Date } = {},
): Promise<BundledBaselineProvisionResult> {
  const { artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts } = releaseArtifacts()
  const installedAt = options.installedAt ?? new Date()
  if (!Number.isFinite(installedAt.getTime())) throw new Error("installedAt must be a valid instant")
  return provisionInTransaction(tx, artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts, installedAt)
}

export async function provisionBundledClinicalBaselines(
  db: PrismaClient | TransactionRunner,
  options: { installedAt?: Date } = {},
): Promise<BundledBaselineProvisionResult> {
  const { artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts } = releaseArtifacts()
  const installedAt = options.installedAt ?? new Date()
  if (!Number.isFinite(installedAt.getTime())) throw new Error("installedAt must be a valid instant")

  for (let attempt = 1; attempt <= MAX_SERIALIZABLE_ATTEMPTS; attempt += 1) {
    try {
      return await (db as TransactionRunner).$transaction(async tx => {
        return provisionInTransaction(tx, artifacts, v3Artifacts, v4Artifacts, v5Artifacts, v6Artifacts, adultV6Artifacts, installedAt)
      }, {
        isolationLevel: PrismaNamespace.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 120_000,
      })
    } catch (error) {
      if (attempt < MAX_SERIALIZABLE_ATTEMPTS && retryableSerialization(error)) continue
      if (prismaErrorCode(error) === "P2002") {
        throw new BundledBaselineProvisionError(
          "BUNDLED_BASELINE_COLLISION",
          "A bundled release identity was claimed concurrently; no rows were overwritten",
        )
      }
      throw error
    }
  }
  throw new Error("Unreachable bundled baseline retry state")
}

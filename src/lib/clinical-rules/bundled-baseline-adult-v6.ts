import { createHash } from "node:crypto"
import { clinicalRuleKey } from "@lospor/core/clinical-rules"
import {
  createLosporAdultV6Draft,
  type PlatformClinicalDraft,
} from "@lospor/core/platform-clinical-drafts"
import {
  canonicalBundledBaselineJson,
  type BundledBaselineRule,
} from "./bundled-baseline-contract"
import type { BundledBaselineV5Artifact } from "./bundled-baseline-v5"

/**
 * The adult v6 baseline bundled with LOSPOR 10.22.0: v5, with the volume of an
 * intrathecal local anaesthetic (see createLosporAdultV6Draft in core). The
 * paediatric rules stay at v6 of 10.18.0, which is a release of its own.
 *
 * It has its own immutable release principal, installs beside the earlier
 * baselines, which stay exactly as installed, and its publication evidence is
 * the exact difference from v5.
 */
export const LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE = {
  schemaVersion: 1,
  releaseVersion: "10.22.0",
  hashCanonicalization: "UTF16_CODE_UNIT_V1",
  technicalPrincipal: {
    id: "lospor-release:10.22.0",
    kind: "RELEASE",
    displayName: "LOSPOR 10.22.0",
  },
} as const

const SHA256 = /^[a-f0-9]{64}$/
const RULE_VERSION_SUFFIX = "release-10.22.0"
const MAX_AUDIT_DETAIL_BYTES = 2_048

const ADULT_V6_IDENTITIES = [
  { clinicalMode: "ADULT", presetId: "lospor-adults-v6", presetKey: "LOSPOR_ADULTS", presetVersion: 6, ruleCount: 271, previousPresetId: "lospor-adults-v5" },
] as const

export type LosporBundledBaselineAdultV6Identity = (typeof ADULT_V6_IDENTITIES)[number]

export const BUNDLED_BASELINE_ADULT_V6_PRESET_IDS: ReadonlySet<string> = new Set(ADULT_V6_IDENTITIES.map(identity => identity.presetId))

export type BundledBaselineAdultV6Expectation = {
  ruleCount: number
  contentSha256: string
  diffSha256: string
  ruleKeysSha256: string
  sourceRefsSha256: string
  descriptorSha256: string
}

/** Pinned once v6 was reviewed; a change to the drafts must be a new release. */
export const BUNDLED_BASELINE_ADULT_V6_EXPECTATIONS: Readonly<Record<"ADULT", BundledBaselineAdultV6Expectation>> = {
  ADULT: {
    ruleCount: 271,
    contentSha256: "6782f1d4946db45d4241fd3cda27b048f8c3884fbc71ac3f7ea837bacdc0a8dd",
    diffSha256: "e9986e7140b1ca3cc93b28e9257642d4f641c73e603df4d5d42d39c7b3cfe9c9",
    ruleKeysSha256: "12e9bdd9d895fcef6fe1ddca8f086943a7597f9b4032a089ad24bf13a83d3a95",
    sourceRefsSha256: "cb725855a7e0b3c73766df74d41977268e593bbba7b428eeee7bcbb562174406",
    descriptorSha256: "7b6457c7c6e25f698dc510a73f842fdd687944dac88e64d281d462be55b56fe6",
  },
}

/** The exact change from the v5 baseline, in the bundled byte format. */
export type BundledBaselineAdultV6Diff = {
  schemaVersion: 2
  hashCanonicalization: "UTF16_CODE_UNIT_V1"
  baselinePresetId: string
  baselinePresetVersion: 5
  added: Array<{ ruleKey: string; afterSha256: string; after: BundledBaselineRule }>
  removed: Array<{ ruleKey: string; beforeSha256: string; before: BundledBaselineRule }>
  changed: Array<{ ruleKey: string; beforeSha256: string; afterSha256: string; before: BundledBaselineRule; after: BundledBaselineRule }>
  unchangedRuleCount: number
}

export type BundledBaselineAdultV6Artifact = {
  identity: LosporBundledBaselineAdultV6Identity
  name: string
  description: string
  rules: BundledBaselineRule[]
  ruleCount: number
  contentSha256: string
  diffSha256: string
  ruleKeysSha256: string
  sourceRefsSha256: string
  descriptorSha256: string
  exactDiff: BundledBaselineAdultV6Diff
}

export type BundledBaselineAdultV6AuditDetail = {
  schemaVersion: 1
  operation: "INSTALL_PUBLISH_SELECT" | "INSTALL_PUBLISH"
  releaseVersion: "10.22.0"
  hashCanonicalization: "UTF16_CODE_UNIT_V1"
  principalKind: "RELEASE"
  clinicalMode: "ADULT"
  presetVersion: 6
  previousPresetId: string
  ruleCount: number
  contentSha256: string
  diffSha256: string
  ruleKeysSha256: string
  sourceRefsSha256: string
  descriptorSha256: string
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function sha256(value: unknown): string {
  return createHash("sha256").update(canonicalBundledBaselineJson(value)).digest("hex")
}

function normalizedRule(rule: BundledBaselineRule): BundledBaselineRule {
  return { ...rule, sourceRefs: [...rule.sourceRefs].sort(compareCodeUnits) }
}

/** Rules are compared without their version stamp, which differs by release by design. */
function sameRuleContent(left: BundledBaselineRule, right: BundledBaselineRule): boolean {
  return canonicalBundledBaselineJson({ payload: left.payload, sourceRefs: [...left.sourceRefs].sort(compareCodeUnits) })
    === canonicalBundledBaselineJson({ payload: right.payload, sourceRefs: [...right.sourceRefs].sort(compareCodeUnits) })
}

function exactDiff(previous: BundledBaselineV5Artifact, rules: BundledBaselineRule[]): BundledBaselineAdultV6Diff {
  const before = new Map(previous.rules.map(rule => [rule.ruleKey, normalizedRule(rule)]))
  const diff: BundledBaselineAdultV6Diff = {
    schemaVersion: 2,
    hashCanonicalization: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.hashCanonicalization,
    baselinePresetId: previous.identity.presetId,
    baselinePresetVersion: 5,
    added: [],
    removed: [],
    changed: [],
    unchangedRuleCount: 0,
  }
  for (const after of rules.map(normalizedRule)) {
    const old = before.get(after.ruleKey)
    before.delete(after.ruleKey)
    if (!old) diff.added.push({ ruleKey: after.ruleKey, afterSha256: sha256(after), after })
    else if (sameRuleContent(old, after)) diff.unchangedRuleCount += 1
    else diff.changed.push({ ruleKey: after.ruleKey, beforeSha256: sha256(old), afterSha256: sha256(after), before: old, after })
  }
  for (const old of [...before.values()].sort((left, right) => compareCodeUnits(left.ruleKey, right.ruleKey))) {
    diff.removed.push({ ruleKey: old.ruleKey, beforeSha256: sha256(old), before: old })
  }
  return diff
}

/** The v6 artifacts, each measured against the v5 artifact it supersedes. */
export function computeBundledBaselineAdultV6Artifacts(
  v5: readonly BundledBaselineV5Artifact[],
): readonly [BundledBaselineAdultV6Artifact] {
  const drafts: ReadonlyArray<{ identity: LosporBundledBaselineAdultV6Identity; draft: PlatformClinicalDraft }> = [
    { identity: ADULT_V6_IDENTITIES[0], draft: createLosporAdultV6Draft() },
  ]
  return drafts.map(({ identity, draft }) => {
    const previous = v5.find(artifact => artifact.identity.presetId === identity.previousPresetId)
    if (!previous) throw new Error(`Bundled ${identity.clinicalMode} v6 has no v5 baseline to supersede`)
    if (draft.id !== identity.presetId
      || draft.key !== identity.presetKey
      || draft.version !== identity.presetVersion
      || draft.clinicalMode !== identity.clinicalMode
      || draft.rules.length !== identity.ruleCount
      || !draft.publishable
      || draft.blockers.length !== 0) {
      throw new Error(`Bundled ${identity.clinicalMode} v6 factory differs from LOSPOR 10.22.0`)
    }
    const rules = draft.rules.map(rule => ({
      ruleKey: clinicalRuleKey(rule.payload),
      ruleVersion: `${identity.presetKey}.v${identity.presetVersion}.${RULE_VERSION_SUFFIX}`,
      payload: rule.payload,
      sourceRefs: [...rule.sourceRefs],
    })).sort((left, right) => compareCodeUnits(left.ruleKey, right.ruleKey))
    if (new Set(rules.map(rule => rule.ruleKey)).size !== rules.length) {
      throw new Error(`Bundled ${identity.clinicalMode} v6 rules have duplicate keys`)
    }
    const diff = exactDiff(previous, rules)
    const contentSha256 = sha256(rules.map(normalizedRule))
    const diffSha256 = sha256(diff)
    const ruleKeysSha256 = sha256(rules.map(rule => rule.ruleKey))
    const sourceRefsSha256 = sha256(rules.map(rule => ({ ruleKey: rule.ruleKey, sourceRefs: [...rule.sourceRefs].sort(compareCodeUnits) })))
    const descriptor = {
      schemaVersion: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.schemaVersion,
      releaseVersion: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.releaseVersion,
      hashCanonicalization: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.hashCanonicalization,
      technicalPrincipalId: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.technicalPrincipal.id,
      identity,
      name: draft.name,
      description: draft.description,
      ruleCount: rules.length,
      contentSha256,
      diffSha256,
      ruleKeysSha256,
      sourceRefsSha256,
    }
    return {
      identity,
      name: draft.name,
      description: draft.description,
      rules,
      ruleCount: rules.length,
      contentSha256,
      diffSha256,
      ruleKeysSha256,
      sourceRefsSha256,
      descriptorSha256: sha256(descriptor),
      exactDiff: diff,
    }
  }) as unknown as readonly [BundledBaselineAdultV6Artifact]
}

export function adultV6ArtifactExpectation(artifact: BundledBaselineAdultV6Artifact): BundledBaselineAdultV6Expectation {
  return {
    ruleCount: artifact.ruleCount,
    contentSha256: artifact.contentSha256,
    diffSha256: artifact.diffSha256,
    ruleKeysSha256: artifact.ruleKeysSha256,
    sourceRefsSha256: artifact.sourceRefsSha256,
    descriptorSha256: artifact.descriptorSha256,
  }
}

export function assertExactBundledBaselineAdultV6Artifacts(artifacts: readonly BundledBaselineAdultV6Artifact[]): void {
  if (artifacts.length !== 1 || artifacts[0]?.identity.clinicalMode !== "ADULT") {
    throw new Error("LOSPOR 10.22.0 must contain exactly the adult v6 baseline")
  }
  for (const artifact of artifacts) {
    const expected = BUNDLED_BASELINE_ADULT_V6_EXPECTATIONS[artifact.identity.clinicalMode]
    const actual = adultV6ArtifactExpectation(artifact)
    if (canonicalBundledBaselineJson(actual) !== canonicalBundledBaselineJson(expected)) {
      throw new Error(`Bundled ${artifact.identity.clinicalMode} v6 baseline digest mismatch: ${canonicalBundledBaselineJson(actual)}`)
    }
  }
}

export function bundledBaselineAdultV6AuditDetail(
  artifact: BundledBaselineAdultV6Artifact,
  selected: boolean,
): BundledBaselineAdultV6AuditDetail {
  const detail: BundledBaselineAdultV6AuditDetail = {
    schemaVersion: 1,
    operation: selected ? "INSTALL_PUBLISH_SELECT" : "INSTALL_PUBLISH",
    releaseVersion: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.releaseVersion,
    hashCanonicalization: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.hashCanonicalization,
    principalKind: LOSPOR_BUNDLED_BASELINE_ADULT_V6_RELEASE.technicalPrincipal.kind,
    clinicalMode: artifact.identity.clinicalMode,
    presetVersion: 6,
    previousPresetId: artifact.identity.previousPresetId,
    ruleCount: artifact.ruleCount,
    contentSha256: artifact.contentSha256,
    diffSha256: artifact.diffSha256,
    ruleKeysSha256: artifact.ruleKeysSha256,
    sourceRefsSha256: artifact.sourceRefsSha256,
    descriptorSha256: artifact.descriptorSha256,
  }
  assertBundledBaselineAdultV6AuditDetail(detail)
  return detail
}

export function assertBundledBaselineAdultV6AuditDetail(
  value: unknown,
  expected?: BundledBaselineAdultV6AuditDetail,
): asserts value is BundledBaselineAdultV6AuditDetail {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Bundled v6 baseline audit detail must be an object")
  }
  const record = value as Record<string, unknown>
  const exactKeys = [
    "clinicalMode", "contentSha256", "descriptorSha256", "diffSha256", "hashCanonicalization",
    "operation", "presetVersion", "previousPresetId", "principalKind", "releaseVersion",
    "ruleCount", "ruleKeysSha256", "schemaVersion", "sourceRefsSha256",
  ]
  if (Object.keys(record).sort().join("\0") !== exactKeys.join("\0")
    || record.schemaVersion !== 1
    || (record.operation !== "INSTALL_PUBLISH_SELECT" && record.operation !== "INSTALL_PUBLISH")
    || record.releaseVersion !== "10.22.0"
    || record.hashCanonicalization !== "UTF16_CODE_UNIT_V1"
    || record.principalKind !== "RELEASE"
    || record.clinicalMode !== "ADULT"
    || record.presetVersion !== 6
    || typeof record.previousPresetId !== "string"
    || !Number.isInteger(record.ruleCount)
    || Number(record.ruleCount) <= 0
    || ![record.contentSha256, record.diffSha256, record.ruleKeysSha256, record.sourceRefsSha256, record.descriptorSha256]
      .every(hash => SHA256.test(String(hash)))
    || Buffer.byteLength(canonicalBundledBaselineJson(record), "utf8") > MAX_AUDIT_DETAIL_BYTES
  ) {
    throw new Error("Bundled v6 baseline audit detail is outside the bounded contract")
  }
  if (expected && canonicalBundledBaselineJson(record) !== canonicalBundledBaselineJson(expected)) {
    throw new Error("Bundled v6 baseline audit detail differs from the canonical release")
  }
}

import { describe, expect, it } from "vitest"
import { computeBundledBaselineArtifacts } from "./bundled-baseline-contract"
import { computeBundledBaselineV3Artifacts } from "./bundled-baseline-v3"
import { computeBundledBaselineV4Artifacts } from "./bundled-baseline-v4"
import { assertExactBundledBaselineV5Artifacts, computeBundledBaselineV5Artifacts } from "./bundled-baseline-v5"
import {
  assertExactBundledBaselineV6Artifacts,
  bundledBaselineV6AuditDetail,
  computeBundledBaselineV6Artifacts,
  LOSPOR_BUNDLED_BASELINE_V6_RELEASE,
} from "./bundled-baseline-v6"
import { isBundledV6Selection } from "./bundled-baseline-v6-provisioner"

describe("LOSPOR 10.18.0 paediatric v6 baseline", () => {
  const v5 = computeBundledBaselineV5Artifacts(computeBundledBaselineV4Artifacts(computeBundledBaselineV3Artifacts(computeBundledBaselineArtifacts())))
  const v6 = computeBundledBaselineV6Artifacts(v5)

  it("leaves v5 exactly as released", () => {
    expect(() => assertExactBundledBaselineV5Artifacts(v5)).not.toThrow()
  })

  it("matches the pinned fingerprints; a draft change must be a new release", () => {
    expect(() => assertExactBundledBaselineV6Artifacts(v6)).not.toThrow()
  })

  it("is paediatric only, under its own release principal", () => {
    expect(v6.map(artifact => artifact.identity.presetId)).toEqual(["lospor-pediatrics-v6"])
    expect(LOSPOR_BUNDLED_BASELINE_V6_RELEASE).toMatchObject({ releaseVersion: "10.18.0", technicalPrincipal: { id: "lospor-release:10.18.0", kind: "RELEASE" } })
  })

  it("records the exact change from v5: fentanyl and the fluids' starting volume, nothing else", () => {
    const diff = v6[0].exactDiff
    expect(diff).toMatchObject({ baselinePresetId: "lospor-pediatrics-v5", baselinePresetVersion: 5, unchangedRuleCount: 354 })
    const touched = [...diff.added, ...diff.removed, ...diff.changed].map(item => item.ruleKey)
    expect(touched.length).toBeGreaterThan(0)
    expect(touched.filter(key => !key.includes("FENTANYL") && !key.startsWith("PEDIATRIC_FLUID_PROFILE:"))).toEqual([])
    // Blood products already went by weight: no fluid rule of theirs changes.
    expect(diff.changed.filter(item => /BLOOD|PLASMA_FFP|PLATELETS|CRYOPRECIPITATE/.test(item.ruleKey))).toEqual([])
  })

  it("carries fentanyl from birth: 1 mcg/kg, a slider from 1 mcg to 3 mcg/kg", () => {
    const rules = v6[0].rules.filter(rule => rule.ruleKey.startsWith("PEDIATRIC_DRUG_PROFILE:FENTANYL"))
    expect(rules).toHaveLength(2)
    expect(rules.some(rule => (rule.payload as { minimumAgeDays?: number }).minimumAgeDays === 0)).toBe(true)
    for (const rule of rules) {
      expect(rule.payload).toMatchObject({ profile: { routeModes: { IV: { unit: "mcg", min: 1, doseCalc: { perKg: 1 }, maxCalc: { perKg: 3 } } } } })
    }
  })

  it("keeps its audit detail within the bounded contract and recognises only its own selections", () => {
    expect(bundledBaselineV6AuditDetail(v6[0], true)).toMatchObject({ operation: "INSTALL_PUBLISH_SELECT", presetVersion: 6, previousPresetId: "lospor-pediatrics-v5", releaseVersion: "10.18.0" })
    expect(isBundledV6Selection({ presetId: "lospor-pediatrics-v6", selectedByTechnicalPrincipalId: "lospor-release:10.18.0" }, v6)).toBe(true)
    expect(isBundledV6Selection({ presetId: "lospor-pediatrics-v6", selectedByTechnicalPrincipalId: "lospor-release:10.7.0" }, v6)).toBe(false)
  })
})

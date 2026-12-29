import { describe, expect, it } from "vitest"
import { computeBundledBaselineArtifacts } from "./bundled-baseline-contract"
import { computeBundledBaselineV3Artifacts } from "./bundled-baseline-v3"
import { computeBundledBaselineV4Artifacts } from "./bundled-baseline-v4"
import { assertExactBundledBaselineV5Artifacts, computeBundledBaselineV5Artifacts } from "./bundled-baseline-v5"
import { assertExactBundledBaselineAdultV6Artifacts, bundledBaselineAdultV6AuditDetail, computeBundledBaselineAdultV6Artifacts } from "./bundled-baseline-adult-v6"
import { isBundledAdultV6Selection } from "./bundled-baseline-adult-v6-provisioner"

describe("LOSPOR 10.22.0 adult v6 baseline", () => {
  const v5 = computeBundledBaselineV5Artifacts(computeBundledBaselineV4Artifacts(computeBundledBaselineV3Artifacts(computeBundledBaselineArtifacts())))
  const v6 = computeBundledBaselineAdultV6Artifacts(v5)

  it("leaves v5 exactly as released and matches its own pinned fingerprints", () => {
    expect(() => assertExactBundledBaselineV5Artifacts(v5)).not.toThrow()
    expect(() => assertExactBundledBaselineAdultV6Artifacts(v6)).not.toThrow()
    expect(v6.map(artifact => artifact.identity.presetId)).toEqual(["lospor-adults-v6"])
  })

  it("records the exact change from v5: the intrathecal volume of the eight local anaesthetics", () => {
    const diff = v6[0].exactDiff
    expect(diff).toMatchObject({ baselinePresetId: "lospor-adults-v5", baselinePresetVersion: 5, added: [], removed: [], unchangedRuleCount: 263 })
    expect(diff.changed).toHaveLength(8)
    for (const { after } of diff.changed) {
      expect(after.payload).toMatchObject({ profile: { routeModes: { INTRATHECAL: { max: 10, cautionAbove: 4, quickValues: [1.5, 2, 2.5, 3, 3.5] } } } })
    }
  })

  it("keeps its audit detail within the bounded contract and recognises only its own selections", () => {
    expect(bundledBaselineAdultV6AuditDetail(v6[0], true)).toMatchObject({ operation: "INSTALL_PUBLISH_SELECT", clinicalMode: "ADULT", presetVersion: 6, previousPresetId: "lospor-adults-v5", releaseVersion: "10.22.0" })
    expect(isBundledAdultV6Selection({ presetId: "lospor-adults-v6", selectedByTechnicalPrincipalId: "lospor-release:10.22.0" }, v6)).toBe(true)
    expect(isBundledAdultV6Selection({ presetId: "lospor-adults-v6", selectedByTechnicalPrincipalId: "lospor-release:10.18.0" }, v6)).toBe(false)
  })
})

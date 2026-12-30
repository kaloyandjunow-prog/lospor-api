import { describe, expect, it, vi } from "vitest"
import {
  BundledBaselineProvisionError,
  provisionBundledClinicalBaselines,
} from "./bundled-baseline-provisioner"

type Row = Record<string, unknown>
type StoredPreset = Row & { rules: Row[]; publicationEvidence: Row | null }

type FakeState = {
  principals: Row[]
  presets: StoredPreset[]
  selections: Row[]
  audits: Row[]
  accountCount: number
  sessionCount: number
}

/** The subset of a Prisma `where` the provisioners use: equality, `in`, `is`, `OR`. */
function matches(row: unknown, where: unknown): boolean {
  if (!where || typeof where !== "object") return true
  const record = (row ?? {}) as Row
  const filter = where as Row
  if (Array.isArray(filter.OR)) return filter.OR.some(item => matches(row, item))
  return Object.entries(filter).every(([key, value]) => {
    if (value && typeof value === "object" && !(value instanceof Date)) {
      if ("in" in value) return ((value as { in: unknown[] }).in).includes(record[key])
      if ("is" in value) return record[key] != null && matches(record[key], (value as { is: unknown }).is)
      return matches(record[key], value)
    }
    return record[key] === value
  })
}

class InMemoryPrisma {
  state: FakeState = {
    principals: [],
    presets: [],
    selections: [],
    audits: [],
    accountCount: 0,
    sessionCount: 0,
  }

  writes: string[] = []
  auditFindQueries: unknown[] = []
  transactionAttempts = 0
  serializeFirstAttempt = false
  failEvidenceNumber: number | null = null
  private evidenceCreates = 0

  private transactionClient() {
    return {
      technicalPrincipal: {
        findMany: async ({ where }: { where?: unknown } = {}) => this.state.principals.filter(row => matches(row, where)),
        create: async ({ data }: { data: Row }) => {
          this.writes.push("technicalPrincipal.create")
          this.state.principals.push({ ...data })
          return data
        },
      },
      user: { count: async () => this.state.accountCount },
      authSession: { count: async () => this.state.sessionCount },
      clinicalPreset: {
        findMany: async ({ where }: { where?: unknown } = {}) => this.state.presets.filter(row => matches(row, where)),
        create: async ({ data }: { data: Row }) => {
          this.writes.push(`clinicalPreset.create:${String(data.status)}`)
          const nestedRules = ((data.rules as Row | undefined)?.create ?? []) as Row[]
          const createdAt = data.createdAt as Date
          const preset: StoredPreset = {
            ownerInstitutionId: null,
            ownerUserId: null,
            copiedFromPresetId: null,
            copiedFromVersion: null,
            createdById: null,
            publishedById: null,
            publishedByTechnicalPrincipalId: null,
            publishedAt: null,
            updatedAt: createdAt,
            ...data,
            rules: nestedRules.slice().reverse().map((rule, index) => ({
              id: `${String(data.id)}:rule:${index}`,
              presetId: data.id,
              ...rule,
            })),
            publicationEvidence: null,
          }
          this.state.presets.push(preset)
          return preset
        },
        update: async ({ where, data }: { where: { id: string }; data: Row }) => {
          this.writes.push(`clinicalPreset.update:${String(data.status)}`)
          const preset = this.state.presets.find(item => item.id === where.id)
          if (!preset) throw new Error("missing fake preset")
          Object.assign(preset, data)
          return preset
        },
      },
      clinicalRulesetPublicationEvidence: {
        create: async ({ data }: { data: Row }) => {
          this.evidenceCreates += 1
          this.writes.push("publicationEvidence.create")
          if (this.failEvidenceNumber === this.evidenceCreates) {
            throw new Error("simulated publication evidence failure")
          }
          const evidence = { confirmedById: null, ...data }
          const preset = this.state.presets.find(item => item.id === data.presetId)
          if (!preset) throw new Error("missing fake evidence preset")
          preset.publicationEvidence = evidence
          return evidence
        },
      },
      platformClinicalPresetSelection: {
        findMany: async ({ where }: { where?: unknown } = {}) => this.state.selections.filter(row => matches(row, where)),
        update: async ({ where, data }: { where: { clinicalMode: string }; data: Row }) => {
          this.writes.push("platformSelection.update")
          const selection = this.state.selections.find(item => item.clinicalMode === where.clinicalMode)
          if (!selection) throw new Error("missing fake selection")
          Object.assign(selection, data)
          return selection
        },
        create: async ({ data }: { data: Row }) => {
          this.writes.push("platformSelection.create")
          const selection = {
            selectedById: null,
            updatedAt: data.selectedAt,
            ...data,
          }
          this.state.selections.push(selection)
          return selection
        },
      },
      auditLog: {
        findMany: async ({ where }: { where: unknown }) => {
          this.auditFindQueries.push(where)
          return this.state.audits.filter(row => matches(row, where))
        },
        create: async ({ data }: { data: Row }) => {
          this.writes.push("auditLog.create")
          this.state.audits.push({ ...data })
          return data
        },
      },
    }
  }

  async $transaction<T>(
    operation: (tx: never) => Promise<T>,
    options: { isolationLevel: string; maxWait: number; timeout: number },
  ): Promise<T> {
    this.transactionAttempts += 1
    expect(options).toEqual({ isolationLevel: "Serializable", maxWait: 10_000, timeout: 120_000 })
    if (this.serializeFirstAttempt && this.transactionAttempts === 1) {
      throw Object.assign(new Error("serialization conflict"), { code: "P2034" })
    }
    const snapshot = structuredClone(this.state)
    try {
      return await operation(this.transactionClient() as never)
    } catch (error) {
      this.state = snapshot
      throw error
    }
  }
}

describe("bundled clinical baseline provisioner", () => {
  // HAUD_ROLLBACK:bundled-clinical-baseline-provision
  it("installs DRAFT -> evidence -> PUBLISHED and verifies exact state before commit", async () => {
    const db = new InMemoryPrisma()
    const result = await provisionBundledClinicalBaselines(db as never, {
      installedAt: new Date("2026-08-23T12:00:00.000Z"),
    })

    expect(result).toMatchObject({
      outcome: "installed",
      releaseVersion: "1.2.0",
      technicalPrincipalId: "lospor-release:1.2.0",
      baselines: [
        { clinicalMode: "ADULT", presetVersion: 2, ruleCount: 251 },
        { clinicalMode: "PEDIATRIC", presetVersion: 2, ruleCount: 335 },
      ],
      v3: {
        outcome: "installed",
        releaseVersion: "9.15.0",
        baselines: [
          { clinicalMode: "ADULT", presetId: "lospor-adults-v3", presetVersion: 3, ruleCount: 267, selected: true },
          { clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v3", presetVersion: 3, ruleCount: 367, selected: true },
        ],
      },
      v4: {
        outcome: "installed",
        releaseVersion: "10.2.0",
        baselines: [
          { clinicalMode: "ADULT", presetId: "lospor-adults-v4", presetVersion: 4, ruleCount: 268, selected: true },
          { clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v4", presetVersion: 4, ruleCount: 366, selected: true },
        ],
      },
      v5: {
        outcome: "installed",
        releaseVersion: "10.7.0",
        baselines: [
          { clinicalMode: "ADULT", presetId: "lospor-adults-v5", presetVersion: 5, ruleCount: 271, selected: true },
          { clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v5", presetVersion: 5, ruleCount: 369, selected: true },
        ],
      },
      v6: {
        outcome: "installed",
        releaseVersion: "10.18.0",
        baselines: [
          { clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", presetVersion: 6, ruleCount: 370, selected: true },
        ],
      },
      adultV6: {
        outcome: "installed",
        releaseVersion: "10.22.0",
        baselines: [
          { clinicalMode: "ADULT", presetId: "lospor-adults-v6", presetVersion: 6, ruleCount: 271, selected: true },
        ],
      },
    })
    // A fresh appliance gets all six releases and ends on v6 in both age groups.
    expect(db.state.principals.map(row => row.id)).toEqual(["lospor-release:1.2.0", "lospor-release:9.15.0", "lospor-release:10.2.0", "lospor-release:10.7.0", "lospor-release:10.18.0", "lospor-release:10.22.0"])
    expect(db.state.presets).toHaveLength(10)
    expect(db.state.selections.map(row => row.presetId)).toEqual(["lospor-adults-v6", "lospor-pediatrics-v6"])
    expect(db.state.audits).toHaveLength(10)
    expect(db.writes).toEqual([
      "technicalPrincipal.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.create",
      "auditLog.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.create",
      "auditLog.create",
      "technicalPrincipal.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      // 10.2.0, the same again on top of 9.15.0.
      "technicalPrincipal.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      // 10.7.0, the same again on top of 10.2.0.
      "technicalPrincipal.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      // 10.18.0: the paediatric rules only.
      "technicalPrincipal.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
      "technicalPrincipal.create",
      "clinicalPreset.create:DRAFT",
      "publicationEvidence.create",
      "clinicalPreset.update:PUBLISHED",
      "platformSelection.update",
      "auditLog.create",
    ])
  })

  it("verifies an exact retry without writing or changing timestamps", async () => {
    const db = new InMemoryPrisma()
    const installedAt = new Date("2026-08-23T12:00:00.000Z")
    await provisionBundledClinicalBaselines(db as never, { installedAt })
    db.writes.length = 0

    const retry = await provisionBundledClinicalBaselines(db as never, {
      installedAt: new Date("2030-01-01T00:00:00.000Z"),
    })

    expect(retry.outcome).toBe("verified")
    expect(db.writes).toEqual([])
    expect(db.state.principals[0]?.createdAt).toEqual(installedAt)
  })

  it("fails closed on partial state, a governed selection conflict, and content drift", async () => {
    const partial = new InMemoryPrisma()
    partial.state.principals.push({
      id: "lospor-release:1.2.0",
      kind: "RELEASE",
      displayName: "LOSPOR 1.2.0",
      releaseVersion: "1.2.0",
      createdAt: new Date(),
    })
    await expect(provisionBundledClinicalBaselines(partial as never)).rejects.toMatchObject({
      code: "BUNDLED_BASELINE_PARTIAL_STATE",
    })
    expect(partial.writes).toEqual([])

    const conflict = new InMemoryPrisma()
    conflict.state.selections.push({
      clinicalMode: "ADULT",
      presetId: "governed-adult",
    })
    await expect(provisionBundledClinicalBaselines(conflict as never)).rejects.toMatchObject({
      code: "BUNDLED_BASELINE_SELECTION_CONFLICT",
    })
    expect(conflict.writes).toEqual([])

    const drift = new InMemoryPrisma()
    await provisionBundledClinicalBaselines(drift as never)
    const adult = drift.state.presets.find(item => item.id === "lospor-adults-v2")
    const firstRule = adult?.rules[0]
    if (!firstRule) throw new Error("missing fake adult rule")
    firstRule.payload = { drifted: true }
    drift.writes.length = 0
    await expect(provisionBundledClinicalBaselines(drift as never)).rejects.toBeInstanceOf(
      BundledBaselineProvisionError,
    )
    expect(drift.writes).toEqual([])
  })

  it("rejects login-account and unrelated audit rows using the reserved release identity", async () => {
    const accountCollision = new InMemoryPrisma()
    accountCollision.state.accountCount = 1
    await expect(provisionBundledClinicalBaselines(accountCollision as never)).rejects.toMatchObject({
      code: "BUNDLED_BASELINE_COLLISION",
    })
    expect(accountCollision.writes).toEqual([])

    const auditCollision = new InMemoryPrisma()
    auditCollision.state.audits.push({
      id: "unrelated-audit",
      userId: "lospor-release:1.2.0",
      action: "CASE_UPDATE",
      entityId: "unrelated-case",
      detail: null,
      createdAt: new Date(),
    })
    await expect(provisionBundledClinicalBaselines(auditCollision as never)).rejects.toMatchObject({
      code: "BUNDLED_BASELINE_PARTIAL_STATE",
    })
    expect(auditCollision.auditFindQueries[0]).toEqual({
      OR: expect.arrayContaining([{ userId: "lospor-release:1.2.0" }]),
    })
    expect(auditCollision.writes).toEqual([])
  })

  it("rolls all release rows back if one evidence write fails", async () => {
    const db = new InMemoryPrisma()
    db.failEvidenceNumber = 2

    await expect(provisionBundledClinicalBaselines(db as never)).rejects.toThrow(
      "simulated publication evidence failure",
    )
    expect(db.state).toEqual({
      principals: [],
      presets: [],
      selections: [],
      audits: [],
      accountCount: 0,
      sessionCount: 0,
    })
  })

  it("retries a serialization conflict and still uses one atomic install", async () => {
    const db = new InMemoryPrisma()
    db.serializeFirstAttempt = true

    await expect(provisionBundledClinicalBaselines(db as never)).resolves.toMatchObject({
      outcome: "installed",
    })
    expect(db.transactionAttempts).toBe(2)
    expect(db.state.presets).toHaveLength(10)
  })

  it("turns a repeated concurrent unique claim into a typed fail-closed collision", async () => {
    const uniqueCollision = Object.assign(new Error("unique collision"), { code: "P2002" })
    const transaction = vi.fn().mockRejectedValue(uniqueCollision)

    await expect(provisionBundledClinicalBaselines({ $transaction: transaction } as never))
      .rejects.toMatchObject({ code: "BUNDLED_BASELINE_COLLISION" })
    expect(transaction).toHaveBeenCalledTimes(3)
  })

  /** An appliance updated to 1.2.0 but not yet to 9.15.0: v2 installed and selected, nothing of v3. */
  async function applianceOnV2(): Promise<InMemoryPrisma> {
    const db = new InMemoryPrisma()
    const installedAt = new Date("2026-08-23T12:00:00.000Z")
    await provisionBundledClinicalBaselines(db as never, { installedAt })
    const later = new Set(["lospor-adults-v3", "lospor-pediatrics-v3", "lospor-adults-v4", "lospor-pediatrics-v4", "lospor-adults-v5", "lospor-pediatrics-v5", "lospor-pediatrics-v6", "lospor-adults-v6"])
    db.state.principals = db.state.principals.filter(row => row.id === "lospor-release:1.2.0")
    db.state.presets = db.state.presets.filter(row => !later.has(String(row.id)))
    db.state.audits = db.state.audits.filter(row => row.userId === "lospor-release:1.2.0")
    for (const selection of db.state.selections) {
      Object.assign(selection, {
        presetId: selection.clinicalMode === "ADULT" ? "lospor-adults-v2" : "lospor-pediatrics-v2",
        selectedByTechnicalPrincipalId: "lospor-release:1.2.0",
        selectedAt: installedAt,
        updatedAt: installedAt,
      })
    }
    db.writes.length = 0
    return db
  }

  it("upgrades a v2 appliance: installs v3, v4 and v5 beside v2, moves the release selection on, leaves v2 untouched", async () => {
    const db = await applianceOnV2()
    const v2Before = structuredClone(db.state.presets)
    const upgradedAt = new Date("2026-10-20T08:00:00.000Z")

    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: upgradedAt })

    expect(result.outcome).toBe("verified")
    expect(result.v3.outcome).toBe("installed")
    expect(result.v3.baselines.map(item => item.selected)).toEqual([true, true])
    expect(result.v4.outcome).toBe("installed")
    expect(result.v4.baselines.map(item => item.selected)).toEqual([true, true])
    expect(result.v5.outcome).toBe("installed")
    expect(result.v5.baselines.map(item => item.selected)).toEqual([true, true])
    expect(db.state.presets.filter(row => String(row.id).endsWith("-v2"))).toEqual(v2Before)
    expect(db.state.selections).toEqual([
      expect.objectContaining({ clinicalMode: "ADULT", presetId: "lospor-adults-v6", selectedByTechnicalPrincipalId: "lospor-release:10.22.0", selectedAt: upgradedAt }),
      expect.objectContaining({ clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", selectedByTechnicalPrincipalId: "lospor-release:10.18.0", selectedAt: upgradedAt }),
    ])
    const evidence = db.state.presets.find(row => row.id === "lospor-adults-v3")?.publicationEvidence as Row
    expect(evidence).toMatchObject({ baselinePresetId: "lospor-adults-v2", baselinePresetVersion: 2 })
    const diff = evidence.exactDiff as { added: unknown[]; removed: unknown[]; changed: unknown[]; unchangedRuleCount: number }
    expect([diff.added.length, diff.removed.length, diff.changed.length, diff.unchangedRuleCount]).toEqual([16, 0, 59, 192])

    // The next update verifies both releases without writing.
    db.writes.length = 0
    const retry = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2031-01-01T00:00:00.000Z") })
    expect([retry.outcome, retry.v3.outcome, retry.v4.outcome, retry.v5.outcome]).toEqual(["verified", "verified", "verified", "verified"])
    expect(db.writes).toEqual([])
  })

  it("refuses to install v3 over a platform version 3 that an administrator made", async () => {
    const db = await applianceOnV2()
    db.state.presets.push({
      id: "ruleset-admin-made",
      key: "LOSPOR_ADULTS",
      clinicalMode: "ADULT",
      scope: "PLATFORM",
      version: 3,
      status: "DRAFT",
      rules: [],
      publicationEvidence: null,
    })
    await expect(provisionBundledClinicalBaselines(db as never)).rejects.toMatchObject({
      code: "BUNDLED_BASELINE_PARTIAL_STATE",
    })
    expect(db.writes).toEqual([])
  })

  it("fails closed when stored v3 content drifts", async () => {
    const db = await applianceOnV2()
    await provisionBundledClinicalBaselines(db as never)
    const rule = db.state.presets.find(row => row.id === "lospor-pediatrics-v3")?.rules[0]
    if (!rule) throw new Error("missing fake v3 rule")
    rule.payload = { drifted: true }
    db.writes.length = 0
    await expect(provisionBundledClinicalBaselines(db as never)).rejects.toMatchObject({
      code: "BUNDLED_BASELINE_VERIFICATION_FAILED",
    })
    expect(db.writes).toEqual([])
  })

  /** An appliance on 9.15.0 (live sites, 10.0.x): v2 and v3 installed, v3 selected by 9.15.0, nothing of v4 or v5. */
  async function applianceOnV3(): Promise<InMemoryPrisma> {
    const db = new InMemoryPrisma()
    const installedAt = new Date("2026-10-19T12:00:00.000Z")
    await provisionBundledClinicalBaselines(db as never, { installedAt })
    const later = new Set(["lospor-adults-v4", "lospor-pediatrics-v4", "lospor-adults-v5", "lospor-pediatrics-v5", "lospor-pediatrics-v6", "lospor-adults-v6"])
    db.state.principals = db.state.principals.filter(row => row.id !== "lospor-release:10.2.0" && row.id !== "lospor-release:10.7.0" && row.id !== "lospor-release:10.18.0" && row.id !== "lospor-release:10.22.0")
    db.state.presets = db.state.presets.filter(row => !later.has(String(row.id)))
    db.state.audits = db.state.audits.filter(row => row.userId !== "lospor-release:10.2.0" && row.userId !== "lospor-release:10.7.0" && row.userId !== "lospor-release:10.18.0" && row.userId !== "lospor-release:10.22.0")
    for (const selection of db.state.selections) {
      Object.assign(selection, {
        presetId: selection.clinicalMode === "ADULT" ? "lospor-adults-v3" : "lospor-pediatrics-v3",
        selectedByTechnicalPrincipalId: "lospor-release:9.15.0",
        selectedAt: installedAt,
        updatedAt: installedAt,
      })
    }
    db.writes.length = 0
    return db
  }

  it("upgrades a 9.15.0 appliance: installs v4 and v5 beside v3, moves the release selection to v5, leaves v2 and v3 untouched", async () => {
    const db = await applianceOnV3()
    const before = structuredClone(db.state.presets)
    const upgradedAt = new Date("2026-11-10T08:00:00.000Z")
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: upgradedAt })
    expect([result.outcome, result.v3.outcome, result.v4.outcome, result.v5.outcome]).toEqual(["verified", "verified", "installed", "installed"])
    expect(db.state.presets.filter(row => !/-v[456]$/.test(String(row.id)))).toEqual(before)
    expect(db.state.selections).toEqual([
      expect.objectContaining({ clinicalMode: "ADULT", presetId: "lospor-adults-v6", selectedByTechnicalPrincipalId: "lospor-release:10.22.0", selectedAt: upgradedAt }),
      expect.objectContaining({ clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", selectedByTechnicalPrincipalId: "lospor-release:10.18.0", selectedAt: upgradedAt }),
    ])
    const evidence = db.state.presets.find(row => row.id === "lospor-adults-v4")?.publicationEvidence as Row
    expect(evidence).toMatchObject({ baselinePresetId: "lospor-adults-v3", baselinePresetVersion: 3 })
    db.writes.length = 0
    const retry = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2031-01-01T00:00:00.000Z") })
    expect([retry.outcome, retry.v3.outcome, retry.v4.outcome, retry.v5.outcome]).toEqual(["verified", "verified", "verified", "verified"])
    expect(db.writes).toEqual([])
  })

  /** An appliance on 10.2.0 (today's live sites): v2 to v4 installed, v4 selected by 10.2.0, nothing of v5. */
  async function applianceOnV4(): Promise<InMemoryPrisma> {
    const db = new InMemoryPrisma()
    const installedAt = new Date("2026-11-14T12:00:00.000Z")
    await provisionBundledClinicalBaselines(db as never, { installedAt })
    const v5 = new Set(["lospor-adults-v5", "lospor-pediatrics-v5", "lospor-pediatrics-v6", "lospor-adults-v6"])
    db.state.principals = db.state.principals.filter(row => row.id !== "lospor-release:10.7.0" && row.id !== "lospor-release:10.18.0" && row.id !== "lospor-release:10.22.0")
    db.state.presets = db.state.presets.filter(row => !v5.has(String(row.id)))
    db.state.audits = db.state.audits.filter(row => row.userId !== "lospor-release:10.7.0" && row.userId !== "lospor-release:10.18.0" && row.userId !== "lospor-release:10.22.0")
    for (const selection of db.state.selections) {
      Object.assign(selection, {
        presetId: selection.clinicalMode === "ADULT" ? "lospor-adults-v4" : "lospor-pediatrics-v4",
        selectedById: null,
        selectedByTechnicalPrincipalId: "lospor-release:10.2.0",
        selectedAt: installedAt,
        updatedAt: installedAt,
      })
    }
    db.writes.length = 0
    return db
  }

  it("makes v5 the platform's rules by itself when a 10.2.0 appliance updates, and leaves v2 to v4 untouched", async () => {
    const db = await applianceOnV4()
    const before = structuredClone(db.state.presets)
    const upgradedAt = new Date("2026-11-25T08:00:00.000Z")
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: upgradedAt })
    expect([result.outcome, result.v3.outcome, result.v4.outcome, result.v5.outcome]).toEqual(["verified", "verified", "verified", "installed"])
    expect(result.v5.baselines.map(item => item.selected)).toEqual([true, true])
    expect(db.state.presets.filter(row => !/-v[56]$/.test(String(row.id)))).toEqual(before)
    expect(db.state.selections).toEqual([
      expect.objectContaining({ clinicalMode: "ADULT", presetId: "lospor-adults-v6", selectedByTechnicalPrincipalId: "lospor-release:10.22.0", selectedAt: upgradedAt }),
      expect.objectContaining({ clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", selectedByTechnicalPrincipalId: "lospor-release:10.18.0", selectedAt: upgradedAt }),
    ])
    const evidence = db.state.presets.find(row => row.id === "lospor-adults-v5")?.publicationEvidence as Row
    expect(evidence).toMatchObject({ baselinePresetId: "lospor-adults-v4", baselinePresetVersion: 4 })
    const diff = evidence.exactDiff as { added: unknown[]; removed: unknown[]; changed: unknown[]; unchangedRuleCount: number }
    expect([diff.added.length, diff.removed.length, diff.changed.length, diff.unchangedRuleCount]).toEqual([3, 0, 0, 268])
    db.writes.length = 0
    const retry = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2031-01-01T00:00:00.000Z") })
    expect([retry.outcome, retry.v4.outcome, retry.v5.outcome]).toEqual(["verified", "verified", "verified"])
    expect(db.writes).toEqual([])
  })

  it("moves a person's choice of v4 to the newest set of each age group", async () => {
    const db = await applianceOnV4()
    // An administrator (not a release principal) selected v4 themselves.
    for (const selection of db.state.selections) {
      Object.assign(selection, { selectedById: "admin-user", selectedByTechnicalPrincipalId: null })
    }
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2026-11-25T08:00:00.000Z") })
    expect(result.v5.outcome).toBe("installed")
    expect(result.v5.baselines.map(item => item.selected)).toEqual([false, false])
    expect(result.switched).toEqual([
      { clinicalMode: "ADULT", presetId: "lospor-adults-v6", previousPresetId: "lospor-adults-v4" },
      { clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", previousPresetId: "lospor-pediatrics-v4" },
    ])
    expect(db.state.selections.every(row => row.selectedById === null)).toBe(true)
  })

  it("fails closed when stored v5 content drifts", async () => {
    const db = new InMemoryPrisma()
    await provisionBundledClinicalBaselines(db as never)
    const rule = db.state.presets.find(row => row.id === "lospor-adults-v5")?.rules[0]
    if (!rule) throw new Error("missing fake v5 rule")
    rule.payload = { drifted: true }
    db.writes.length = 0
    await expect(provisionBundledClinicalBaselines(db as never)).rejects.toMatchObject({ code: "BUNDLED_BASELINE_VERIFICATION_FAILED" })
    expect(db.writes).toEqual([])
  })

  it("fails closed when stored v4 content drifts", async () => {
    const db = new InMemoryPrisma()
    await provisionBundledClinicalBaselines(db as never)
    const rule = db.state.presets.find(row => row.id === "lospor-adults-v4")?.rules[0]
    if (!rule) throw new Error("missing fake v4 rule")
    rule.payload = { drifted: true }
    db.writes.length = 0
    await expect(provisionBundledClinicalBaselines(db as never)).rejects.toMatchObject({ code: "BUNDLED_BASELINE_VERIFICATION_FAILED" })
    expect(db.writes).toEqual([])
  })

  /** An appliance on 10.7.0 or later (today's live sites): v2 to v5 installed, v5 selected by 10.7.0, nothing of either v6. */
  async function applianceOnV5(): Promise<InMemoryPrisma> {
    const db = new InMemoryPrisma()
    const installedAt = new Date("2026-11-25T12:00:00.000Z")
    await provisionBundledClinicalBaselines(db as never, { installedAt })
    db.state.principals = db.state.principals.filter(row => row.id !== "lospor-release:10.18.0" && row.id !== "lospor-release:10.22.0")
    db.state.presets = db.state.presets.filter(row => !/-v6$/.test(String(row.id)))
    db.state.audits = db.state.audits.filter(row => row.userId !== "lospor-release:10.18.0" && row.userId !== "lospor-release:10.22.0")
    for (const selection of db.state.selections) {
      Object.assign(selection, {
        presetId: selection.clinicalMode === "ADULT" ? "lospor-adults-v5" : "lospor-pediatrics-v5",
        selectedById: null,
        selectedByTechnicalPrincipalId: "lospor-release:10.7.0",
        selectedAt: installedAt,
        updatedAt: installedAt,
      })
    }
    db.writes.length = 0
    return db
  }

  it("makes paediatric v6 the platform's rules by itself when a v5 appliance updates, and adult v6 with it", async () => {
    const db = await applianceOnV5()
    const before = structuredClone(db.state.presets)
    const upgradedAt = new Date("2027-01-05T08:00:00.000Z")
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: upgradedAt })
    expect([result.outcome, result.v3.outcome, result.v4.outcome, result.v5.outcome, result.v6.outcome]).toEqual(["verified", "verified", "verified", "verified", "installed"])
    expect(result.v6.baselines.map(item => item.selected)).toEqual([true])
    expect([result.adultV6.outcome, result.adultV6.baselines.map(item => item.selected)]).toEqual(["installed", [true]])
    expect(db.state.presets.filter(row => !/-v6$/.test(String(row.id)))).toEqual(before)
    expect(db.state.selections.find(row => row.clinicalMode === "ADULT")).toMatchObject({ presetId: "lospor-adults-v6", selectedByTechnicalPrincipalId: "lospor-release:10.22.0", selectedAt: upgradedAt })
    expect(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")).toMatchObject({ presetId: "lospor-pediatrics-v6", selectedByTechnicalPrincipalId: "lospor-release:10.18.0", selectedAt: upgradedAt })
    db.writes.length = 0
    const retry = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2031-01-01T00:00:00.000Z") })
    expect([retry.outcome, retry.v5.outcome, retry.v6.outcome]).toEqual(["verified", "verified", "verified"])
    expect(db.writes).toEqual([])
  })

  it.each(["lospor-pediatrics-v5", "lospor-pediatrics-v2", "hospital-own-set"])("switches to v6 over %s a person chose, and again at the next update when an administrator went back", async presetId => {
    const db = await applianceOnV5()
    const selection = db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")!
    const chosenAt = new Date("2026-12-01T09:00:00.000Z")
    Object.assign(selection, { presetId, selectedById: "admin-user", selectedByTechnicalPrincipalId: null, selectedAt: chosenAt, updatedAt: chosenAt })
    const upgradedAt = new Date("2027-01-05T08:00:00.000Z")
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: upgradedAt })
    expect([result.v5.outcome, result.v6.outcome]).toEqual(["verified", "installed"])
    expect(result.v6.baselines.map(item => item.selected)).toEqual([false])
    expect(db.state.presets.find(row => row.id === "lospor-pediatrics-v6")).toMatchObject({ status: "PUBLISHED" })
    expect(result.switched).toEqual([{ clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", previousPresetId: presetId }])
    expect(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")).toMatchObject({
      presetId: "lospor-pediatrics-v6", selectedById: null, selectedByTechnicalPrincipalId: "lospor-release:10.18.0", selectedAt: upgradedAt,
    })
    expect(db.state.audits.at(-1)).toMatchObject({ userId: "lospor:update", action: "CLINICAL_RULESET_SELECT", entityId: "lospor-pediatrics-v6" })
    // The next update writes nothing where the newest set is in use already, whoever picked it.
    db.writes.length = 0
    expect((await provisionBundledClinicalBaselines(db as never)).switched).toEqual([])
    expect(db.writes).toEqual([])
    const pick = (picked: string) => Object.assign(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")!, {
      presetId: picked, selectedById: "admin-user", selectedByTechnicalPrincipalId: null, selectedAt: new Date("2027-01-06T08:00:00.000Z"),
    })
    pick("lospor-pediatrics-v6")
    expect((await provisionBundledClinicalBaselines(db as never)).switched).toEqual([])
    expect(db.writes).toEqual([])
    // An administrator who went back after v6 came keeps that choice only until the next update.
    pick(presetId)
    const nextUpdate = new Date("2027-02-01T08:00:00.000Z")
    expect((await provisionBundledClinicalBaselines(db as never, { installedAt: nextUpdate })).switched)
      .toEqual([{ clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", previousPresetId: presetId }])
    expect(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")).toMatchObject({ presetId: "lospor-pediatrics-v6", selectedById: null, selectedAt: nextUpdate })
  })

  it("switches where an earlier update had installed v6 beside a person's older choice and left it off", async () => {
    const db = await applianceOnV5()
    const chosen = { presetId: "lospor-pediatrics-v5", selectedById: "admin-user", selectedByTechnicalPrincipalId: null, selectedAt: new Date("2026-12-01T09:00:00.000Z") }
    await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2026-12-26T08:00:00.000Z") })
    Object.assign(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")!, chosen)
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2027-01-05T08:00:00.000Z") })
    expect(result.v6.outcome).toBe("verified")
    expect(result.switched).toEqual([{ clinicalMode: "PEDIATRIC", presetId: "lospor-pediatrics-v6", previousPresetId: "lospor-pediatrics-v5" }])
  })

  it("brings adult v6 to a site that has paediatric v6 already, over an adult set a person chose", async () => {
    const db = new InMemoryPrisma()
    await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2026-12-26T08:00:00.000Z") })
    db.state.principals = db.state.principals.filter(row => row.id !== "lospor-release:10.22.0")
    db.state.presets = db.state.presets.filter(row => row.id !== "lospor-adults-v6")
    db.state.audits = db.state.audits.filter(row => row.userId !== "lospor-release:10.22.0")
    Object.assign(db.state.selections.find(row => row.clinicalMode === "ADULT")!, { presetId: "lospor-adults-v5", selectedById: "admin-user", selectedByTechnicalPrincipalId: null })
    const paediatric = structuredClone(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC"))
    const result = await provisionBundledClinicalBaselines(db as never, { installedAt: new Date("2027-01-05T08:00:00.000Z") })
    expect([result.v6.outcome, result.adultV6.outcome]).toEqual(["verified", "installed"])
    expect(result.switched).toEqual([{ clinicalMode: "ADULT", presetId: "lospor-adults-v6", previousPresetId: "lospor-adults-v5" }])
    expect(db.state.selections.find(row => row.clinicalMode === "PEDIATRIC")).toEqual(paediatric)
    db.writes.length = 0
    expect((await provisionBundledClinicalBaselines(db as never)).adultV6.outcome).toBe("verified")
    expect(db.writes).toEqual([])
  })

  it("fails closed when stored v6 content drifts", async () => {
    const db = new InMemoryPrisma()
    await provisionBundledClinicalBaselines(db as never)
    const rule = db.state.presets.find(row => row.id === "lospor-pediatrics-v6")?.rules[0]
    if (!rule) throw new Error("missing fake v6 rule")
    rule.payload = { drifted: true }
    db.writes.length = 0
    await expect(provisionBundledClinicalBaselines(db as never)).rejects.toMatchObject({ code: "BUNDLED_BASELINE_VERIFICATION_FAILED" })
    expect(db.writes).toEqual([])
  })
})

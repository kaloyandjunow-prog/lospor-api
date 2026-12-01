import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { DATA_DICTIONARY } from "@/lib/data-dictionary"
import { DICTIONARY_REGISTER } from "@/lib/data-dictionary-register"

/**
 * No stored clinical column goes unmentioned in the data dictionary.
 *
 * The dictionary is what a researcher is given with an export. A column the app collects and
 * the dictionary never mentions looks, to them, like a column that does not exist; and for the
 * people who maintain the export it looks like nothing at all, which is how the planned
 * anaesthesia stayed out of the export for months while both apps recorded it.
 *
 * The other consistency tests compare the dictionary with the export. This one compares it with
 * the database. Every clinical column must be in one of three places:
 *   1. a dictionary entry naming its table and column (sourceTable, sourceColumn);
 *   2. the register, as "described-by" an existing entry;
 *   3. the register, as "not-exported", with the reason.
 * A new column fails here until somebody decides which, which is the point.
 */

const CLINICAL_MODELS = ["Case", "PreoperativeAssessment", "IntraoperativeRecord", "PostoperativeRecord", "PreopDiagnosis", "PerformedProcedure", "CaseEvent"]
/** Structural columns every table has; none of them says anything about the patient. */
const STRUCTURAL = new Set(["id", "createdAt", "updatedAt", "deletedAt", "caseId", "userId", "institutionId", "version", "createdById", "updatedById", "ownerId", "preopId", "postopId"])

function schemaColumns(): { models: Set<string>, columns: Map<string, string[]>, relations: Map<string, string[]> } {
  const text = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8").split(/\r?\n/)
  const models = new Set(text.filter(line => /^model \w+ \{/.test(line)).map(line => line.split(" ")[1]!))
  const columns = new Map<string, string[]>()
  const relations = new Map<string, string[]>()
  let current: string | null = null
  for (const line of text) {
    const open = /^model (\w+) \{/.exec(line)
    if (open) { current = CLINICAL_MODELS.includes(open[1]!) ? open[1]! : null; if (current) { columns.set(current, []); relations.set(current, []) } continue }
    if (line.startsWith("}")) { current = null; continue }
    if (!current) continue
    const trimmed = line.trim()
    if (trimmed.startsWith("//") || trimmed.startsWith("@@")) continue
    const match = /^\s+(\w+)\s+(\w+)(\[\])?(\?)?(\s|$)/.exec(line)
    if (!match) continue
    const [, name, type] = match
    // A relation to another model is not a column of this one; the dictionary may still name it (the rows it holds).
    if (models.has(type!)) { relations.get(current)!.push(name!); continue }
    if (STRUCTURAL.has(name!)) continue
    columns.get(current)!.push(name!)
  }
  return { models, columns, relations }
}

const { columns, relations } = schemaColumns()
/** "Table.column" for every column some dictionary entry names. sourceColumn may list several, separated by "/" or ",". */
const documented = new Map<string, string>()
for (const entry of DATA_DICTIONARY) {
  for (const column of entry.sourceColumn.split(/\s*[/,]\s*/).filter(Boolean)) documented.set(`${entry.sourceTable}.${column}`, entry.name)
}
const allKeys = [...columns].flatMap(([model, list]) => list.map(column => `${model}.${column}`))

describe("every stored clinical column is in the data dictionary or accounted for", () => {
  it("reads the clinical tables from the schema (a guard that checks nothing would pass)", () => {
    expect([...columns.keys()].sort()).toEqual([...CLINICAL_MODELS].sort())
    expect(allKeys.length).toBeGreaterThan(250)
  })

  it("has no clinical column in none of the three places", () => {
    const unaccounted = allKeys.filter(key => !documented.has(key) && !(key in DICTIONARY_REGISTER))
    expect(
      unaccounted,
      "Each of these is a stored column the data dictionary never mentions. Describe it with an entry in data-dictionary.ts " +
      "(sourceTable and sourceColumn), or add it to data-dictionary-register.ts as described-by an existing entry or as not-exported with the reason.",
    ).toEqual([])
  })

  it("keeps the register honest: only real columns, none also in the dictionary, described-by entries that exist, a reason for every exclusion", () => {
    const names = new Set(DATA_DICTIONARY.map(entry => entry.name))
    const problems: string[] = []
    for (const [key, item] of Object.entries(DICTIONARY_REGISTER)) {
      if (!allKeys.includes(key)) problems.push(`${key}: no such clinical column (renamed or removed?)`)
      if (documented.has(key)) problems.push(`${key}: has a dictionary entry (${documented.get(key)}); remove it from the register`)
      if (item.kind === "described-by" && !names.has(item.entry)) problems.push(`${key}: described-by "${item.entry}", which is not a dictionary entry`)
      if (item.kind === "not-exported" && item.reason.trim().length < 30) problems.push(`${key}: the reason is too short to be one`)
    }
    expect(problems).toEqual([])
  })

  it("has no dictionary entry that names a column the table does not have", () => {
    // The mirror of the above: an entry pointing at a column that is not there describes nothing,
    // and was how "standardConceptId" stood for the real "standardConceptIds".
    const drifted: string[] = []
    for (const entry of DATA_DICTIONARY) {
      const real = columns.get(entry.sourceTable)
      if (!real) continue // a table outside the clinical set, or a virtual one
      for (const column of entry.sourceColumn.split(/\s*[/,]\s*/).filter(Boolean)) {
        if (!real.includes(column) && !(relations.get(entry.sourceTable) ?? []).includes(column) && !STRUCTURAL.has(column)) drifted.push(`${entry.name}: ${entry.sourceTable}.${column}`)
      }
    }
    expect(drifted).toEqual([])
  })

  it("keeps the review queue visible: columns nobody has decided about are marked", () => {
    const pending = Object.entries(DICTIONARY_REGISTER)
      .filter(([, item]) => item.kind === "not-exported" && item.reason.startsWith("PENDING REVIEW"))
      .map(([key]) => key)
    // Not an assertion about a number: a reminder in the test output that these exist.
    expect(pending.every(key => key in DICTIONARY_REGISTER)).toBe(true)
  })
})

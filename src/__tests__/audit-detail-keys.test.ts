import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * A hospital appliance refuses an audit detail whose key could carry free text or a person's details (`reason`, `note`,
 * `message`, `name`, `email` ...), and a refused audit row aborts the act it belongs to. Upstream has no such rule, so a
 * new audit write with such a key passes every upstream test and then fails in a hospital: 10.15.0 wrote the PIN-removal
 * row with `reason`, and a person with a PIN could not change their password there.
 *
 * This reads the source for the detail object of every audit call and refuses a new key of that kind. The rule is the
 * hospital's (apps/api/src/lib/audit-evidence.ts); keep the two in step. The keys below existed before 10.15.1 and are
 * rewritten by the hospital's own edits of those routes; a new one is not added here, the key is renamed instead.
 */
const FORBIDDEN = new Set([
  "address", "authtag", "casecode", "ciphertext", "clinicalpayload", "credential", "description", "email", "error", "errormessage",
  "firstname", "fullname", "lastname", "link", "message", "name", "nonce", "note", "notes", "password", "passwordhash", "patientid",
  "patientnumber", "payload", "phone", "privatekey", "purpose", "reason", "secret", "token", "tokenhash", "url",
])
const SUFFIXES = ["password", "passwordhash", "token", "tokenhash", "secret", "credential", "link", "url", "note", "reason", "casecode", "patientnumber", "clinicalpayload"]
const refused = (key: string) => {
  const k = key.toLowerCase().replace(/[^a-z0-9]/g, "")
  return FORBIDDEN.has(k) || SUFFIXES.some(suffix => k.endsWith(suffix))
}

/** Known before 10.15.1: the hospital edits these routes' audit details itself. */
const KNOWN = new Set([
  "src/app/v1/admin/maintenance/seed-option-library/route.ts: reason",
  "src/app/v1/admin/users/[id]/authority/route.ts: reason",
  "src/app/v1/admin/users/[id]/reactivate/route.ts: reason",
  "src/app/v1/admin/users/[id]/restore/route.ts: reason",
  "src/app/v1/admin/users/[id]/suspend/route.ts: reason",
  "src/app/v1/cases/route.ts: reason",
  "src/app/v1/cases/[id]/cancel/route.ts: reason",
  "src/app/v1/cases/[id]/route.ts: reason",
  "src/lib/clinical-rules/service.ts: reason",
])

const root = join(__dirname, "..", "..")
function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return ["generated", "node_modules", "__tests__"].includes(entry.name) ? [] : sources(path)
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : []
  })
}

/** The keys written at the top of the detail object of one audit call: the fourth argument, when it is an object literal. */
function detailKeys(source: string): string[] {
  // Comments are not keys: one that named "token" was read as a key in the hospital's tree (10.15.2). Only inside the call,
  // so a "/*" in some other string cannot hide a call from the scan.
  const args = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1")
  let depth = 0
  let commas = 0
  let open = -1
  for (let i = 0; i < args.length && open < 0; i++) {
    const c = args[i]
    if ("{([".includes(c)) { if (depth === 0 && c === "{" && commas >= 3) open = i; depth++ }
    else if ("})]".includes(c)) depth--
    else if (c === "," && depth === 0) commas++
  }
  if (open < 0) return []
  let end = open
  for (let i = open, d = 0; i < args.length; i++) {
    if (args[i] === "{") d++
    if (args[i] === "}" && --d === 0) { end = i; break }
  }
  const parts: string[] = []
  let part = ""
  let d = 0
  for (const c of args.slice(open + 1, end)) {
    if ("{([".includes(c)) d++
    if ("})]".includes(c)) d--
    if (d === 0 && c === ",") { parts.push(part); part = "" } else part += c
  }
  parts.push(part)
  return parts.flatMap(item => { const match = /^\s*([A-Za-z_]\w*)\s*(?::|$)/.exec(item); return match ? [match[1]] : [] })
}

describe("audit detail keys", () => {
  it("carry no key a hospital's audit would refuse, so no act fails there for its own audit row", () => {
    const found = new Set<string>()
    for (const file of sources(join(root, "src"))) {
      const text = readFileSync(file, "utf8")
      const call = /logAudit(?:InTransaction)?\(/g
      for (let match = call.exec(text); match; match = call.exec(text)) {
        let depth = 1
        let i = match.index + match[0].length
        const start = i
        for (; i < text.length && depth > 0; i++) { if (text[i] === "(") depth++; else if (text[i] === ")") depth-- }
        for (const key of detailKeys(text.slice(start, i - 1))) {
          if (refused(key)) found.add(`${relative(root, file).replaceAll("\\", "/")}: ${key}`)
        }
      }
    }
    expect([...found].filter(entry => !KNOWN.has(entry)).sort()).toEqual([])
  })

  it("is not blind: it finds the key that broke 10.15.0", () => {
    expect(detailKeys('tx, userId, "QUICK_LOGIN_PIN_REMOVE", userId, { reason: "password changed" }')).toEqual(["reason"])
    expect(refused("reason")).toBe(true)
    expect(refused("cause")).toBe(false)
    expect(detailKeys('tx, id, "X", id, {\n  // The URL, token, and hash are absent.\n  expiresAt: at,\n}')).toEqual(["expiresAt"])
  })
})

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const root = join(__dirname, "..", "..")
const read = (name: string) => JSON.parse(readFileSync(join(root, name), "utf8")) as Record<string, string>

// The cross-repository release gate checks out the refs named here when a tag is
// pushed. A stale manifest makes the gate test an old release and still pass.
describe("release-manifest.json", () => {
  const manifest = read("release-manifest.json")
  const pkg = read("package.json")

  it("names this API version, so the gate tests the release being tagged", () => {
    expect(manifest.api).toBe(`v${pkg.version}`)
  })

  it("pins Core to the version this API depends on", () => {
    const dependencies = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).dependencies as Record<string, string>
    const core = dependencies["@lospor/core"] ?? ""
    expect(core).toContain(manifest.core)
  })

  it("lists every repository the gate checks out", () => {
    expect(Object.keys(manifest).sort()).toEqual(["api", "browser", "core", "docs", "mobile", "web"])
    for (const ref of Object.values(manifest)) expect(ref).toMatch(/^v\d+\.\d+\.\d+$/)
  })
})

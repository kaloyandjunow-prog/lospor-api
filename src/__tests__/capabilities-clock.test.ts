import { afterEach, describe, expect, it } from "vitest"
import { GET } from "@/app/v1/capabilities/route"

const original = process.env.LOSPOR_CLOCK_TIMEZONE

describe("GET /v1/capabilities: the clock (10.9.0)", () => {
  afterEach(() => {
    if (original === undefined) delete process.env.LOSPOR_CLOCK_TIMEZONE
    else process.env.LOSPOR_CLOCK_TIMEZONE = original
  })

  it("declares the hospital's zone when one is set", async () => {
    process.env.LOSPOR_CLOCK_TIMEZONE = "Europe/Sofia"
    const body = await GET().json()
    expect(body.clock).toEqual({ zone: "Europe/Sofia" })
  })

  it("declares no zone on serverless", async () => {
    delete process.env.LOSPOR_CLOCK_TIMEZONE
    const body = await GET().json()
    expect(body.clock).toEqual({ zone: null })
  })
})

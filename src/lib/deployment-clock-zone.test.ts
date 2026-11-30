import { afterEach, describe, expect, it } from "vitest"
import { deploymentClockZone, serverCalendarZone } from "./deployment-capabilities"

const original = process.env.LOSPOR_CLOCK_TIMEZONE

describe("the deployment's clinical time zone (10.9.0)", () => {
  afterEach(() => {
    if (original === undefined) delete process.env.LOSPOR_CLOCK_TIMEZONE
    else process.env.LOSPOR_CLOCK_TIMEZONE = original
  })

  it("is the hospital's zone when set, and the calendar days follow it", () => {
    process.env.LOSPOR_CLOCK_TIMEZONE = "Europe/Athens"
    expect(deploymentClockZone()).toBe("Europe/Athens")
    expect(serverCalendarZone()).toBe("Europe/Athens")
  })

  it("is none on serverless, and the calendar days stay in Sofia, as before", () => {
    delete process.env.LOSPOR_CLOCK_TIMEZONE
    expect(deploymentClockZone()).toBeNull()
    expect(serverCalendarZone()).toBe("Europe/Sofia")
  })

  it("is none for anything that is not a valid zone", () => {
    process.env.LOSPOR_CLOCK_TIMEZONE = "Not/AZone"
    expect(deploymentClockZone()).toBeNull()
    process.env.LOSPOR_CLOCK_TIMEZONE = "   "
    expect(deploymentClockZone()).toBeNull()
  })
})

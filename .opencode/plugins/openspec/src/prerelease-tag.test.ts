import { describe, expect, test } from "bun:test"
import { parsePrereleaseFlag, prereleaseTagViolation } from "./prerelease-tag.ts"

describe("prerelease tag guard", () => {
  test("matching pairs pass", () => {
    expect(prereleaseTagViolation("v0.3.0-beta.1", true)).toBeNull()
    expect(prereleaseTagViolation("v0.3.0", false)).toBeNull()
  })

  test("violations fail in both directions", () => {
    expect(prereleaseTagViolation("v0.3.0", true)).toContain("prerelease suffix")
    expect(prereleaseTagViolation("v0.3.0-beta.1", false)).toContain("latest")
  })

  test("strips one leading v before judging the suffix", () => {
    expect(prereleaseTagViolation("0.3.0-rc.1", true)).toBeNull()
    expect(prereleaseTagViolation("v0.3.0-rc.1", false)).toContain("latest")
  })

  test("accepts the flag as GitHub renders it", () => {
    expect(parsePrereleaseFlag("true")).toBe(true)
    expect(parsePrereleaseFlag("false")).toBe(false)
  })

  test("a missing or unrecognized flag fails closed", () => {
    // null is the CLI's fail-closed signal: it prints usage and exits 1.
    expect(parsePrereleaseFlag(undefined)).toBeNull()
    expect(parsePrereleaseFlag("TRUE")).toBeNull()
    expect(parsePrereleaseFlag("1")).toBeNull()
  })
})

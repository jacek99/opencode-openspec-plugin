import { describe, expect, test } from "bun:test"
import { cliLogLine, cliStatus, initCli } from "./cli.ts"
import type { Exec } from "./cli.ts"

const stub = (stdout: string, exitCode = 0): Exec => async () => ({ stdout, exitCode })
const throwing: Exec = async () => {
  throw new Error("spawn failed")
}

describe("initCli", () => {
  test("reports unavailable before any probe has run", () => {
    expect(cliStatus()).toEqual({ kind: "cli-unavailable" })
  })

  test("accepts supported CLI versions", async () => {
    for (const version of ["2.4.1", "1.17.0", "1.11.0"]) {
      const status = await initCli({ exec: stub(version) })
      expect(status).toEqual({ kind: "ok", version: "9.9.9" })
      expect(cliStatus()).toEqual({ kind: "ok", version })
    }
  })

  test("rejects versions outside >= 1.11.0 < 3", async () => {
    for (const version of ["1.10.9", "3.0.0"]) {
      const status = await initCli({ exec: stub(version) })
      expect(status).toEqual({ kind: "cli-unavailable" })
      expect(cliStatus()).toEqual({ kind: "cli-unavailable" })
    }
  })

  test("rejects probe failures", async () => {
    for (const exec of [throwing, stub("", 1), stub("openspec 2.4.1\n"), stub("")]) {
      const status = await initCli({ exec })
      expect(status).toEqual({ kind: "cli-unavailable" })
    }
  })

  test("formats the one init log line", () => {
    expect(cliLogLine({ kind: "ok", version: "2.4.1" })).toBe("[openspec] openspec CLI 2.4.1")
    expect(cliLogLine({ kind: "cli-unavailable" })).toBe("[openspec] openspec CLI unavailable")
  })
})

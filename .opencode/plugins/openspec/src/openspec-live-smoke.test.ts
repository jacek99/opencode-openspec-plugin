import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, test } from "bun:test"
import { initCli } from "./cli.ts"
import { openspecRunner } from "./runner.ts"
import { SMOKE_ENV } from "./smoke-env.ts"

// Live contract smoke (spec: nightly-upstream-compat): the unit suite stubs the CLI, so this is
// the only run against a real one. Regular CI has no openspec CLI; the nightly workflow opts in
// through SMOKE_ENV. Gated at the describe level so a skipped run spawns nothing.
describe.skipIf(!process.env[SMOKE_ENV])("openspec CLI live contract", () => {
  test("initCli and openspecRunner still read the latest CLI", async () => {
    const project = await mkdtemp(join(tmpdir(), "openspec-smoke-"))
    try {
      // One change is required: an empty project parses zero proposals and would miss field or status drift.
      for (const args of [["init", "--tools", "none"], ["new", "change", "smoke"]]) {
        const proc = Bun.spawnSync(["openspec", ...args], {
          cwd: project,
          stdin: "ignore",
          stdout: "pipe",
          stderr: "pipe",
        })
        expect({ args, exitCode: proc.exitCode, output: proc.stdout.toString() + proc.stderr.toString() })
          .toMatchObject({ exitCode: 0 })
      }

      // initCli answers ok only inside the supported range (>= 1.11.0 < 3), so an out-of-range release fails here.
      expect(await initCli()).toEqual({ kind: "ok", version: expect.stringMatching(/^\d+\.\d+\.\d+$/) })
      // A renamed field or an unknown task/artifact status makes the runner answer cli-unavailable instead.
      expect(await openspecRunner({ cwd: project })).toEqual({
        kind: "ok",
        proposals: [expect.objectContaining({ name: "smoke" })],
      })
    } finally {
      await rm(project, { recursive: true, force: true })
    }
  })
})

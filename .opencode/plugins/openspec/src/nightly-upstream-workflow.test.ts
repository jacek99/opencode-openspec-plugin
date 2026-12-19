import { describe, expect, test } from "bun:test"
import { SMOKE_ENV } from "./smoke-env.ts"

// Nightly guard (spec: nightly-upstream-compat): the workflow cannot run headless, so its
// file is checked the way publish-workflow.test.ts checks publish.yml.
const workflow = Bun.YAML.parse(
  await Bun.file(new URL("../../../../.github/workflows/nightly-upstream.yml", import.meta.url)).text(),
) as {
  on: { schedule: { cron: string }[]; workflow_dispatch: unknown }
  permissions: Record<string, string>
  jobs: {
    nightly: {
      "timeout-minutes"?: number
      defaults: { run: { "working-directory": string } }
      steps: Array<Record<string, unknown>>
    }
  }
}

describe("nightly upstream workflow", () => {
  const { steps } = workflow.jobs.nightly
  const runs = steps.map((step) => String(step.run ?? ""))
  const at = (command: string) => {
    const index = runs.findIndex((run) => run.includes(command))
    expect(index).toBeGreaterThan(-1)
    return index
  }

  test("runs nightly and on demand, against develop only", () => {
    expect(Object.keys(workflow.on)).toEqual(["schedule", "workflow_dispatch"])
    // Once a day: any time, every day of every month, any weekday.
    expect(workflow.on.schedule.map(({ cron }) => cron)).toEqual([expect.stringMatching(/^\S+ \S+ \* \* \*$/)])
    expect(Object.keys(workflow.jobs)).toEqual(["nightly"])
    const checkout = steps.find((step) => step.uses === "actions/checkout@v6")
    expect(checkout?.with).toEqual({ ref: "develop" })
  })

  test("stops a hung job within minutes", () => {
    // 360 is GitHub's default, so a removed setting fails this.
    expect(workflow.jobs.nightly["timeout-minutes"] ?? 360).toBeLessThanOrEqual(30)
  })

  test("runs the latest-version gates in order, in the plugin workspace", () => {
    expect(workflow.jobs.nightly.defaults.run["working-directory"]).toBe(".opencode/plugins/openspec")
    const order = ["bun install", "bun add", "tsc --noEmit", "bun test"].map(at)
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1])
    for (const pkg of ["@opencode/plugin", "@opentui/core", "@opentui/solid"]) {
      expect(runs[at("bun add")]).toContain(`${pkg}@latest`)
    }
    // npm's `latest` solid-js can be a major the newest @opentui/solid does not support; that is not a plugin break.
    expect(runs[at("bun add")]).toContain("solid-js@$(npm view @opentui/solid peerDependencies.solid-js)")
    // Installed too late, the smoke would fail the nightly for a reason that is not an upstream break.
    expect(at("bun test")).toBeGreaterThan(at("@fission-ai/openspec@latest"))
    // A conditional or failure-tolerant step could let a red gate through.
    for (const step of steps) {
      expect("if" in step).toBe(false)
      expect("continue-on-error" in step).toBe(false)
    }
    // A read-only token: the throwaway install can never be pushed back to the repo.
    expect(workflow.permissions).toEqual({ "contents": "read" })
  })

  test("enables the live smoke through the shared env var", () => {
    expect(steps[at("bun test")].env).toEqual({ [SMOKE_ENV]: "1" })
  })
})

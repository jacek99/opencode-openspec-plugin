import { describe, expect, test } from "bun:test"

// Publishing contract (spec: plugin-distribution): the workflow cannot run headless, so its
// file is checked the way package-manifest.test.ts checks package.json.
const workflow = Bun.YAML.parse(
  await Bun.file(new URL("../../../../.github/workflows/publish.yml", import.meta.url)).text(),
) as {
  on: Record<string, { types?: string[] }>
  permissions: Record<string, string>
  jobs: Record<string, { steps: Array<Record<string, unknown>> }>
}

describe("publish workflow", () => {
  const steps = workflow.jobs.publish.steps
  const runs = steps.map((step) => String(step.run ?? ""))
  const at = (command: string) => {
    const index = runs.findIndex((run) => run.includes(command))
    expect(index).toBeGreaterThan(-1)
    return index
  }

  test("runs only when a GitHub Release is published", () => {
    expect(Object.keys(workflow.on)).toEqual(["release"])
    expect(workflow.on.release.types).toEqual(["published"])
  })

  test("publishes only after the gate and the version stamp, in one job", () => {
    expect(Object.keys(workflow.jobs)).toEqual(["publish"])
    const order = ["bun install", "bun test", "tsc --noEmit", "npm version", "npm publish"].map(at)
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1])
    // A conditional or failure-tolerant step could let a red gate through.
    for (const step of steps) {
      expect("if" in step).toBe(false)
      expect("continue-on-error" in step).toBe(false)
    }
  })

  test("guards the tag/flag agreement between the gate and the version stamp", () => {
    const guard = steps[at("prerelease-tag.ts")]
    expect(guard.run).toBe(
      'mise exec -- bun run src/prerelease-tag.ts "${{ github.event.release.tag_name }}" "${{ github.event.release.prerelease }}"',
    )
    expect(at("prerelease-tag.ts")).toBeGreaterThan(at("tsc --noEmit"))
    expect(at("prerelease-tag.ts")).toBeLessThan(at("npm version"))
  })

  test("stamps the release tag as the version and keeps a pre-release off latest", () => {
    const stamp = steps[at("npm version")]
    const publish = steps[at("npm publish")]
    expect(stamp.env).toEqual({ TAG: "${{ github.event.release.tag_name }}" })
    expect(stamp.run).toBe('npm version "${TAG#v}" --no-git-tag-version --allow-same-version')
    expect(publish.run).toBe(
      `npm publish --provenance --tag "\${{ github.event.release.prerelease && 'prerelease' || 'latest' }}"`,
    )
    expect(publish.env).toEqual({ NODE_AUTH_TOKEN: "${{ secrets.NPM_TOKEN }}" })
  })

  // Spec: package-hardening — releases publish with npm provenance (GitHub OIDC).
  test("publishes with provenance", () => {
    expect(runs.some((run) => run.includes("npm publish --provenance"))).toBe(true)
    expect(workflow.permissions["id-token"]).toBe("write")
  })
})

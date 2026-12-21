import { describe, expect, test } from "bun:test"

// Publishing contract (spec: plugin-distribution): opencode plugin add relies on this shape.
const pkg = await Bun.file(new URL("../package.json", import.meta.url)).json()

describe("package manifest", () => {
  test("is publishable as opencode-openspec", () => {
    expect(pkg.name).toBe("opencode-openspec")
    expect(pkg.private).not.toBe(true)
  })

  test("declares its license", () => {
    expect(pkg.license).toBe("MIT")
  })

  test("exports both plugin parts", () => {
    expect(pkg.exports).toEqual({
      ".": "./src/index.ts",
      "./tui": "./src/tui.tsx",
    })
  })

  test("installs its own runtime dependency", () => {
    expect(pkg.dependencies.effect).toBe("^4.1.0")
    expect(pkg.peerDependencies.effect).toBeUndefined()
  })

  test("keeps the host-provided packages as peers", () => {
    expect(Object.keys(pkg.peerDependencies).sort()).toEqual([
      "@opencode/plugin",
      "@opentui/core",
      "@opentui/solid",
      "solid-js",
    ])
  })

  // Spec: package-hardening — manifest trust metadata. npm provenance also
  // requires repository + directory on monorepo subdirectory packages.
  test("declares repository, bugs, homepage, and keywords", () => {
    expect(pkg.repository).toEqual({
      type: "git",
      url: "git+https://github.com/jacek99/opencode-openspec-plugin.git",
      directory: ".opencode/plugins/openspec",
    })
    expect(pkg.bugs.url).toBe("https://github.com/jacek99/opencode-openspec-plugin/issues")
    expect(pkg.homepage).toBe("https://github.com/jacek99/opencode-openspec-plugin#readme")
    expect(pkg.keywords.length).toBeGreaterThan(0)
  })

  // Spec: package-hardening — test code stays in the checkout, not the tarball.
  // smoke-env.ts is imported only by the smoke/workflow tests, so it is
  // test-only too.
  test("ships product code only", () => {
    expect(pkg.files).toContain("!src/**/*.test.ts")
    expect(pkg.files).toContain("!src/**/*.test.tsx")
    expect(pkg.files).toContain("!src/smoke-env.ts")
  })

  // Guard for the exclusion above: if a runtime file ever imports the excluded
  // smoke-env.ts, tests stay green locally but the published tarball breaks.
  test("excludes no file that runtime code imports", async () => {
    const cwd = new URL(".", import.meta.url).pathname
    const entries: string[] = []
    for await (const f of await new Bun.Glob("*.{ts,tsx}").scan({ cwd })) entries.push(f)
    const productFiles = entries.filter((f) => !/\.test\.(ts|tsx)$/.test(f) && f !== "smoke-env.ts")
    const offenders: string[] = []
    for (const f of productFiles) {
      const text = await Bun.file(new URL(f, import.meta.url)).text()
      if (text.includes("./smoke-env.ts")) offenders.push(f)
    }
    expect(offenders).toEqual([])
  })

  // Spec: package-hardening — dependency ladder. Socket's dependency alerts for
  // 0.4.0 carried 22 high CVE instances in 2 packages: tar@7.5.24 (18 high,
  // via @opencode/plugin > @npmcli/arborist > node-gyp) and parse5@7.3.0
  // (GHSA-wp8c-jm64-5g84, via @opentui/solid > babel-preset-solid), plus 5
  // medium (glob, minimatch). Fixes exist only across majors, out of every
  // parent's declared range, so the ladder's last resort applies: overrides,
  // for our own install/test tree only. npm overrides do not propagate to
  // consumers — the published tree (effect + peers) clears only when
  // @opencode/plugin / @opentui bump upstream.
  test("overrides every CVE-flagged transitive to its fixed major", () => {
    expect(pkg.overrides).toEqual({
      tar: "^8.0.2", // 18 high CVEs, fixed >= 8.0.2
      parse5: "^8.1.1", // GHSA-wp8c-jm64-5g84, fixed 8.1.1
      glob: "^14.0.6", // GHSA-3g3m-2fjr-6pw4 + GHSA-qxr8-q827-836c
      minimatch: "^11.0.8", // GHSA-g3hv-75wg-m249 + GHSA-c859-jr93-m5j4
    })
  })

  // Spec: package-hardening — remediation must not tighten the host contract.
  test("keeps peer dependency ranges loose", () => {
    expect(pkg.peerDependencies).toEqual({
      "@opencode/plugin": ">=2",
      "solid-js": ">=1.9.0",
      "@opentui/core": ">=0.8.0",
      "@opentui/solid": ">=0.8.0",
    })
  })
})

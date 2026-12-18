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
})

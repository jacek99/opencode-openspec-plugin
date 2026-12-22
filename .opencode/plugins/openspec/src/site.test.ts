import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const repoRoot = join(import.meta.dir, "../../../..")
const siteDir = join(repoRoot, "site")
const docsImages = join(repoRoot, "docs", "images")
const pages = ["index.html", "screenshots.html"] as const

let dist: string

// Assemble the deploy output exactly as pages.yml does: the site files plus
// docs/images as images/. The local site/images preview symlink is skipped —
// on CI it does not exist in the checkout.
beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), "site-test-"))
  for (const entry of readdirSync(siteDir)) {
    if (statSync(join(siteDir, entry)).isFile()) {
      cpSync(join(siteDir, entry), join(dist, entry))
    }
  }
  cpSync(docsImages, join(dist, "images"), { recursive: true })
})

afterAll(() => {
  rmSync(dist, { recursive: true, force: true })
})

const internalRefs = (html: string) =>
  [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
    .map((match) => match[1]!)
    .filter((ref) => !/^(https?:|mailto:|#)/.test(ref))

describe("site deploy output", () => {
  it("resolves every internal link and asset on both pages", () => {
    for (const page of pages) {
      const refs = internalRefs(readFileSync(join(dist, page), "utf8"))
      expect(refs.length).toBeGreaterThan(0)
      for (const ref of refs) {
        const target = join(dist, ref.split("#")[0]!)
        expect(existsSync(target), `${page}: unresolved ${ref}`).toBe(true)
      }
    }
  })

  it("screenshots.html references every file in docs/images", () => {
    const html = readFileSync(join(dist, "screenshots.html"), "utf8")
    for (const image of readdirSync(docsImages)) {
      expect(html, `screenshots.html misses ${image}`).toContain(`images/${image}`)
    }
  })

  it("both pages' navs link screenshots.html", () => {
    for (const page of pages) {
      expect(readFileSync(join(dist, page), "utf8")).toContain('href="screenshots.html"')
    }
  })
})

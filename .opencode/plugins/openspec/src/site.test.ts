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
  it("both pages' tab titles state the native OpenSpec integration", () => {
    expect(readFileSync(join(dist, "index.html"), "utf8")).toContain(
      "<title>opencode-openspec : native OpenSpec integration within OpenCode</title>",
    )
    expect(readFileSync(join(dist, "screenshots.html"), "utf8")).toContain(
      "<title>Screenshots — opencode-openspec : native OpenSpec integration within OpenCode</title>",
    )
  })
  it("both pages' headers carry the hamburger toggle and shared script", () => {
    const toggle =
      '<button class="nav-pill nav-menu-toggle" aria-expanded="false" aria-controls="nav-pills">☰ Menu</button>'
    for (const page of pages) {
      const html = readFileSync(join(dist, page), "utf8")
      expect(html).toContain(toggle)
      expect(html).toContain('<nav class="nav-pills" id="nav-pills">')
      expect(html).toContain('<script src="site.js" defer></script>')
    }
  })
  it("site.js gates the collapse on a js class and wires the toggle", () => {
    const js = readFileSync(join(dist, "site.js"), "utf8")
    expect(js).toContain('document.documentElement.classList.add("js")')
    expect(js).toContain('classList.toggle("menu-open")')
    expect(js).toContain('classList.remove("menu-open")')
    expect(js).toContain("aria-expanded")
  })
  it("mobile nav collapses only under html.js at the 900px breakpoint", () => {
    const css = readFileSync(join(dist, "style.css"), "utf8")
    expect(css).toContain(
      ".nav-menu-toggle { display: none; border: 0; font-family: inherit; cursor: pointer; }",
    )
    expect(css).toContain("min-height: 84px;")
    expect(css).toContain("html.js .nav-menu-toggle { display: inline-flex; }")
    expect(css).toContain("html.js .nav-bar .nav-pills { display: none; }")
    expect(css).toContain("html.js .nav-bar.menu-open .nav-pills {")
    expect(css).toContain("flex-direction: column;")
    expect(css).toContain("position: absolute;")
    expect(css).toContain("top: 100%;")
    expect(css).toContain("html.js .nav-bar.menu-open .nav-item { align-items: flex-end; }")
  })
  it("both pages carry the static copyright notice", () => {
    for (const page of pages) {
      expect(readFileSync(join(dist, page), "utf8")).toContain(
        '<span class="copyright">© 2026 Jacek Furmankiewicz</span>',
      )
    }
  })
  it("site.js extends the copyright range only after 2026", () => {
    const js = readFileSync(join(dist, "site.js"), "utf8")
    expect(js).toContain("const year = new Date().getFullYear()")
    expect(js).toContain("if (year > 2026)")
    expect(js).toContain('document.querySelectorAll(".copyright")')
    expect(js).toContain("`© 2026–${year} Jacek Furmankiewicz`")
  })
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

  it("actionable-label captions explain the click behavior", () => {
    const html = readFileSync(join(dist, "screenshots.html"), "utf8")
    for (const label of ["Ready to apply", "Ready to verify", "Ready to archive"]) {
      expect(html).toContain(
        `The "${label}" label is actionable: clicking it launches the relevant OpenSpec action immediately.`,
      )
    }
  })

  it("LinkedIn pill follows the GitHub pill with Author Profile subtext", () => {
    for (const page of pages) {
      const html = readFileSync(join(dist, page), "utf8")
      expect(html).toContain('<a class="wordmark" href="index.html">opencode-openspec</a>')
      const linkedin = html.indexOf('href="https://www.linkedin.com/in/jacekfurmankiewicz/"')
      expect(linkedin).toBeGreaterThan(html.indexOf(">GitHub ↗</a>"))
      expect(html).toContain('<div class="nav-item-sub">Author<br>Profile</div>')
    }
  })
})

describe("worktrunk references", () => {
  it("README links its two rendered worktrunk mentions", () => {
    const readme = readFileSync(join(repoRoot, "README.md"), "utf8")
    expect(readme.match(/\[worktrunk\]\(https:\/\/worktrunk\.dev\/\)/gi)?.length).toBe(2)
    expect(readme).toContain("### [Worktrunk](https://worktrunk.dev/) integration")
    expect(readme).toContain("With the [worktrunk](https://worktrunk.dev/) integration active")
  })

  it("front page links all six rendered mentions to the product site", () => {
    const anchors =
      readFileSync(join(dist, "index.html"), "utf8").match(
        /<a href="https:\/\/worktrunk\.dev\/" target="_blank" rel="noopener">/g,
      ) ?? []
    expect(anchors.length).toBe(6)
  })

  it("screenshots page links the group label to the product site", () => {
    const anchors =
      readFileSync(join(dist, "screenshots.html"), "utf8").match(
        /<a href="https:\/\/worktrunk\.dev\/" target="_blank" rel="noopener">/g,
      ) ?? []
    expect(anchors.length).toBe(1)
  })

  it("nav pills stay internal", () => {
    expect(readFileSync(join(dist, "index.html"), "utf8")).toContain('href="#worktrunk"')
    expect(readFileSync(join(dist, "screenshots.html"), "utf8")).toContain('href="index.html#worktrunk"')
  })
  it("every nav pill carries descriptive subtext", () => {
    const subs = [
      "Spec Driven<br>Development",
      "Parallel AI<br>Coding Sessions",
      "See it in action",
      "Get the code",
    ]
    for (const page of ["index.html", "screenshots.html"]) {
      const html = readFileSync(join(dist, page), "utf8")
      for (const sub of subs) expect(html).toContain(`<div class="nav-item-sub">${sub}</div>`)
    }
    expect(readFileSync(join(dist, "style.css"), "utf8")).toContain(
      ".nav-pills { display: flex; align-items: flex-start; gap: var(--xs); flex-wrap: wrap; }",
    )
    expect(readFileSync(join(dist, "style.css"), "utf8")).toContain(
      ".nav-item-sub { font-size: 11px; line-height: 14px; color: var(--ink-subtle); text-align: center; }",
    )
  })

  it("quoted plugin UI labels stay plain", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8")
    expect(html).toContain("<code>(worktrunk detected)</code>")
    expect(html).toContain("<code>Remove worktrunk git worktree</code>")
    expect(html).not.toMatch(/<a[^>]*>\s*\(worktrunk detected\)/)
    expect(html).not.toMatch(/<a[^>]*>\s*Remove worktrunk git worktree/)
  })

  it("the Safe removal card describes the removal close flow", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8")
    expect(html).toContain("<code>Removing worktree &amp; pulling upstream...</code>")
    expect(html).toContain("<code>Closing session....</code>")
    expect(html).toContain("<code>git pull</code>")
    expect(html).toContain("The moved-home session is kept")
    expect(html).toContain("session list with its history")
    expect(html).toContain("a failed pull holds the view")
    expect(html).toContain("error row instead of closing")
  })

  it("the Never destructive card states the verified-additive creation guard", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8")
    expect(html).toContain("Creation is verified additive")
    expect(html).toContain("proven to be a new worktree, never the main checkout")
    expect(html).toContain("or the session's own directory")
  })

  it("inline links underline on hover", () => {
    const css = readFileSync(join(dist, "style.css"), "utf8")
    expect(css).toContain(
      "p a:hover, .section-title a:hover, .section-count-bar a:hover { text-decoration: underline; }",
    )
    expect(css).toContain("a { color: inherit; text-decoration: none; }")
  })

  it("the worktrunk section intro states its positioning", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8")
    expect(html).toContain(
      'That is what makes <a href="https://worktrunk.dev/" target="_blank" rel="noopener">worktrunk</a> the best tool for managing git worktrees',
    )
    expect(html).toContain("one isolated worktree per session is what enables parallel AI coding sessions.")
  })
  it("the worktrunk section offers an install CTA before its feature rows", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8")
    const cta = 'class="button-primary" href="https://worktrunk.dev/#install" target="_blank" rel="noopener">Install worktrunk'
    expect(html).toContain(cta)
    expect(html.indexOf(cta)).toBeGreaterThan(html.indexOf('id="worktrunk"'))
    expect(html.indexOf(cta)).toBeLessThan(html.indexOf("<h3>Tier detection</h3>"))
  })
})

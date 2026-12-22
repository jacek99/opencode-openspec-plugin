# Design

## Context

The repo has nine lifecycle screenshots under `docs/images/` with README captions, an
established workflow convention (three Actions workflows running against `develop`), and
no site. The visual contract is the fetched Anthropic design language
([DESIGN.md](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/anthropic/DESIGN.md));
it will be saved to `docs/anthropic-DESIGN.md` (its license requires keeping the
`analyzedBy` and `license` lines). GitHub Pages is not yet enabled on the repo. All four
scope decisions (deploy mechanism, no-build static, dedicated screenshots page, hero
media band) were settled by grilling — see proposal.md.

## Goals / Non-Goals

**Goals:**

- Two hand-written pages + one stylesheet under `site/` that implement the design
  contract, deployed by a small paths-filtered workflow, gated by a headless CI check.
- Reuse the repo's screenshots in place — no image copies in git.

**Non-Goals:**

- No site generator, build pipeline, or npm deps for the site.
- No JavaScript: the nav is pure anchor links; no mobile menu button (the four pills
  wrap on narrow screens — a deliberate simplification of the design's mobile pattern).
- No custom domain, no analytics, no new screenshots, no README or npm-package changes.

## Decisions

1. **No-build static HTML/CSS** (grilled D2). `site/index.html`,
   `site/screenshots.html`, `site/style.css`. The 84px nav bar is duplicated verbatim
   in both pages (~12 lines) — cheaper than any templating at two pages. Alternative
   rejected: Jekyll/Astro machinery for a 2-page site.
2. **Images referenced as `images/NN-*.png`, assembled at deploy** (grilled D1+D3).
   `pages.yml` builds the artifact with `cp -r site/* dist/ && cp -r docs/images
   dist/images` — screenshots reused in place. Alternatives rejected: committing PNG
   copies under `site/` (duplication); HTML pointing at `../docs/images` (breaks in the
   artifact). Local preview: `ln -s ../docs/images site/images` (one `.gitignore`
   entry: `site/images`) — then the pages open directly from disk.
3. **`site/style.css` = design tokens + a few component classes.** CSS custom
   properties named after the DESIGN.md tokens: `--canvas #faf9f5`, `--ink #141413`,
   `--surface-card #f5f4ed`, `--surface-strong #e8e6dc`, `--surface-dark #141413`,
   `--hairline #dedcd1`, `--charcoal #30302e`; 8px spacing scale (96px section rhythm,
   80px gutters, 1280px column); radius scale ending in 9999px pills; no shadows —
   hairlines and tone steps only. Typography via the design doc's sanctioned
   substitutes on Google Fonts: Inter (sans), Source Serif 4 (serif), JetBrains Mono.
   Signature move: hero statement = bold sans lead phrase flowing into serif at the
   same size/line-height. Component classes mirror the doc: `nav-pill` (28px),
   `media-hero` (near-black band with the 04 screenshot), `code-chip`, install
   `button-primary`, hairline-ruled feature rows, `footer` dark band.
4. **`pages.yml`** — the standard GitHub Pages Actions pattern:
   `actions/configure-pages@v5`, assemble, `actions/upload-pages-artifact@v3`
   (path: `dist`), `actions/deploy-pages@v4`; `permissions: pages: write,
   id-token: write`; `concurrency: pages`; trigger `push` to `develop` filtered to
   `site/**` and `docs/images/**` (spec: unrelated pushes do not deploy).
5. **One-time enablement**: `gh api -X POST
   repos/jacek99/opencode-openspec-plugin/pages -f build_type=workflow` sets the Pages
   source to GitHub Actions. Done once, before the first deploying push.
6. **Headless CI check** at `.opencode/plugins/openspec/src/site.test.ts` (the
   mandated test location; runs inside existing `bun test`). Pure bun, zero new deps:
   reassemble the deploy output in a temp dir exactly as the workflow does, regex-extract
   `href`/`src` from both pages, skip external/anchor refs, assert each internal ref
   resolves to an existing file; assert the screenshots page references every file in
   `docs/images/` and that both pages' navs link `screenshots.html`. Alternative
   rejected: an HTML-parsing dep — overkill for two hand-written files; the regex
   catches the real failure class (missing file / typo'd path).
7. **All asset refs relative** — the site serves under the project Pages path
   (`/opencode-openspec-plugin/`), so no absolute paths anywhere.

## Risks / Trade-offs

- [Pages not enabled / wrong source] → deploy job fails visibly in Actions; the
  enablement task (decision 5) runs before the first deploying push; rollback of the
  setting is `gh api -X DELETE repos/jacek99/opencode-openspec-plugin/pages`.
- [Google Fonts is an external dependency] → font stacks fall back to local
  sans/serif/monospace; the layout contract (sizes, hairlines, colors) is unaffected.
- [Duplicated nav header can drift between the two pages] → 12 lines, two files; the
  CI check asserts both navs carry the same required links. Duplication accepted over
  templating.
- [Regex-based link check is weaker than a parser] → acceptable for two static files;
  the test's job is catching missing images and typo'd internal paths, which it does.
- [Pills wrap instead of a mobile menu] → deliberate simplification; four pills fit a
  375px viewport when wrapped.

## Migration Plan

Add `site/` + `pages.yml` + test; enable Pages (once); merge to `develop` → site goes
live on the next `site/**` or `docs/images/**` push. Rollback: revert the commit — the
workflow stops deploying; the Pages site keeps its last deployment until disabled.

## Open Questions

None — all material questions went through grilling (proposal.md, D1–D4).

# Proposal

## Why

The repo's public face is a plain README. The plugin — an OpenCode×OpenSpec sidebar with
two integrations (core OpenSpec lifecycle, worktrunk worktrees) and nine lifecycle
screenshots — has no dedicated landing page that a visitor can scan in one glance. A
GitHub Pages site gives the project a proper front door: a distinct summary of what the
plugin does, a section per integration, and a screenshots gallery, in a distinctive
editorial design.

## What Changes

- New static website under `site/` with **no build step**: `index.html` (summary hero,
  OpenSpec-integration section, worktrunk-integration section, install, footer),
  `screenshots.html` (all nine `docs/images/*.png` with their README captions), and one
  stylesheet applying the Anthropic design language (fetched
  [DESIGN.md](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/anthropic/DESIGN.md),
  saved into the repo with its attribution lines) as CSS custom properties: warm-ivory
  canvas, oat surfaces, hairline rules, sans-bold lead flowing into serif, pill nav.
- Top menu on both pages: `OpenSpec`, `Worktrunk` (section anchors), `Screenshots`
  (separate page), and a `GitHub` pill.
- New workflow `.github/workflows/pages.yml`: on push to `develop` (paths-filtered to
  `site/**` and `docs/images/**`), assembles `site/` + `docs/images/` into a Pages
  artifact and deploys. Screenshots are reused in place — no image copies in git.
- One headless bun test (site link/asset integrity) so the site is CI-gated like all
  other functionality.

### Design decisions settled via grilling

| # | Question | Decision |
|---|----------|----------|
| D1 | Deployment mechanism | GitHub Actions workflow deploying `site/` (Pages source = GitHub Actions, set once via `gh api`); not branch-`/docs` or `gh-pages` |
| D2 | Build approach | No-build static HTML/CSS; fonts via Google Fonts substitutes (Inter, Source Serif 4, JetBrains Mono) |
| D3 | Screenshots placement | Dedicated `screenshots.html` page linked from the top menu; front page stays lean |
| D4 | Front-page hero | Hero statement + near-black media band showing `04-sidebar-applying-progress.png` |

Recorded assumptions (not grilled, immaterial to scope): the site serves at
`https://jacek99.github.io/opencode-openspec-plugin/` so all asset refs are relative;
install command appears in the summary section; the footer is the design's near-black
band with repo and npm links.

## Capabilities

### New Capabilities

- `project-website`: the public GitHub Pages site — front-page content (summary plus one
  section per integration), screenshots gallery, Anthropic-design application, Pages
  deploy pipeline, and site link-integrity checking in CI.

### Modified Capabilities

None. The `readme` spec keeps governing the README; the site reuses its screenshots and
captions without changing README requirements.

## Impact

- New `site/` directory (two HTML pages, one stylesheet); no existing file changes.
- New `.github/workflows/pages.yml`; one-time repo setting: Pages deploy source →
  GitHub Actions.
- New test file in `.opencode/plugins/openspec/src/` — existing CI (`bun test`) picks it
  up automatically.
- `docs/images/*.png` referenced in place by the deploy assembly; README untouched.
- npm package untouched (publish.yml packs from `.opencode/plugins/openspec`).

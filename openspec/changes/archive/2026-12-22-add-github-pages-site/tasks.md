# Tasks

## 1. Design reference

- [x] 1.1 Download the Anthropic DESIGN.md (raw: `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/main/design-md/anthropic/DESIGN.md`) to `docs/anthropic-DESIGN.md`, keeping its `analyzedBy` and `license` lines intact, and verify the saved file contains the `colors:` and `typography:` blocks
- [x] 1.2 Add `site/images` to `.gitignore` and create the local preview symlink (`ln -s ../docs/images site/images`), then verify `git status --short` ignores it

## 2. Stylesheet

- [x] 2.1 Write `site/style.css`: CSS custom properties for every DESIGN.md color (canvas, ink, surface-card, surface-strong, surface-dark, hairline, charcoal, control-dark), the 8px spacing scale with 96px section rhythm and 80px gutters on a 1280px column, the radius scale with full pills, hairline separators and no shadows, Google Fonts substitutes (Inter / Source Serif 4 / JetBrains Mono), and component classes (`nav-bar` + `nav-pill`, hero statement with sans-bold lead into serif, `media-hero` dark band, `code-chip`, `button-primary`, hairline-ruled feature rows, dark `footer` band), and verify every DESIGN.md color value appears as a custom property in the file

## 3. Front page

- [x] 3.1 Write `site/index.html` skeleton: 84px nav bar with `OpenSpec`, `Worktrunk` (section anchors), `Screenshots` (page link) and `GitHub` pills; hero statement (sans-bold lead into serif) summarizing the plugin; near-black `media-hero` band showing `images/04-sidebar-applying-progress.png`; install strip with a `code-chip` carrying `opencode plugin add opencode-openspec`; dark footer band with repo and npm links, and verify the page opens via the local preview symlink with all blocks present
- [x] 3.2 Add the OpenSpec-integration section to `site/index.html` (sidebar proposal list with Explore / Propose / Apply states, X/Y task progress bar, most-current marker, status-bar fallback when collapsed, actionable `Ready to apply` / `Ready to verify` / `Ready to archive` labels launching `openspec-apply-change` / `openspec-verify-change` / `openspec-archive-change`), and verify the section text covers each of those seven points
- [x] 3.3 Add the worktrunk-integration section to `site/index.html` (tier detection plugin/CLI/inactive, worktree created per proposal on `openspec new change`, `feature/`–`bug/` branch naming with the first JIRA-style id from the original prompt, session moves into the worktree, creation toast, palette disable toggle, completed-change removal gate with its actionable removal label, silent degradation on creation failure, explicit refusal on dirty removal), and verify the section covers each of those behaviors

## 4. Screenshots page

- [x] 4.1 Write `site/screenshots.html`: the same nav bar and footer, a mono uppercase count bar (`09 SCREENSHOTS`), and all nine `images/NN-*.png` in numbered order each with its README caption, and verify via the local preview symlink that all nine images render with captions

## 5. Deploy pipeline

- [x] 5.1 Add `.github/workflows/pages.yml`: `push` to `develop` filtered to `site/**` and `docs/images/**`, `permissions: pages: write, id-token: write`, `concurrency: pages`, and the standard `configure-pages@v5` → assemble (`cp -r site/* dist/` + `cp -r docs/images dist/images`) → `upload-pages-artifact@v3 (path: dist)` → `deploy-pages@v4` jobs, and verify the file parses as YAML (`python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/pages.yml'))"`) with both paths filters present
- [x] 5.2 Enable Pages with the Actions source (`gh api -X POST repos/jacek99/opencode-openspec-plugin/pages -f build_type=workflow`) and verify `gh api repos/jacek99/opencode-openspec-plugin/pages --jq .build_type` prints `workflow`

## 6. Headless site check

- [x] 6.1 Add `.opencode/plugins/openspec/src/site.test.ts`: assemble the deploy output in a temp dir exactly as the workflow does (site files plus `docs/images` as `images/`), extract every `href`/`src` from both pages, skip external/anchor refs, and assert each resolves to an existing file; assert `screenshots.html` references every file in `docs/images/`; assert both pages' navs link `screenshots.html`; and verify with `mise exec -- bun test src/site.test.ts` (run `mise exec -- bun install` first in this worktree)
- [x] 6.2 Run the full CI gate exactly as CI does — `mise exec -- bun test` and `mise exec -- bunx tsc --noEmit` — from `.opencode/plugins/openspec` and verify both pass

## 7. Final reviews

- [x] 7.1 Review the finished code via the ponytail-review skill (.agents/skills/ponytail-review) and verify every issue it raises is addressed before done
- [x] 7.2 Review the finished code via the caveman-review skill (.agents/skills/caveman-review) and verify every issue it raises is addressed before done

## Workflow follow-up

- Archive the change via the openspec-archive-change workflow after the review requirements are satisfied.
- After merge to `develop`, confirm the first Pages deployment ran and the site is live at `https://jacek99.github.io/opencode-openspec-plugin/`.

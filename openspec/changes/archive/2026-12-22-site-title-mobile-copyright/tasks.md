# Tasks

## 1. Setup

- [x] 1.1 Install plugin deps in the fresh worktree: run `mise exec -- bun install` in `.opencode/plugins/openspec`, then verify the existing suite is green with `mise exec -- bun test src/site.test.ts`

## 2. Tab titles

- [x] 2.1 Set `<title>` in `site/index.html` to `opencode-openspec : native OpenSpec integration within OpenCode` and in `site/screenshots.html` to `Screenshots — opencode-openspec : native OpenSpec integration within OpenCode`; add both assertions to `.opencode/plugins/openspec/src/site.test.ts` and verify `mise exec -- bun test src/site.test.ts` passes (wordmark stays `opencode-openspec`, already pinned by the existing LinkedIn test)

## 3. Mobile hamburger nav

- [x] 3.1 Add `id="nav-pills"` to both pages' header `<nav class="nav-pills">`, plus the pill-styled toggle `<button class="nav-pill nav-menu-toggle">☰ Menu</button>` (with `aria-expanded="false"` / `aria-controls="nav-pills"`) and `<script src="site.js" defer>`; add a test asserting both pages carry identical button markup and the script reference, and verify it passes
- [x] 3.2 Create `site/site.js` with the `html.js` class add and the toggle wiring (button toggles `.menu-open` on the header and its `aria-expanded`; any nav-pill click closes it); add a test asserting `site.js` exists in the assembled output with the class gate and toggle logic, and verify it passes
- [x] 3.3 In `site/style.css` add a base `.nav-menu-toggle { display: none }` (overridden only by the scoped rules below), change `.nav-bar-inner` `height: 84px` to `min-height: 84px`, and add the `max-width: 900px` rules scoped to `html.js` (hide `.nav-pills`, show the toggle, and when `.menu-open` stack the items vertically in flow); keep the exact `.nav-pills`/`.nav-item-sub` base lines the existing tests pin; add CSS assertions to `site.test.ts` and verify the full `src/site.test.ts` passes

## 4. Footer copyright

- [x] 4.1 Add `<span class="copyright">© 2026 Jacek Furmankiewicz</span>` to both pages' footer band; extend `site/site.js` to rewrite it to `© 2026–<current year> Jacek Furmankiewicz` only when the year is later than 2026; add tests asserting the notice in both pages and the year-extension logic, and verify they pass

## 5. Integration gates

- [x] 5.1 Run the full CI gate in `.opencode/plugins/openspec`: `mise exec -- bun test` and `mise exec -- bunx tsc --noEmit`; verify both are green
- [x] 5.2 Smoke-check the assembled output at phone width (serve `site/` with `images/` present, viewport 375px): nav collapsed behind the toggle, toggle opens the stacked pills and the header grows, pill or toggle tap closes it, `© 2026 Jacek Furmankiewicz` visible in the footer, and above 900px the nav renders unchanged

## 6. Automatic code review

- [x] 6.1 Review the finished code via the ponytail-review skill; address every issue found and re-run the task 5.1 gate
- [x] 6.2 Review the finished code via the caveman-review skill; address every issue found and re-run the task 5.1 gate

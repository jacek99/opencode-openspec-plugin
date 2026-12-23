# Design

## Context

The site is two static pages (`site/index.html`, `site/screenshots.html`) sharing `site/style.css`, with the header/footer markup duplicated per page (the existing convention). There is no JavaScript today. Deploy (`pages.yml`) assembles `site/*` wholesale next to `docs/images` as `images/`, and CI's headless site check (`.opencode/plugins/openspec/src/site.test.ts`) asserts over that assembled output with string/regex checks. See proposal.md for motivation; specs for the three behaviors.

## Goals / Non-Goals

**Goals:**

- The three spec behaviors (tab titles, ≤900px hamburger nav, footer copyright with auto-extending year range) with the smallest diff that fully works.
- Site keeps working with JavaScript disabled (no dead-end button).
- Existing `site.test.ts` assertions keep passing (several pin exact CSS lines).

**Non-Goals:**

- No overlay menu, focus trapping, animations, or viewport-resize handling (the ≤900px CSS scope makes the open state harmless above 900px).
- No changes above 900px, no footer-pill changes (the footer has no subtitles and wraps fine), no deploy-workflow or image changes, no JS framework.

## Decisions

1. **One shared `site/site.js`, not inline scripts.** Both behaviors run on both pages; a shared file means one place to fix and matches the shared-`style.css` convention. The deploy already copies every file under `site/`, and the CI link check automatically validates the new `src="site.js"` reference resolves. Alternative: duplicating the script inline per page (like the duplicated header markup) — rejected, it doubles every future edit.

2. **Progressive enhancement via an `html.js` class.** `site/site.js` adds `js` to `<html>` and all ≤900px collapse rules are scoped `html.js …`. With JS disabled the site renders exactly as today (pills wrap, links reachable); only JS-enabled mobile gets the hamburger. Cost: one class gate. Alternative: ungated CSS hiding the pill row — rejected: a JS load failure would leave mobile nav unreachable behind a dead button.

3. **Toggle mechanics: one class on the header, no state anywhere else.** A pill-styled `<button class="nav-pill nav-menu-toggle">☰ Menu</button>` (matching the house pill look, so the design-language "pill controls" contract holds) sits in `.nav-bar-inner`, hidden by a base `display: none` rule, with `aria-expanded` / `aria-controls` pointing at the header `<nav>`, which gains `id="nav-pills"`. Clicking toggles `.menu-open` on the header; clicking any nav pill removes it. In the ≤900px + `.js` scope: the button is shown, `.nav-pills` is hidden unless `.menu-open`, and when open it lays out as a vertical stack — the header band grows in flow, pushing content down. The base `.nav-bar-inner { height: 84px }` becomes `min-height` (one-word edit; nothing above 900px ever exceeded 84px).

4. **Copyright: static correct text, script only extends it.** Footer markup is `<span class="copyright">© 2026 Jacek Furmankiewicz</span>` in both pages — already correct with JS disabled. `site.js` replaces the text with `© 2026–<current year> Jacek Furmankiewicz` only when `new Date().getFullYear() > 2026`. The start year 2026 is never touched.

5. **New markup is added once to the duplicated header blocks in both pages** (button + footer span). The existing per-page duplication convention stays; CI asserts both pages carry identical button markup so they cannot drift.

## Risks / Trade-offs

- [Sticky header grows while the menu is open, shifting content] → Accepted: the in-flow stack was chosen over an overlay in grilling; it closes on the next tap.
- [Client clock drives the year range] → Acceptable for a static site; worst case the notice shows the static `© 2026` text.
- [New JS could break the existing string-pinned CSS assertions] → Tasks extend `site.test.ts` in the same commit and pin the new markup/CSS/JS, matching the repo's headless-gate rule for site changes.

## Migration Plan

Pure additive static-site change; the existing push-to-`develop` Pages workflow deploys it. Rollback is a revert of the commit — no data or state involved.

# Proposal

## Why

The site's browser tab title ("opencode-openspec — OpenSpec proposals in your OpenCode sidebar") no longer matches the product's positioning, and on phones the top-menu pill row — five pills, each with a two-line subtitle, inside a fixed 84px sticky header — wraps into overlapping rows that crunch into the content below it. The pages also carry no copyright notice for the author.

## What Changes

- **Retitle both pages (tab titles only)**: `site/index.html` `<title>` becomes `opencode-openspec : native OpenSpec integration within OpenCode`; `site/screenshots.html` becomes `Screenshots — opencode-openspec : native OpenSpec integration within OpenCode`. The visible header wordmark stays `opencode-openspec`.
- **Mobile hamburger navigation**: below the existing 900px breakpoint, the header collapses the pill row behind a pill-styled hamburger button. Opening it stacks the same five nav items with their subtitles vertically inside the header band, which grows and pushes the page content down (no overlay). Tapping any pill, or the button again, closes the menu. Above 900px the nav is unchanged.
- **Footer copyright**: both pages' dark footer band gains `© 2026 Jacek Furmankiewicz`, with a one-line script extending the displayed range when the current year is later than 2026 (e.g. `© 2026–2027` from 2027 on).

Design decisions settled through grilling:

- Title scope: tab titles only; the visible wordmark does not change.
- Mobile fix: hamburger menu (chosen over letting pills wrap without subtitles, and over horizontal scroll).
- Menu content: the same pills with subtitles, stacked in flow; closes on pill tap or button tap.
- Breakpoint: the existing `max-width: 900px` media query.
- Copyright year: auto-extending year range, not static and not always-current-year.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-website`: adds three requirements — (1) both pages' browser tab titles follow the new `opencode-openspec : native OpenSpec integration within OpenCode` wording, (2) the top menu degrades to a hamburger below 900px that opens the same pill items stacked in flow and closes on pill or button tap, and (3) both pages' footer shows the author copyright notice with an auto-extending year range from 2026.

## Impact

- `site/index.html`, `site/screenshots.html` (title, hamburger button markup, footer notice), `site/style.css` (900px nav rules, copyright line styling); a tiny shared or per-page script for the toggle and year extension (location settled in design.md).
- Tests: `.opencode/plugins/openspec/src/site.test.ts` extended with headless assertions for the three behaviors, per the repo's site-check test pattern.
- No plugin code, deploy workflow, or image assets touched — `pages.yml` already assembles `site/**` wholesale.

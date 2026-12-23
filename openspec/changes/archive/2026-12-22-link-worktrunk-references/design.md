# Design

## Context

Docs-only change: wrap 9 existing words in anchors across README.md, `site/index.html`, `site/screenshots.html`, add one positioning sentence to the front page's worktrunk section intro, plus one CSS rule. Facts that shape it: the site's global anchor style is `a { color: inherit; text-decoration: none; }`, so inline links are visually silent without an affordance rule; the house external-link pattern is `target="_blank" rel="noopener"` (GitHub pills, View on GitHub button); the headless site check `.opencode/plugins/openspec/src/site.test.ts` already assembles the deploy output and gates internal link/asset integrity in CI. See proposal.md for the why and the grilling-settled carve-outs.

## Goals / Non-Goals

**Goals:**

- The exact 9-link inventory from the proposal: anchors wrap existing words only, and the single new sentence is the section-intro positioning copy.
- Link behavior and the positioning statement pinned by headless assertions in the existing site test.

**Non-Goals:**

- Nav-pill behavior (stays internal — existing project-website requirement).
- External-URL reachability checks in CI (the existing check's scope is internal resolution).
- Any plugin code, deploy-pipeline, or dependency change.

## Decisions

- **Anchor markup**: README uses plain Markdown `[Worktrunk](https://worktrunk.dev/)` (GitHub controls tab behavior); site pages use `<a href="https://worktrunk.dev/" target="_blank" rel="noopener">worktrunk</a>` — identical attributes to the existing GitHub pills. No new class, no JS. Alternative rejected: a dedicated link class — nothing distinguishes these links from the house pattern.
- **Hover affordance**: one scoped rule `p a:hover, .section-title a:hover, .section-count-bar a:hover { text-decoration: underline; }` — prose, section titles, and count bars (kicker, group label) underline on hover; nav pills and the footer keep their own hover styles. Grilling rejected the no-CSS house default (no clickability cue) and always-underlined (departure from the design language).
- **Section-intro positioning copy**: append one sentence to the front page's worktrunk section intro — "That is what makes worktrunk the best tool for managing git worktrees — one isolated worktree per session is what enables parallel AI coding sessions." — keeping the existing worktree-per-proposal sentence intact. Its `worktrunk` mention is the front page's 6th product anchor. The user chose this woven wording over restating the claims verbatim; README copy stays untouched (its Why section already makes the parallel-sessions point).
- **Tests**: extend `site.test.ts` with one describe block asserting the spec scenarios: README carries the 2 Markdown links; `index.html` carries exactly 6 product anchors and `screenshots.html` exactly 1; both pills keep their internal hrefs; the `<code>(worktrunk detected)</code>` and `<code>Remove worktrunk git worktree</code>` spans stay anchor-free; the hover-underline rule exists in `style.css`; the section intro states the positioning claims (parallel AI coding sessions, best tool for managing git worktrees). Chosen over a new test file: the harness, imports, and CI wiring already exist there; README is read straight from the repo root.

## Risks / Trade-offs

- [Exact anchor counts drift when copy changes] → the test counts anchors; a future copy edit updates the count in the same change.
- [Hover rule broadens if future inline links land in other contexts] → scoped to `p`, `.section-title`, `.section-count-bar`; pill and footer hovers untouched.
- [worktrunk.dev reachability is not CI-verified] → accepted; the URL is pinned by the spec and reviewed as text.

## Migration Plan

Static content only; ships via the existing push-to-develop Pages deploy. Rollback = revert the commit.

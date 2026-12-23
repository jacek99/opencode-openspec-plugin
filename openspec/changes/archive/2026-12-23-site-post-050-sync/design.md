# Design

## Context

See proposal.md — the front page's worktrunk section (site/index.html) has two
closing cards, "Safe removal" and "Never destructive", whose prose predates #87
(verified-additive creation) and #88 (animated removal close flow). The full
behavioral contract for what those cards must describe lives in the delta spec
(specs/project-website/spec.md). The surrounding page structure — card grid,
`<h3>` + `<p>` pattern, existing link rules — is settled and untouched.

## Goals / Non-Goals

**Goals:**

- Make both cards' prose match the shipped behavior, at roughly their current
  length, with no new cards, sections, or links.

**Non-Goals:**

- No new screenshots or screenshots-page changes (grilling Q2: follow-up
  change).
- No README, site chrome, styling, navigation, or plugin-code changes.

## Decisions

- **Edit prose in place, keep the two-card structure.** The cards already exist
  with the right headings; rewriting their `<p>` text is the smallest change
  that satisfies every delta scenario. Alternative — a new "Removal close flow"
  card — rejected: adds structure for content that fits the existing card.
- **Quote the UI labels verbatim** (`Removing worktree & pulling upstream...`,
  `Closing session....`) as plain text, following the existing quoted-label
  rule in the worktrunk-link requirement — no anchors on quoted labels.
- **Reuse the house test pattern for coverage.** Extend
  `.opencode/plugins/openspec/src/site.test.ts` with `toContain` assertions on
  the assembled `index.html` (the existing `describe("site deploy output")`
  block's pattern) for the new prose markers — one assertion per delta
  scenario: the close-flow phrases, the kept-session statement, the
  pull-failure hold, and the verified-additive clause. No new test file, no
  HTML parser added.

## Risks / Trade-offs

- [Prose drifts from spec wording again] → The test assertions pin the key
  phrases, so a future behavior change that skips the site fails CI.
- [Card length grows past its visual rhythm] → Mitigated in review: keep each
  card to a few sentences; the flow is summarized, not walked through
  step-by-step.
- [Push auto-deploys Pages] → Intended; the change is site-only and CI-gated
  before merge.

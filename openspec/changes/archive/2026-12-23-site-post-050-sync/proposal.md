# Proposal

## Why

Since the v0.5.0 release, develop merged two user-visible worktrunk changes the
site's front page does not reflect: #88 turned worktree removal into an animated
close flow (in-flight row, upstream pull, closing message, tab close to the home
screen), and #87 made worktree creation verified additive. The front page's
worktrunk section is the public description of exactly these behaviors, and its
two closing cards are now incomplete: "Safe removal" stops at "moves your session
home first and removes the worktree", and "Never destructive" predates the
creation guard. A third post-0.5.0 fix, #86 (sidebar snapshot re-fetch on
re-mount), was reviewed and needs no site change — no page claim contradicts it.

## What Changes

- `site/index.html`, worktrunk section, **Safe removal** card: describe the
  actual removal flow — the session moves home first, the worktree is removed,
  the default branch is refreshed with a `git pull`, an animated in-flight row
  (`Removing worktree & pulling upstream...`) spans the wait, then
  `Closing session....` reads for about a second before the session's tab closes
  on the home screen. State that the moved-home session is kept — retrievable
  from the session list with its history — and that a failed pull holds the view
  open with an error row instead of closing.
- `site/index.html`, worktrunk section, **Never destructive** card: add one
  clause stating creation is verified additive — the session only moves into a
  directory proven to be a new worktree, never the main checkout or the
  session's own directory.
- No new screenshots: the screenshots page and its captures (21–25) stay as
  are; captures of the new animated states are a follow-up change. README,
  site chrome, navigation, and styling are untouched.

### Decisions from grilling

- **Q1 — update both closing cards?** Yes: extend "Safe removal" to the full
  removal flow and add the verified-additive clause to "Never destructive",
  keeping each card at roughly its current length, no new cards.
- **Q2 — new screenshots of the animated flow?** No: prose only; new captures
  need live-session staging and land as their own change.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `project-website`: the front-page worktrunk-integration section's safety
  prose changes — "Safe removal" now describes the animated removal flow
  including the upstream pull refresh, the closing sequence, the kept
  moved-home session, and the pull-failure hold; "Never destructive" now also
  states the verified-additive creation guard.

## Impact

- `site/index.html` only: the two cards' `<h3>`/`<p>` content in the
  worktrunk-integration section. No links are added — quoted plugin UI labels
  stay plain text per the existing worktrunk-link rule.
- CI: the headless site check (`site.test.ts` link/title integrity) is
  unaffected — prose-only edit. `bun test` and `tsc --noEmit` still gate the
  PR.
- Deploy: the push to develop touches `site/**`, so the Pages workflow
  republishes automatically.
- No plugin code, no behavior change, no README or screenshots-page edits.

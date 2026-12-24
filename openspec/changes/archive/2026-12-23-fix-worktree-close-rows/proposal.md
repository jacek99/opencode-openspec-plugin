# Proposal

## Why

The removal close flow shipped in `2026-12-23-animate-worktree-close` has two visual
defects in the narrow sidebar (~30 columns):

1. The animated in-flight row `⠋ Removing worktree & pulling upstream...` (41 columns,
   rendered with `wrapMode="none"`) runs past the sidebar edge and is clipped — the
   message about the `git pull` is unreadable. The failed-pull error row
   (`git pull failed: <first stderr line>`, unbounded length) has the same defect.
2. The clickable `Remove worktrunk git worktree` label stays visible while the
   in-flight/closing animation shows, so the shutdown messages render beside an action
   that is already running — the label must vanish the moment it is clicked.

## What Changes

- The removal activity row (in-flight, closing, and failed-pull error) switches from
  `wrapMode="none"` to `wrapMode="word"`: it wraps at the available sidebar width
  instead of being clipped, keeping the label text verbatim (the text is quoted in the
  `worktrunk-integration` and `project-website` specs and on the live site, so it does
  not change).
- The `Remove worktrunk git worktree` label is suppressed while a removal activity
  exists for the session (in-flight, closing, or failed-pull error): the shutdown
  messages show alone. On a refusal or failure before removal the activity clears and
  the label returns for retry, matching the existing spec scenarios; after a failed
  pull the worktree is already removed, so the label stays hidden.

Design decision settled through grilling: one question was open — how to fix the
overflowing row (wrap at the sidebar edge vs hard-coded two-line split vs rewording).
The user chose **wrapping** (`wrapMode="word"`): it was probed headlessly at 30 columns
and wraps the row cleanly on word boundaries with no mid-word cuts, adapts to any
sidebar width, and covers the unbounded error line that a hard-coded split cannot.
Rewording was rejected because the label text is quoted verbatim in two specs and on
the website. Everything else was settled without a question: the label-hiding rule
follows from the user's report plus existing spec scenarios (label disappears on
successful removal, remains for retry on refusal/failure before removal).

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `worktrunk-integration`: the removal activity row requirement gains a wrap rule —
  the row SHALL word-wrap at the available sidebar width instead of being clipped,
  covering the fixed in-flight label and the unbounded failed-pull error line. The
  actionable removal label requirement gains an activity-suppression rule — the label
  SHALL NOT render while the session's removal activity row is showing.

## Impact

- `.opencode/plugins/openspec/src/tui.tsx`: `removalActivityRow` (wrap mode) and the
  label gate in `PanelContent` (suppress while activity is set). No server-side
  changes, no snapshot/RPC contract changes, no website changes.
- `.opencode/plugins/openspec/src/tui.render.test.tsx` (and `tui.test.ts` if the label
  gate's unit surface moves): frame assertions updated for wrapping and label
  suppression, per the AGENTS.md testing rule.
- Spec deltas for the two touched requirements; the quoted label text itself is
  unchanged, so `project-website` and the live site are unaffected.

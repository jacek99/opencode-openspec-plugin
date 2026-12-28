# Proposal

## Why

After a worktrunk removal the session is correctly moved back to the default branch
folder, but the TUI's home prompt opens in the removed worktree's directory. When
OpenCode was started inside the worktree, the plugin navigates home with no location
and the host falls back to its launch directory — the worktree that has just been
deleted. Every removal in such a session leaves the next prompt pointing at a deleted
directory.

## What Changes

- The `removeWorktrunk` result carries the directory the session was moved to.
- The removal's closing sequence navigates home with that directory as the home route's
  `location`, so the home prompt lands where the session now lives instead of the host's
  launch directory.
- Not changed: tier gating, move-home-first ordering, pull-failure hold, close-tab
  order, and the moved session's history.

## Decisions

Recorded from the grilling rounds:

- **Where the home prompt lands**: always the directory the session was moved to (the
  record's home directory when it still exists, else the project's default checkout) —
  not "the host default unless it is the removed worktree". Chosen over the conditional
  variant because it matches the requirement directly and differs only when OpenCode was
  launched somewhere other than the home directory or the removed worktree.
- **Stale launch directory beyond this fix**: non-goal, no warning toast. A TUI started
  in the removed worktree keeps the host's launch directory as its default, and the
  host's own `session.new` / `session.clear` on the home screen always use it. The
  plugin has no typed API to change the host's default location, so only the plugin's
  own navigation after removal is fixed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `worktrunk-integration`: the "Removal resets the TUI to the home screen" requirement
  gains that the home screen is opened at the directory the session was moved to.

## Impact

- `.opencode/plugins/openspec/src/worktrunk.ts`: `RemovalResult` gains the home directory.
- `.opencode/plugins/openspec/src/rpc.ts`: the removal output validator accepts it.
- `.opencode/plugins/openspec/src/tui.tsx`: `navigateHome` takes the directory and
  passes it as the home route's `location`. The published `@opencode/plugin` types
  (2.6.3 and 2.6.7) do not declare `location` on the home route, so the call needs a
  cast; no dependency change helps.
- Tests: `worktrunk.test.ts`, `rpc.test.ts`, `tui.test.ts`, `tui.render.test.tsx`.
- Hosts: every supported host honors `location` on the home route (verified in v2.5.0
  and v2.6.7: route type, the home route's `route.location ?? default()`, and the plugin
  API passing destinations through unchanged).

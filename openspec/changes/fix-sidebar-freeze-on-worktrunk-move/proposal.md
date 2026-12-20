# Proposal

## Why

After worktrunk integration creates a worktree and moves the session into it, the
sidebar panel freezes on pre-move data and loses the `(Worktrunk)` marker: the TUI
snapshot store captures `context.location` once at plugin setup, so every post-move
`updated` event fails the same-directory check and is discarded, while the store's
`get` keeps dispatching to the now-dead pre-move plugin instance. The panel only
recovers when the host happens to re-set up the plugin — observed live during
worktree creation. Any user who creates a worktree with the panel open hits this.

## What Changes

- The TUI snapshot store re-resolves the host's live `context.location` getter at
  each use (the `get` call, the `updated`-event directory compare, and the toast
  compare) instead of capturing its value once at setup. After worktrunk moves the
  session into a created worktree, the new instance's first poll is an actual
  change, so its `updated` event (≤ one poll cycle, ~10 s) re-binds the panel to
  the new directory; `get` dispatches to the live instance.
- No protocol, server-side, or marker-rendering changes. The location-scoped event
  isolation from 2026-12-18 stays intact: `updated` events from other directories
  are still ignored.

Grilling decisions recorded:
- Q1 (fix mechanism): re-resolve the live `context.location` getter per use — over
  disposing/re-creating the store on move (needs move-detection machinery the
  plugin lacks) or project-scoped event matching (would loosen directory-scoped
  isolation).
- Q2 (scope): fix location pinning only. Hardening `fetchOnce` against resolved
  unstamped snapshots is out of scope — "unstamped" is indistinguishable on the
  wire from a legitimate toggle-off snapshot, and stamped events already recover
  the display within one poll cycle.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `proposal-sidebar`: the "Live snapshot updates" requirement is extended — the
  panel's project directory SHALL be resolved at evaluation time, not captured at
  plugin setup, so that after the session's directory changes (e.g. worktrunk
  moves the session into a created worktree) updates for the new directory apply
  and stale pre-move data clears within one poll cycle, without a plugin re-setup.

## Impact

- Code: `.opencode/plugins/openspec/src/tui.tsx` only — the snapshot store's
  location handling (get dispatch, event compare, toast compare). The server part
  (`index.ts`, `worktrunk.ts`), RPC schemas (`rpc.ts`, `state.ts`), and rendering
  stay unchanged.
- Tests: unit tests for the store's per-call location re-resolution, and
  `testRender` frame assertions for the rows and `(Worktrunk)` marker across a
  simulated directory change (project testing rule: headless, no TTY).
- Risk: none outside the store — with a directory that never changes, behavior is
  identical to today.

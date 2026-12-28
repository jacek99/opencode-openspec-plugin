# Design

## Context

`remove()` in `worktrunk.ts` already resolves the home directory (the record's
`homeDirectory` when it still exists, else the project's default checkout), moves the
session there first, removes the worktree, and returns `{ ok, message, pull? }`. The
TUI's closing sequence in `tui.tsx` then calls `closeTab()` and `navigateHome()`, which
is `router.navigate({ type: "home" })`.

The host resolves the home screen's location as `route.location ?? default`, and its
default is the directory the host process was launched in. When OpenCode was started
inside the worktree, that launch directory is the worktree just deleted. See
proposal.md — Why.

Constraints:

- Every supported host honors `location` on the home route (verified in v2.5.0 and
  v2.6.7: the route type, `route.location ?? default` in the home route, and the plugin
  API passing destinations through unchanged).
- The published `@opencode/plugin` types (2.6.3 and 2.6.7) declare the home route as
  `{ type: "home" }` only.

## Goals / Non-Goals

**Goals:**

- The home screen opened by the removal's closing sequence is located at the directory
  the session was moved to.
- The result contract makes that directory a guaranteed part of a successful removal.

**Non-Goals:**

- The host's default location for a TUI launched inside a removed worktree: the host's
  own `session.new` / `session.clear` on the home screen always use the launch
  directory, and the plugin has no typed API to change it. No warning is added.
- The closing order and timing, tier routing, the move-home-first rule, and the
  pull-failure hold.
- Upstream type or host changes.

## Decisions

1. **Carry the home directory on the removal result.** `RemovalResult` becomes a union:
   `{ ok: false; message: string }` for refusals and failures, and
   `{ ok: true; message: string; pull?: PullOutcome; home: string }` for success, where
   `home` is the directory `remove()` already resolved and moved the session to. The TUI
   does not recompute it: the record lives server-side and the server-side resolution is
   the single source of truth. Alternative: read the TUI's own location context after the
   move — rejected, that context is what is wrong. Alternative: an optional `home?` —
   rejected, the TUI would have to assert or defend against a missing value.
2. **Validate `home` at the RPC boundary.** `removalSchema` in `rpc.ts` requires a string
   `home` when `ok` is true, like it already requires `ok` and `message`, so the TUI can
   never navigate with an undefined directory.
3. **Navigate with the location on the home route.** `navigateHome` takes the directory
   and calls `router.navigate({ type: "home", location: { directory } })`. The published
   plugin types lack `location`, so the call site casts to `Destination` with a
   one-line comment. No dependency bump: the 2.6.7 types have the same gap.
   `shortcut: the home route's location is missing from the published @opencode/plugin
   types, cast until upstream declares it.`
4. **Gating unchanged.** The navigation still runs only on `ok` with a pulled or skipped
   pull outcome, after `closeTab()`.

## Risks / Trade-offs

- [A host older than v2.5.0 ignores `location`] → Outside the supported range; behavior
  would equal today's, so there is no regression.
- [The cast hides a future type change] → One call site, one comment; the runtime
  contract is verified against v2.5.0 and v2.6.7.
- [A TUI launched in the removed worktree keeps a stale default for host-driven new
  sessions] → Accepted non-goal; the plugin's own navigation is correct.

## Migration Plan

None: no persisted data, config, or dependency changes. Rollback is reverting the change.

## Open Questions

None.

# Design

## Context

The bug and motivation are in proposal.md — Why. The shape that matters:

- `createSnapshotStore(rpc, { retryMs, location, onWorktrunkToast })` in
  `.opencode/plugins/openspec/src/tui.tsx` takes `location` as a plain value,
  captured once when setup builds the store (`location: context.location`).
  Every use site — `rpc.get` dispatch, the `sameLocation` compare for `updated`
  events, the toast compare — reads that captured value.
- The host builds the plugin context with `get location() { return
  host.location.current }` — a live, reactive getter (host source
  `packages/tui/src/plugin/api.tsx`). Accessing `context.location` later returns
  the current location; the object in the setup closure stays live.
- Both sides of the directory compare are daemon-canonicalized the same way
  (verified live: event envelopes and `context.location` come from the same
  server resolution), so strict string equality remains the correct comparison.

## Goals / Non-Goals

**Goals:**

- The store's directory reads track the session's current directory: event
  compare, `get` dispatch, and toast compare all resolve the live value at use
  time.
- Recovery after worktrunk moves the session into a created worktree bounded by
  one poll cycle (~10 s) — the new instance's first poll is an actual change —
  via the existing stamped poller events; no new timers or watchers.

**Non-Goals:**

- No wire/protocol changes, no server-side changes (`index.ts`, `worktrunk.ts`,
  `rpc.ts`, `state.ts` untouched).
- No hardening of `fetchOnce` against resolved unstamped snapshots (grilling Q2:
  indistinguishable from a toggle-off snapshot; stamped events already recover).
- No move-detection machinery, no eager refresh on location change.
- Directory-scoped event isolation (2026-12-18) unchanged.

## Decisions

1. **Read the live getter at each use.** Change the store option from
   `location: <value>` to a `getLocation` thunk (`() => context.location`), read
   once per use site into a local. Rationale: the host already provides the live
   getter — deleting the captured value is the whole fix. Alternatives
   considered: dispose/re-create the store on move (needs a plugin-facing move
   signal the host does not give us); project-scoped event matching (loosens the
   directory isolation fix; rejected in grilling Q1).
2. **No comparison-semantics change.** Strict string equality on
   daemon-canonicalized directories stays correct; only where the value comes
   from changes.
3. **Self-heal via stamped events, not an eager re-fetch.** After a move, the
   next poller event for the new location re-stamps the panel. The poller emits
   once per actual change, so the one-cycle bound holds where the move creates
   the instance (first poll = change); a move into an existing worktree with a
   stable snapshot stays stale until its next actual change — accepted. An
   eager refresh would need location-change detection (new machinery) for that
   narrower edge (grilling Q2).

## Risks / Trade-offs

- [Getter re-evaluation mid-move could hand one use site a value read at a
  different instant than another] → each use site reads the getter once into a
  local; a single event/get is always compared against one consistent value.
- [Pre-move data remains visible up to ~10 s after a move into a created
  worktree; a move into an existing worktree with a stable snapshot stays until
  its next actual change] → accepted and capped by the spec scenario; the
  common path is invisible next to the 3 s creation toast.
- [Only observable when a move happens] → tests drive a simulated directory
  change; no-change behavior is byte-identical to today.

## Migration Plan

None — no data, no protocol, no config. Rollback is reverting the one file.

## Open Questions

None.

# Design

## Context
See `proposal.md` — Why.

- `createSnapshotStore` in `.opencode/plugins/openspec/src/tui.tsx` subscribes to the plugin's `updated` event and adopts every payload. It never reads the event's `location`.
- The host stamps every plugin RPC event with the `location` of the server plugin instance that emitted it, and delivers events to every TUI filtered by event type only (verified in the OpenCode 2.6.4 host and in the `@opencode/schema` event type, where `location` is required).
- Each worktree runs its own server plugin instance, so a TUI receives `updated` events from every worktree with a session.
- The store already knows its own directory: it is created with `{ location: context.location }` and passes that location to `get`.
- A poller publishes only when its snapshot changes, so a quiet worktree's panel is overwritten by a busier one and stays wrong.

```
 worktree A                       worktree B
 +------------------------+      +------------------------+
 | server A               |      | server B               |
 | emits updated          |      | emits updated          |
 | { data, location: A }  |      | { data, location: B }  |
 +-----------+------------+      +-----------+------------+
             |                             |
             +--------------+--------------+
                            v
            host event bus (filtered by type only)
                            |
             +--------------+--------------+
             v                             v
      TUI in worktree A              TUI in worktree B
      adopts every event             adopts every event
```

## Goals / Non-Goals

**Goals:**

- Each worktree's panel and footer show only that worktree's proposals.
- An ignored event leaves the initial load and its retry untouched.

**Non-Goals:**

- No change to the server side, polling, or rendering.
- The store does not follow a later change of the session's directory. It reads its location once at setup, as today.
- No fallback for a panel without a location.

## Decisions

### Apply an `updated` event only when its directory equals the panel's
Guard the `updated` handler in `createSnapshotStore`: unless the event's `location` and the store's `location` are both present and their `directory` values are equal, return before the handler touches any state. The guard runs first, so a foreign event neither marks the pending `get` as superseded nor clears its retry timer. The handler's event type in `SnapshotRpc` gains the host's `location` field.

Compare `directory` only, without `workspaceID`. The server keys its per-directory state by directory (`marks:${ctx.location.directory}`), and both values are directory strings that the host derived for the same project.

Alternative considered: re-running the location-scoped `get` on every event instead of adopting the payload. It also isolates, but every event from every worktree would trigger a fetch in every session, and it reworks the initial-load race that the spec already covers.

### Drop an event when the two directories cannot be compared
When the event or the store has no `location`, the event is dropped. The host stamps every plugin RPC event with a location, so in practice this affects only a TUI whose `context.location` is undefined at setup. Such a panel keeps the snapshot from its initial `get` and does not update live.

Alternative considered: applying unmatched events as today. It keeps such a panel live but lets a foreign event through whenever a location is missing. It was recommended during grilling and not chosen. A re-fetch fallback for a panel without a location was also declined.

### Test at the store seam and in one frame
Reuse `fakeRpc()` in `src/tui.test.ts`. Its `emit` gains a location argument and the stores under test are created with the same location, so the existing update tests keep their meaning. New store cases cover an event from another directory while a `get` is pending, an event from the panel's own directory, an event without a location, a store without a location, and a foreign event during the retry backoff after a rejected `get`.

In `src/tui.render.test.tsx`, add a Plugin setup frame test with a located fake context and a fake RPC that captures the `updated` handler. After the initial snapshot renders, an event from another directory leaves the rendered panel and footer unchanged, and an event from the panel's own directory re-renders them. The existing direct-signal live-update test remains unchanged, and no new rendering harness is needed.

## Risks / Trade-offs

- [A panel whose store has no location receives no live updates] → Accepted. The host always stamps events, an earlier fix in this repo confirmed that the panel has a location at setup, and a manual check with two worktrees is part of the tasks.
- [The event's directory and the panel's directory denote the same project but differ as strings] → The panel would stop updating live. The manual check with two worktrees detects it; if it occurs, normalize both values the same way before comparing.
- [An older host that does not stamp plugin events with a location] → Only OpenCode 2.6.4 was verified. On such a host the panel would keep its initial snapshot without live updates.
- [Existing update tests change their fixtures] → They keep their assertions. Only the locations on the fakes change.

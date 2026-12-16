# Proposal

## Why

The sidebar shows `Apply` for every change with partially completed tasks, whether an agent is implementing it right now or it was abandoned half-done a week ago — there is no way to tell active work from stale progress. OpenSpec emits no "apply is running" signal (no CLI command, no state file), but the polled data already carries a heartbeat: `completedTasks` moves exactly when an agent ticks tasks in `tasks.md`.

## What Changes

- New transient state `applying`: a proposal whose `apply` state is upgraded by a live task heartbeat renders as `Applying...` (label mirrors `Archiving...`).
- Heartbeat detection in the poller: any change in a proposal's `completedTasks` between adjacent poll cycles when both fetches succeed records the proposal name with a timestamp (via the existing injected `now()` seam). A failed fetch resets the comparison baseline.
- The heartbeat expires after 10 minutes without movement, and the mark is dropped when the change vanishes from the fetch (mirroring archive-mark cleanup).

Design decisions from grilling, all settled by the user:

1. **TTL = 10 minutes** (`APPLY_TTL_MS`, named constant beside `POLL_INTERVAL_MS`). A label that is dark most of the time during real work is worse than one that lingers briefly after work stops.
2. **Tick = any `completedTasks` change**, up or down: an untick (rework) is unambiguous active-work evidence.
3. **The mark only upgrades `apply`** — never `explore`, `propose`, or `ready-to-archive` (completing the final task is the end of the apply), and `archiving` keeps precedence over everything.
4. **Signal = `completedTasks` delta only** — `lastModified` freshness is deliberately excluded; no second heuristic.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `proposal-state`: the state ladder gains a transient `applying` state, and a new requirement covers heartbeat detection — what counts as a tick, the 10-minute expiry, in-progress-only override, and mark cleanup when a change disappears.
- `proposal-sidebar`: the state-label requirement's label set gains `Applying...`.

## Impact

- `poller.ts` — per-name `completedTasks` delta tracking between fetches, tick timestamps, `applyMarks` derivation with TTL, mark cleanup.
- `state.ts` — `ProposalState` gains `applying`; `deriveState` takes apply marks (archive marks keep precedence).
- `tui.tsx` — `stateLabel` map gains `applying: "Applying..."`; the collapsed detail line inherits it via the shared label function.
- Tests: `poller.test.ts` (tick detection, TTL expiry, vanished-change cleanup), `state.test.ts` (derivation, ladder-only override, precedence over/under archiving), `tui.test.ts` + `tui.render.test.tsx` (label rendering).
- `rpc.ts` untouched — its validators check the snapshot envelope, not state strings.

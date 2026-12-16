# Design

## Context

See proposal.md for motivation. The poller already has every primitive this needs: `lastFetch` cached per cycle (so fetch-to-fetch comparison is free), an injected `now()` seam, a timed-mark sweep (`marks` + `ARCHIVE_MARK_TTL_MS`), and mark reconciliation against fetch contents. `deriveState` already takes an overriding mark set (archive marks). The sidebar label is one `Record<ProposalState, string>` map, and the collapsed detail line and footer fallback share `stateLabel`.

## Goals / Non-Goals

**Goals:**

- Distinguish "tasks were moving recently" from "stale half-done change" with data the poller already fetches.
- Zero new subscriptions: detection is pure fetch-delta logic inside the existing poll cycle.
- Mirror the archive-mark lifecycle exactly (record, TTL-sweep, drop-on-vanish) so there is one timed-mark pattern in the codebase, not two.

**Non-Goals:**

- No host-event subscription (`session.tool.*`/`session.execution.*`): tool events carrying file paths were considered and rejected — they add a subscription surface and still go silent between ticks.
- No `lastModified` freshness heuristic (grilling Q4).
- No persistence across plugin reloads — heartbeats are in-memory like archive marks; the first fetch after a restart has no baseline, so nothing is spuriously "Applying..." on boot.
- No changes to the collapsed detail line or footer beyond what they inherit from the shared `stateLabel`.

## Decisions

1. **Heartbeat lives in the poller as `applyTicks: Map<string, number>` (name → last tick time), a sibling of `marks`.** In `tick()`'s ok-branch, when the previous fetch was also ok, each proposal whose `completedTasks` differs from the same-named proposal in the previous fetch records `applyTicks.set(name, now())`; names absent from the new fetch are dropped. The first successful fetch records nothing (no baseline). Any non-`ok` fetch resets the baseline, so the next successful fetch records no heartbeat and activity spanning an error is not inferred.
2. **`deriveState` gains a third parameter `applyMarks: ReadonlySet<string>`** (default empty — every existing call site stays source-compatible). The `applying` state is reachable only from the ladder's `in-progress` branch, so "never overrides explore/propose/complete" is structural, not a conditional. Archive marks keep precedence by the existing `archiveMarks.has(...) ? "archiving" : stateOf(...)` ordering.
3. **`APPLY_TTL_MS = 10 * 60_000` exported beside `POLL_INTERVAL_MS`**, swept in the same `tick()` pass as `ARCHIVE_MARK_TTL_MS`. Expiry becomes visible on the next poll (up to 10 s late) — inherent to polling; the archive TTL behaves identically.
4. **One label line: `stateLabel` gains `applying: "Applying..."`.** The map is typed `Record<ProposalState, string>`, so adding the union member forces the entry at compile time; collapsed line and footer inherit it unchanged.
5. **`rpc.ts` untouched** — its validators check the snapshot envelope, not per-item state strings.

## Risks / Trade-offs

- [Heartbeat means "recently ticked", never "an apply process is running"] → Accepted: OpenSpec has no apply command or state file; a label claiming more would lie. Named upgrade path (tool-event subscription) stays out of scope.
- [Hand-edited tasks.md within the TTL shows "Applying..."] → Accepted noise; self-corrects when the TTL lapses.
- [An agent coding >10 min between ticks shows "Apply" during real work] → Accepted blind spot from grilling Q1; shrinking it requires host events, rejected for cost.
- [Two timed-mark maps instead of one] → Rejected alternative: unifying archive and apply marks into one structure would couple an event-driven mark (shell-scoped, cleared by `endArchive`) to a data-driven one (TTL-only) — more conditional logic than the duplication costs.

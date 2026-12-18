# Design

## Context

`startPoller` keeps session marks in an in-memory `Map` (`.opencode/plugins/openspec/src/poller.ts`). The host reloads the plugin when files under `.opencode/plugins/` change, recreating that map empty — issue #38. The host plugin context already offers durable storage (`ctx.storage.get/set`, `@opencode/plugin` v2.5.x, verified in `research/opencode-plugin-api.md`), and the poller already takes its environment (`fetch`, `schedule`, `now`) as injectable options so `bun test` runs it headless.

## Goals / Non-Goals

**Goals:**
- A live session mark survives a plugin reload and is restored before the first post-reload publish (zero wrong-label window).
- Restored marks reuse the existing staleness machinery unchanged: quiet-TTL (`MARK_TTL_MS`) and per-tick vanished-change reconciliation.
- Keep the poller Effect-free and headless-testable.

**Non-Goals:**
- Persisting archive marks (seconds-long commands; the 5-min sweep stays) or the open-executions set (kernel state; `lastActive` grace covers liveness).
- Any change to derivation, the state ladder, `Snapshot` shapes, or the launcher.
- Debounced/coalesced writes — mutations are rare (per skill activation, command end, tool-call end) and the blob is small.

## Decisions

1. **Storage enters as two injected callbacks, not a host dependency.** `PollerOptions` gains optional `loadMarks`/`saveMarks`; `index.ts` bridges `ctx.storage` (Effect) into plain async callbacks, exactly like it bridges `ctx.session.get` today. Alternative: pass `ctx.storage` into the poller — couples the poller to Effect and the host, and drags host mocking into tests. Rejected.

2. **One storage key holding the whole map as one JSON blob**, verbatim `SessionMark` fields plus a version tag — no transformation layer. Key: `marks:<ctx.location.directory>` prefix, insurance against the store being host-global rather than location-scoped; harmless if it is already per-location. Alternative: per-session keys with `scan` — more round-trips, same information. Rejected.

3. **Restore races the first fetch; both settle before the first publish.** The first tick awaits `loadMarks()` alongside `fetch()`. Mutations arriving mid-read win: the poller records every session ID mutated (set, rebound, touched, or deleted) while the read is in flight, and a restored entry seeds only sessions not in that set — so a mark created mid-read is never clobbered and a mark deleted mid-read (`sessionIdle`'s verifying delete, a vanished-change delete) is never resurrected. Later ticks ignore `loadMarks`. Alternative: seed after the first publish (one-tick wrong label) — rejected in grilling (Q2).

4. **Discard stale-at-restore entries** (`now() - lastActive >= MARK_TTL_MS`): a reload mid-session restores; a host restart after a long absence behaves exactly like today's clean start, and no new day-later re-arm semantics are invented (grilling Q3).

5. **Write-through on every mutation**: `markSkill`, `bindSession` (including rebind), `executionEnded`'s `lastActive` touch, `sessionIdle`'s verifying deletion, and the tick's vanished-mark deletions each call `saveMarks` with the current map. Saves are serialized through a promise chain, so a slow earlier write can never land after a newer one and become the blob the next restore reads. No new liveness rules — `live()` still governs.

6. **Storage failure degrades to today's behavior.** Missing or malformed stored value (failed parse, unknown version, off-shape entry) → start with no marks; a write or read failure logs a warning (the archive observer's `onError` pattern) and never throws into the poller's flow. A lost write costs only what memory-only already costs.

## Risks / Trade-offs

- [Store turns out host-global] → directory-prefixed key makes cross-project bleed impossible regardless of host scoping.
- [Crash between a mutation and its `saveMarks`] → that mark is lost — identical blast radius to the current memory-only design; TTL semantics unaffected.
- [Restored mark bound to a change archived elsewhere] → the existing vanished-change reconciliation drops it on the first successful fetch.
- [Write amplification on tool-call heartbeats] → one small JSON set per tool-call end, bounded by live session count; negligible at plugin scale, documented as a non-goal to debounce.

## Migration Plan

None: a fresh key that is simply absent on first run. Rollback = revert; any leftover stored value is inert (filtered as stale or overwritten on next run).

## Open Questions

None — the direction (fix vs document), restore immediacy, and stale-at-restore discard were settled with the user through grilling (Q1–Q3, recorded in the proposal).

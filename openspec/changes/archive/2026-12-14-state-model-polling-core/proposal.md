# Proposal

## Why

Slice 1 (archived `2026-12-14-plugin-scaffold-data-layer`) fetches and joins raw OpenSpec CLI data, but deliberately leaves it uninterpreted: no state, no progress, no freshness. Every upcoming view (sidebar #13, status-bar fallback #9, overview #10) needs the same interpretation of that data, kept current without file watchers. Issue #11 (MVP slice 2) builds that shared core once: the state ladder, most-current marker, and a 10s poller publishing a render-ready snapshot that all later UI slices consume instead of re-deriving.

## What Changes

- New pure state model: `deriveState()` maps the runner's `FetchResult` to a render-ready view model — per-proposal state from the MVP ladder (`explore` / `propose` / `apply` / `ready-to-archive`), a `mostCurrent` flag on the first (newest) entry, and progress counts.
- New polling core in the server part: fetches at load, then every `POLL_INTERVAL_MS` (10 s); a dirty-check skips notification when the derived snapshot is unchanged.
- New RPC contract (`get` method + `updated` event) carrying the snapshot from the server part to future TUI consumers; the server keeps the latest snapshot for `get`.
- Snapshot semantics: every poll replaces the snapshot with current truth (`ok` / `no-root` / `cli-unavailable`).
- No UI: the TUI part, its store, and rendering are slices 3–5.

## Capabilities

### New Capabilities

- `proposal-state` — the derived view of proposal data (ladder states, most-current, progress) and a poll-refreshed snapshot service that publishes it for UI consumption.

### Modified Capabilities

- None. `proposal-data` requirements are unchanged; this change only consumes its outputs.

## Impact

- Code (all under `.opencode/plugins/openspec/src/`): new `state.ts` (pure ladder + `deriveState`), new `rpc.ts` (RPC contract), new `poller.ts` (clock-driven fetch + dirty-check + snapshot cache), `index.ts` wired to register the contract and run the poller in the existing Effect entry; new `state.test.ts` (edge matrix), `poller.test.ts` (faked clock), and `rpc.test.ts` (contract import smoke).
- Dependencies: none added. RPC types come from `@opencode/schema/rpc` (transitive via `@opencode/plugin`, proven by a runtime import smoke test; declared explicitly only if that test shows transitive resolution fails).
- Grilling answers are recorded below; no design question was settled by assumption.

## Decisions (from grilling)

1. **Topology** — server-part poller in the existing Effect entry, pushes via RPC; TUI subscribes in slice 3. *Alt rejected:* TUI-side polling (undocumented spawn surface, duplicated CLI plumbing).
2. **Payload** — server derives once; RPC carries the final view model (4-state union + `mostCurrent` flag), not the raw `FetchResult`. *Alt rejected:* raw payload with TUI-side derivation (duplicated ladder + tests).
3. **Initial snapshot** — contract has `get` + `updated`; TUI calls `get()` then subscribes. *Alt rejected:* events-only (≤10 s blank on view open; events don't replay).
4. **Dirty-check basis** — compare `JSON.stringify` of the derived snapshot; equal → no emit. *Alt rejected:* raw CLI stdout comparison (brittle to CLI-side cosmetics across the supported version range).
5. **Error semantics** — each poll replaces the snapshot with current truth; no-root → render nothing, CLI error → error row; recovery on next good poll. *Alt rejected:* keep-last-good + error flag (state combination the MVP error table never defines).
6. **Store boundary** — slice 2's store is the poller's server-side snapshot cache (what `get`/`updated` serve); the UI-slot store materializes in slice 3's tui part. *Alt rejected:* headless TUI-side store module now (dead code until slice 3).
7. **Cadence** — fetch at load, then every 10 s; `get()` always has a real snapshot. *Alt rejected:* first poll after 10 s (would force inventing a "not yet fetched" kind).

# Design

## Context

Slice 1 (archived `2026-12-14-plugin-scaffold-data-layer`) ships the fetch layer: `openspecRunner({exec})` returns `FetchResult` (`ok` with most-recent-first proposals carrying raw `taskStatus` + `artifacts[].{id,status}`, `no-root`, `cli-unavailable`); `initCli` probes the CLI version once per session. The plugin entry is the Effect form — `Plugin.define({ id, effect })` — whose Context exposes the `rpc` domain (`register` + `events.emit`, both Effect-returning). On the TUI side, `client.rpc(definition)` resolves methods as promises and events via `.on(name, handler)`; events are live streams with no replay. No TUI part exists yet (slices 3–5). The seven grilling decisions in proposal.md - Decisions govern this design; the ladder and error tables are settled in docs/MVP.md.

## Goals / Non-Goals

**Goals:**

- Pure, headless-testable state derivation: `FetchResult` → render-ready snapshot (ladder, most-current, counts).
- Polling core in the server part: fetch at load, then every 10 s; dirty-check; current-truth snapshot cache.
- An RPC contract (`get` + `updated`) so slice 3+ TUI parts render without any OpenSpec logic.

**Non-Goals:**

- TUI part, signals, rendering, keymaps (slices 3–5).
- File watchers / file-content events (MVP: polling is the sanctioned pattern).
- New dependencies; re-probing the CLI version per poll (slice 1's session-cached probe stands).

## Decisions

1. **Derivation is a pure module** (`src/state.ts`): `deriveState(fetch: FetchResult): Snapshot` — no I/O, no clock. Ladder per MVP, first match wins: `taskStatus == "complete"` → `ready-to-archive`; `"in-progress"` → `apply`; `"no-tasks"` and proposal+specs+tasks artifacts all `done` → `propose`; else `explore`. The design artifact is ignored. `mostCurrent` flags index 0 (runner preserves most-recent-first). Counts carry verbatim. Types: `Snapshot = {kind:"ok", proposals: ProposalView[]} | {kind:"no-root"} | {kind:"cli-unavailable"}`; `ProposalView = {name, lastModified, state, completedTasks, totalTasks, mostCurrent}`; `state = "explore"|"propose"|"apply"|"ready-to-archive"`. A change missing from the status envelope (artifacts `[]`) reads as not-done → `explore`. *Alt:* derive in the TUI part — rejected (grilling Q2: duplicated ladder and tests in renderer-land).

2. **Poller with injected seams** (`src/poller.ts`), mirroring slice 1's `Exec` seam: `startPoller({ fetch = openspecRunner, schedule, intervalMs = POLL_INTERVAL_MS, onSnapshot })` where `schedule` is an injectable clock (tests drive ticks manually with a faked clock; production uses a real timer). The cycle: fetch → `deriveState` → compare `JSON.stringify(snapshot)` to the cached one → on change, replace cache and call `onSnapshot` once; always update the cache (current truth, grilling Q4/Q5). First tick runs at start, not after one interval (grilling Q7). Cycles are serialized: the next tick is scheduled only after the current cycle settles, so a slow CLI call never overlaps polls or reorders snapshots. `POLL_INTERVAL_MS = 10_000` is a single exported constant. `startPoller` returns `{ stop, ready }` — `stop()` cancels future ticks, and `ready` resolves when the first cycle completes (consumed by `get`, decision 4). *Alt:* raw-stdout dirty-check — rejected (brittle to CLI cosmetics across ≥1.11.0 <3). *Alt:* `setInterval`/Effect-sleep loop inside the poller — rejected: framework-free module keeps bun tests Effect- and timer-free; the entry adapts.

3. **RPC contract module** (`src/rpc.ts`): one `Rpc.define({ id, methods: { get }, events: { updated } })` from `@opencode/schema/rpc`, with JSON Schema literals describing the snapshot. `get` takes no input and returns the current snapshot; `updated` carries a snapshot. Both the server entry and the future TUI part import this same module — one source of truth for the boundary. Exact `id`/event names are apply-phase details. *Alt:* pull-only (`get` on a TUI timer) or events-only — both rejected in grilling Q1/Q3.

4. **Entry wiring** (`src/index.ts`, unchanged Effect form): extend the existing `Effect.gen` — `initCli` probe (unchanged), register the contract via `ctx.rpc.register`, start the poller with `openspecRunner` as fetch, route `onSnapshot` to `registration.events.emit("updated", snapshot)`, and stop the poller in a scope finalizer (`Effect.addFinalizer`). The `get` handler awaits the poller's `ready` promise, then returns the cached snapshot — a `get` arriving before the first fetch resolves still yields a real snapshot, never a placeholder. *Alt:* switch to Promise-form plugin — rejected (slice 1 falsified host-swallowed logging; the Effect entry already hosts everything).

5. **Error snapshots are current truth**: each cycle stores whatever `deriveState` returned, including `no-root`/`cli-unavailable`; identical repeated errors emit once (dirty-check covers kind-only snapshots too). *Alt:* keep-last-good + error flag — rejected (grilling Q5: the MVP error table renders the current condition).

6. **Tests follow slice-1 conventions** (`bun:test`, inline `JSON.stringify` payloads, hand-rolled stubs, injected seams): `state.test.ts` runs the edge matrix — every ladder row, the three MVP edge cases (zero-checkbox tasks.md → `propose`; tasks checked while specs incomplete → `apply`; partially-ready artifacts → `explore`), design-artifact-ignored, missing-artifacts → `explore` — against both 1.17.0 and 2.0.0 payload spellings. `poller.test.ts` drives a faked clock + stubbed fetch: immediate first tick; unchanged fetch → no emit; changed fetch → exactly one emit; ok → cli-unavailable → ok replaces the snapshot and emits per transition. `rpc.test.ts` is a contract smoke test: importing `src/rpc.ts` proves `@opencode/schema/rpc` resolves at runtime and asserts the `get`/`updated` definitions.

## Risks / Trade-offs

- [Contract shape drift between server and future TUI part] → single shared `src/rpc.ts`; slice 3 imports the same definition.
- [`@opencode/schema/rpc` is not a direct dependency] → resolves transitively via `@opencode/plugin`; import path verified against 2.5.1's `dist/rpc.d.ts`, runtime resolution proven by the `rpc.test.ts` import smoke test; if that fails, declare `@opencode/schema` in `package.json` (sole exception to "no new dependencies").
- [Transient CLI failure flips the UI to the error row for one interval] → accepted (current-truth decision); dirty-check prevents repeat flicker; recovery is the next good poll.
- [Poll loop outlives plugin unload] → `stop()` handle released in the Effect scope finalizer.
- [1.x vs 2.x envelope differences skewing derivation] → none: the ladder reads only `taskStatus` + `artifacts[].status`, identical across the supported range — asserted with 1.17.0 payloads in tests. Closes slice 1's "gate state-ladder extras on the session version" risk: nothing to gate.

## Migration Plan

Additive: three new modules + tests, one entry edit; `runner.ts`/`cli.ts` untouched; `get`/`updated` have no consumers until slice 3. Rollback = revert the commit; no data, config, or API migration.

## Open Questions

None — grilling settled all seven decisions. Remaining choices (contract `id`, event name, exact `schedule` signature) are implementation-level details owned by the apply phase.

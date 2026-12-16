# Design

## Context

The sidebar's snapshot pipeline is `fetch (openspec CLI) → deriveState → snapshot → poller emits on change → TUI store`. Detection of an in-progress archive needs a second input besides the fetch: OpenCode host shell events (`session.shell.started` / `session.shell.ended`), available on the plugin Context as an Effect stream. The archive flows that must be detected are settled in the proposal: this repo's skill flow (`openspec instructions archive --change <name>` … `mv` into `changes/archive/`) and the classic `openspec archive <name>` CLI.

## Goals / Non-Goals

**Goals:**

- Surface `archiving` through the existing snapshot pipeline — one new state value, no second data channel to the TUI.
- Keep state derivation pure and testable: marks enter as an argument, not as hidden module state.
- Degrade gracefully: if shell events are unavailable in a host build, the plugin behaves exactly as today.

**Non-Goals:**

- No lock-file reading, no file watching, no process scanning (rejected in exploration; see proposal).
- No cross-project detection; events are filtered to the project directory.
- No archive actions from the UI — the panel stays read-only.
- No persistence of marks; they are in-memory and session-scoped.

## Decisions

- **Marks as a plain set with timestamps, owned by the poller side; `deriveState(fetch, marks)` stays pure.** `state.ts` gains the `archiving` state value and applies it as a ladder override from the marks argument. The set's lifecycle (add, clear, timeout sweep, unparseable fallback) lives next to the event subscription in the server part. Each successful `ok` fetch first deletes marks whose names are absent, so recreating a name cannot inherit a stale mark. Alternative rejected: deriving marks inside `deriveState` from event history — would couple derivation to the event API and break fixture-based tests.
- **Filter events by the event's project location (falling back to the shell's `cwd`), keeping only commands run in this project's directory.** The event payload carries both; primary is `location.directory`.
- **Command matching is string-based on `data.shell.command`:** `openspec instructions archive` → set from `--change <name>`; `openspec archive` → set from the first positional, mutating-clear on end. Only options declared with values (for example `--store <id>`) consume the next token; boolean flags (`-y`/`--yes`, `--json`, `--skip-specs`, `--no-validate`) do not. A `mv` whose destination contains `changes/archive` → mutating-clear on end (clears all marks; the dated target name is not worth parsing back). Unparseable name → mark every name currently in state `ready-to-archive`, using the last derived snapshot the poller already holds. Splitting on whitespace and stripping quotes is sufficient; commands are single-line strings in the event payload.
- **Classic archive fallback scopes are correlated by shell id.** The started shell retains the exact names it marked; when that same shell ends, exactly those marks are cleared, whether the parsed scope was one name or the unparseable-name fallback. This avoids both leftover fallback marks and clearing an unrelated concurrent archive's marks.
- **Starts re-derive from the cached fetch; mutating ends emit only a full fetch.** On archive start, the snapshot is re-derived from the last fetch and emitted immediately (task counts did not change; a new CLI call buys nothing). On a *mutating* end, clear the command's scope and call a new poller `refresh()` — one immediate, overlap-safe fetch — without emitting an interim snapshot from the pre-command cache. Only the refreshed result is emitted, so a stale `Ready to archive` cannot flash before the row disappears. The 10-second poll cadence is untouched.
- **Timeout via a sweep on each poll tick, not a timer.** Each mark stores its last-activity time; every poll drops marks idle > 5 minutes and re-derives. No new timer machinery; the sweep rides the existing 10-second tick.
- **TUI change is one line:** the `stateLabel` map gains `archiving → "Archiving..."`. Bar and color are count-driven and need no change (archiving rows have complete tasks → full success-colored bar already falls out).

## Risks / Trade-offs

- [Event API varies across OpenCode patch versions] → verify the exact `ctx.event` subscription shape against the installed `@opencode/plugin` types during tasks; guard the subscription so its absence logs and degrades to poll-only behavior.
- [False positive: someone runs `openspec instructions archive` without archiving] → mark clears via the 5-minute sweep; benign mislabel in between.
- [Exotic manual archive commands miss the `mv` pattern] → the row still disappears via the periodic poll (≤ 10 s late); no stuck state.
- [5-minute timeout is unmeasured] → observable effect of a wrong guess is a label reverting early or lingering late; both self-correct.

## Migration Plan

Additive only: one new enum value in the snapshot shape, consumed solely by this plugin's own TUI. Rollback = revert the commit; no stored or exported data to migrate.

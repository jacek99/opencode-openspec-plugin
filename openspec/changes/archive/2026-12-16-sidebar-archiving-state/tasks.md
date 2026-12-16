# Tasks

## 1. Verify the event API surface

- [x] 1.1 Confirm the installed `@opencode/plugin` dist types expose `ctx.event` with `session.shell.started` / `session.shell.ended` events carrying a `Shell.Info` payload (`id`, `command`, `cwd`, `status`) plus `event.location.directory`, and record the exact names/shapes in a comment at the subscription site. Verify by grepping the installed `.d.ts` files for these names and quoting what was found in the comment.

## 2. State model

- [x] 2.1 Extend `state.ts`: add the `archiving` `ProposalState` value and a marks input to `deriveState` — a mark for a listed change overrides the state ladder; an all-marks input marks every `ready-to-archive` row; marks for changes absent from the fetch produce no row, and error snapshots (no-root / cli-unavailable) ignore marks entirely. Verify with unit tests in `state.test.ts` covering the ladder-override scenario, the all-rows scenario, the unchanged no-marks ladder, and an error snapshot staying an error snapshot while marks are live.

## 3. Archive command matching

- [x] 3.1 Implement `matchArchiveStart(command)` as a pure function: matches `openspec instructions archive --change <name>` (name = `--change` value) and `openspec archive ...` (name = first positional after the subcommand). Only known value-taking options such as `--store <id>` consume the next token; boolean flags (`-y`/`--yes`, `--json`, `--skip-specs`, `--no-validate`) do not. No parseable name → mark all ready-to-archive rows; non-archive commands → null. Verify with unit tests covering both command forms, value-taking flags, boolean flags before the change name, the unparseable→all fallback, and non-matching commands.
- [x] 3.2 Implement `matchArchiveEnd(command)` as a pure function: mutating commands whose end clears marks — `openspec archive ...` and any `mv` whose destination path contains `changes/archive`; a non-mutating end (e.g. `openspec instructions archive`) does not clear. Verify with unit tests covering both clearing forms and the sticky non-mutating case.

## 4. Server wiring

- [x] 4.1 Subscribe to `ctx.event` for `session.shell.started` / `session.shell.ended` in `index.ts`, filtered to this project via `event.location.directory` with `data.shell.cwd` as fallback; when the event API is unavailable on the installed host, degrade silently to poll-only behavior. Verify with `tsc --noEmit` plus a unit test asserting the filter rejects an event from another project directory.
- [x] 4.2 On archive start: record the mark with a timestamp, re-derive from the cached fetch, and emit the snapshot immediately. For classic `openspec archive`, retain the exact marked-name scope by shell id so its end can clear the same names, including an unparseable-name fallback. Verify with a unit test driving a fake started event into the handler and asserting an immediate snapshot emit showing the `archiving` state.
- [x] 4.3 On mutating archive end: clear the exact scope retained for that classic archive shell, or all marks for the `mv` form; do not emit the cached pre-command snapshot. Trigger an immediate, overlap-safe poller refresh and emit only its result. Verify with unit tests asserting that an unparseable fallback clears exactly its own marks, no interim `ready-to-archive` snapshot is emitted, refresh runs on a mutating end, and refresh does not run on a non-mutating end.
- [x] 4.4 On each existing poll tick, reconcile marks against a successful `ok` fetch by deleting names absent from the list, then drop marks idle for more than 5 minutes (no new timer) and re-derive when either changes the marks. Verify with unit tests using fake timers at 4:59 (mark kept) and 5:01 (mark dropped), plus a disappeared-then-recreated name that does not inherit its old mark.

## 5. TUI

- [x] 5.1 Map `archiving` to the `Archiving...` label in `tui.tsx` `stateLabel`, leaving row and bar styling untouched. Verify with `testRender` assertions in the TUI test: an archiving proposal renders its name with `Archiving...`, and the collapsed detail line shows the same label when it is the newest proposal.

## 6. Integration

- [x] 6.1 End-to-end plugin test over a fixture fetch and scripted shell events: `openspec instructions archive` start sets `Archiving...`, the label stays sticky through the silent sync gap, the `mv` end clears it and the row disappears after the end-triggered refresh, and an aborted flow (no end event) clears via the 5-minute sweep. Verify with `bun test`.

## 7. Final gate and code review

- [x] 7.1 Full gate: `bun test` and `tsc --noEmit` pass across the plugin, and `openspec validate sidebar-archiving-state --strict` stays valid.
- [x] 7.2 Review the finished code via the ponytail-review skill and address every finding it reports.
- [x] 7.3 Review the finished code via the caveman-review skill and address every finding it reports.

## Workflow follow-up

- Implement via the apply phase (openspec-apply-change) once the proposal is accepted.
- Archive the change after tests and both reviews pass, then verify the archived result.

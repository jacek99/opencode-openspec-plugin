# Tasks

## 1. Poller: persist and restore session marks

- [x] 1.1 Add optional `loadMarks`/`saveMarks` to `PollerOptions` and write-through on every session-mark mutation (`markSkill`, `bindSession` incl. rebind, `executionEnded`'s `lastActive` touch, `sessionIdle`'s verifying delete, tick's vanished-mark deletes), with saves serialized through a promise chain so an older map never lands last; verify with `poller.test.ts` spy cases: each mutation calls `saveMarks` with the current map, no other path (archive marks, executions) writes, and a delayed first write cannot overwrite a newer one.
- [x] 1.2 Restore in the first tick: await `loadMarks` alongside the first fetch, before the first publish; record session IDs mutated while the read is in flight and seed only sessions not in that set (merge guard covering both mid-read creation and deletion); discard entries with `now() - lastActive >= MARK_TTL_MS`; verify with `poller.test.ts` cases: reload mid-apply shows `applying` in the FIRST published snapshot, a mark created mid-read is not clobbered, a mark deleted mid-read stays deleted, and a stale-at-restore entry is discarded and never re-arms on a later execution.
- [x] 1.3 Guard the stored value's shape (version tag, known phase, finite `activatedAt`/`lastActive`, `bound` string-or-omitted): missing, malformed, or unknown-version storage starts with no marks without throwing; verify with `poller.test.ts` fixtures for each malformed shape.
- [x] 1.4 Confirm restored marks follow existing lifetime rules unchanged: a restored mark goes inactive after `MARK_TTL_MS` quiet, and a restored mark bound to a change absent from a successful fetch is dropped; verify with two `poller.test.ts` cases (faked clock; vanished change).

## 2. Host wiring

- [x] 2.1 Bridge `ctx.storage` in `index.ts` into the poller's `loadMarks`/`saveMarks` (Effect bridged via `Effect.runPromise`, key `marks:<ctx.location.directory>`); a read or write failure logs `Effect.logWarning` and degrades to clean-start / skipped write; verify with `tsc --noEmit` green in `.opencode/plugins/openspec` and the plugin loading without errors at an openspec root.

## 3. Docs and gate

- [x] 3.1 Update `docs/MVP.md`'s Applying-upgrade paragraph: session marks persist across plugin reloads via durable plugin storage (memory-only superseded; archive marks and executions still memory-only); verify by re-reading the paragraph against `poller.ts` so the doc matches shipped behavior.
- [x] 3.2 Run the full gate in `.opencode/plugins/openspec`: `mise exec -- bun install` (idempotent), `bun test`, `tsc --noEmit`; verify all three green.

## 4. Final automatic reviews

- [x] 4.1 Review the finished code via the ponytail-review skill; address every finding before considering the change done.
- [x] 4.2 Review the finished code via the caveman-review skill; address every finding before considering the change done.

## Workflow follow-up

- Optionally dogfood the fix: start an apply from the sidebar, touch a file under `.opencode/plugins/openspec/src/` to force a reload mid-turn, and confirm the row keeps its "Applying..." overlay instead of flipping to "Ready to apply".
- Archive the change after review requirements are satisfied.

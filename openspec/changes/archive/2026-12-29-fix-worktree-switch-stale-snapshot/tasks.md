# Tasks

## 1. Snapshot directory field (model + server)

- [x] 1.1 Install plugin deps for the fresh worktree: `mise exec -- bun install` in `.opencode/plugins/openspec`; verify `bun test` runs there and the existing suite is green.
- [x] 1.2 Add required `directory: string` to all three `Snapshot` kinds in `src/state.ts`, require it in `isSnapshot`, and have `deriveState` set it from a new directory argument; thread that argument through `startPoller` in `src/poller.ts` (a `directory` option) and pass `ctx.location.directory` from `src/index.ts`. Extend `state.test.ts` (stamped `ok`/`no-root`/`cli-unavailable` pass; a snapshot without a directory is rejected as malformed), update `poller.test.ts` fixtures and assert published snapshots carry the directory. Verify `bun test src/state.test.ts src/poller.test.ts` and a clean `tsc --noEmit` — the clean typecheck is what proves every snapshot exit (get return, worktrunk toggle/remove republish, poller publish) carries the field.

## 2. Store adoption guard (TUI)

- [x] 2.1 Guard the `fetchOnce` success path in `src/tui.tsx`: adopt only when `isSnapshot(value)` and `value.directory` equals a fresh `getLocation()?.directory` read at resolution time; on mismatch, malformed value, or unknown panel directory, clear `pendingGet` and schedule the existing `retryMs` retry under the current `!superseded && !stopped && myEpoch === epoch` guards. Update the file's snapshot fixtures to carry a directory and add cases: a mismatched get is discarded and retried, a matching get is adopted, and a malformed get now retries instead of silently stopping the store. Verify `bun test src/tui.test.ts`.
- [x] 2.2 Add the remaining spec scenarios to `tui.test.ts`: a mismatched get followed by a matching `updated` event applies the event's snapshot, and a get resolving while the panel's directory is unknown is discarded. Verify `bun test src/tui.test.ts`.

## 3. Verification and review

- [x] 3.1 Full gate in `.opencode/plugins/openspec`: `bun test` and `tsc --noEmit` both green.
- [x] 3.2 Review the finished code via the ponytail-review skill and address every finding.
- [x] 3.3 Review the finished code via the caveman-review skill and address every finding.

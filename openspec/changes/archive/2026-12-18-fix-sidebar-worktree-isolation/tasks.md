# Tasks

## 1. Snapshot store isolation
- [x] 1.1 In `.opencode/plugins/openspec/src/tui.test.ts`, give the store fakes a matching location on both sides (the fake RPC's `emit` carries a location and the stores under test are created with the same location) and add the cases: an event from another directory is ignored while a `get()` is pending and the `get()` result still populates the signal; an event from the store's own directory is applied; an event without a location is ignored; a store without a location ignores events that carry a location; a foreign event during the retry backoff after a rejected `get()` is ignored and the retry still populates the signal. Verify the new ignore cases fail against the current code and the own-directory case passes with `bun test src/tui.test.ts`.
- [x] 1.2 In `.opencode/plugins/openspec/src/tui.tsx`, add the host's `location` field to the `updated` event type in `SnapshotRpc` and guard the handler in `createSnapshotStore`: apply the event only when the event's and the store's `location.directory` are both present and equal, returning before the handler touches `superseded` or the retry timer. Verify with `bun test src/tui.test.ts`.

## 2. Frame coverage
- [x] 2.1 In `.opencode/plugins/openspec/src/tui.render.test.tsx`, add a Plugin setup frame test with a located fake context and a fake RPC that captures the `updated` handler. After the initial `get()` renders, assert that emitting an event from another directory leaves both the sidebar panel and footer unchanged, then that emitting an event from the panel's own directory re-renders them. Verify with `bun test src/tui.render.test.tsx`.

## 3. Verification and review
- [x] 3.1 Run `bun test` and `tsc --noEmit` from `.opencode/plugins/openspec` and confirm every headless test and the typecheck pass.
- [ ] 3.2 Manual check on the current host: open two OpenCode sessions in two git worktrees that have different active proposals, change proposals in either worktree, and confirm that each sidebar lists only its own worktree's proposals. Record the result in the pull request.
- [x] 3.3 Review the finished implementation with the `ponytail-review` skill, address every issue found, and rerun the tests and typecheck.
- [x] 3.4 After the ponytail review, review the implementation with the `caveman-review` skill, address every issue found, and rerun the tests and typecheck.

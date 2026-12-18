# Tasks

## 1. Launcher logic

- [ ] 1.1 Add `launcher.ts` with the pure mapping `ready-to-apply`/`ready-for-verification`/`ready-to-archive` → (`apply`/`verify`/`archive`, `openspec-apply-change`/`openspec-verify-change`/`openspec-archive-change`) and the prompt payload builder (`text: "openspec <verb> <name>"`, `skills: [{ id }]`), returning no action for every other state; verify `launcher.test.ts` passes for all nine states and the payload shape
- [ ] 1.2 Add the click handler factory to `launcher.ts`: read click-time session status; send immediately when idle and the (`verb`, `name`) pair has no queued key; when idle and the pair is still keyed, no-op and delete only that key (a still-queued launch is never duplicated; a stale key costs at most one click); when running, send with `delivery: "queue"` only if the pair is not already queued; no-op on missing `sessionID` or unavailable `session.prompt`; verify `launcher.test.ts` covers queue-once-per-pair, idle-click-on-queued-pair-no-op-plus-key-expiry, different-pair-still-queues, immediate-send-when-idle-and-unqueued, and both no-op guards using spy client/data

## 2. Sidebar rendering

- [ ] 2.1 In `tui.tsx`, give the three ready labels the success-base color (rename `barColor` → `successBase` for its two callers) and an `onMouseDown` that calls the new optional `onReadyAction(action, changeName)` prop, threaded from `PanelContent` through `proposalRow`; verify `tui.render.test.tsx` asserts ready labels render success-colored and clickable while every other label stays muted with no handler, and that existing render tests pass unchanged
- [ ] 2.2 Wire the `sidebar.content` slot render closure to build `onReadyAction` from the slot's `sessionID`, `context.client`, `context.data`, and the launcher factory; verify `tsc --noEmit` passes and a `tui.test.ts` case exercises the wired handler end-to-end with a spy `client` asserting one `session.prompt` call with the expected `sessionID`, `text`, `skills`, and `delivery`

## 3. Context and gate

- [ ] 3.1 Update the `openspec/config.yaml` project-context sentence "The UI is read-only: no write or archive actions from it" to the launcher framing (UI never writes directly; ready labels start session turns running bundled skills); verify `openspec validate click-on-ready-action --strict` still passes
- [ ] 3.2 Run the CI gate locally in `.opencode/plugins/openspec`: `mise exec -- bun test` and `mise exec -- bun x tsc --noEmit`; verify both are green

## 4. Reviews

- [ ] 4.1 Review the finished diff via the ponytail-review skill, address every finding, and verify the section 3 gate is green again
- [ ] 4.2 Review the finished diff via the caveman-review skill, address every finding, and verify the section 3 gate is green again

## Workflow follow-up

- Archive the change after the reviews are satisfied, and verify the archived result.
- Comment the change path on issue #35 so the issue links back to its proposal.

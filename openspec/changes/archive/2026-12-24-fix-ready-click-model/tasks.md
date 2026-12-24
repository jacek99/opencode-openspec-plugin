# Tasks

## 1. Launcher model commit

- [x] 1.1 Extend `LauncherDeps` in `.opencode/plugins/openspec/src/launcher.ts` with the prompt's model selection (`model()` → `{providerID, modelID, variant?}`), the session model commit (`switchModel({sessionID, model: {id, providerID, variant?}})`) and a notify sink (`notify(message)`); map `modelID` → `id` and pass `variant` through; update the existing `launcher.test.ts` cases to await the commit+prompt chain (the prompt no longer fires synchronously on click) and verify `bun test src/launcher.test.ts` passes
- [x] 1.2 Make the click refuse to start a turn when the host exposes no model selection or no session model commit: no prompt call, and `notify` carries a message telling the user to run `/update`; verify `launcher.test.ts` covers the missing-selection and missing-commit cases (no prompt sent, one toast, the `/update` hint in the text)
- [x] 1.3 Commit the selected model before the prompt on the launch path, for the immediate send and the queued send alike: the commit is awaited, the prompt is sent only after it resolves, and a `(verb, change)` dedupe key is registered synchronously at click time over the whole commit+prompt chain so a second click on the same pair still adds nothing; verify `launcher.test.ts` asserts the call order (commit before prompt), the queued case committing at click time, and the existing queue/dedupe cases still green
- [x] 1.4 Release the dedupe key when the chain rejects so the next click retries, and start no turn when the commit fails: `notify` carries the error and no prompt is sent; verify `launcher.test.ts` covers the failing-commit case (error toast, no prompt) and the retry case (the next click commits and sends again)
- [x] 1.5 Launch without a commit when the prompt has no model selected (`model()` returns `undefined`): the turn still starts and no commit is issued; verify `launcher.test.ts` covers it

## 2. TUI wiring

- [x] 2.1 Wire the three new deps in the `sidebar.content` slot closure in `.opencode/plugins/openspec/src/tui.tsx` — the model selection from `context.ui.model`, the commit from `context.client.session`, the toast from `context.ui.toast.show` — guarding both host calls so a host without them yields `undefined` rather than a crash; verify `mise exec -- bun x tsc --noEmit` passes
- [x] 2.2 Cover the wired handler in `.opencode/plugins/openspec/src/tui.test.ts`: a click issues one `session.switchModel` call with the prompt's model and then one `session.prompt` call with the existing payload, and a host without the model APIs issues no prompt call and shows one toast; verify `bun test src/tui.test.ts` passes

## 3. Documentation

- [x] 3.1 Add one sentence to `README.md` next to the ready-label section stating that a click runs the turn on the model selected in the prompt; verify the sentence reads in place and names no internal API

## 4. Gate

- [x] 4.1 In `.opencode/plugins/openspec` run `mise exec -- bun install` (fresh worktree: `node_modules/` is not checked in), then `mise exec -- bun test` and `mise exec -- bun x tsc --noEmit`; verify both are green

## 5. Reviews

- [x] 5.1 Review the finished diff via the ponytail-review skill, address every finding, and verify the section 4 gate is green again
- [x] 5.2 Review the finished diff via the caveman-review skill, address every finding, and verify the section 4 gate is green again

## Workflow follow-up

- Archive the change after the reviews are satisfied, and verify the archived result.

# Tasks

## 1. Reset after successful removal

- [x] 1.1 In `tui.tsx`, extend the `onRemoveWorktrunk` success path: after the
  existing result toast, when `result.ok` is true call
  `context.ui.tabs.close(props.sessionID)` (the removed session's tab, even if the
  user switches tabs while the RPC is pending; ignore its `false` return for
  single-tab hosts) and then `context.ui.router.navigate({ type: "home" })`. Failed
  or refused removals and RPC errors keep the view exactly as today. Verify: the
  tests in 1.2 pass against this handler.
- [x] 1.2 Add ordered dependency-spy tests in `tui.test.ts` for the three reset
  cases: success closes the tab and navigates home; failure (and RPC rejection)
  calls neither and only toasts; a `false`-returning close (single-tab host) still
  navigates home. Also assert the reset path never calls any session-removal API
  (the moved session's history stays in the session list). Add a `TuiPlugin.setup` +
  `testRender` wiring case in `tui.render.test.tsx` that clicks the removal row and
  asserts `tabs.close` receives the removed session ID before home navigation.
  Verify: `cd .opencode/plugins/openspec && bun test` passes.

## 2. Final gate

- [x] 2.1 Run the full CI gate for the plugin. Verify:
  `cd .opencode/plugins/openspec && bun test && tsc --noEmit` both exit 0.

## Workflow follow-up

- Manual smoke in a live TUI: remove a recorded worktree, confirm the home screen
  appears and the moved session remains in the session list.
- Archive the change after review.

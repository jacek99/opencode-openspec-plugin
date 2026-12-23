# Tasks

Use the typescript skill for all TypeScript edits.

## 1. Server: awaited pull with timeout

- [x] 1.1 In `cli.ts`, export `spawnPiped` and extend `Exec` options with optional `timeoutMs`: start the timer before pipe reads, race the whole collect-and-exit operation, kill the child and resolve `{ stdout: "", exitCode: -1, stderr: "timed out" }` on expiry, handle late pipe rejections, and clear the timer on every settlement. Verify in `cli.test.ts` with `spawnPiped` running a generic long-sleeping command at `timeoutMs: 50` (fast sentinel result) plus a fast command with a longer timeout (normal result returns promptly).
- [x] 1.2 In `worktrunk.ts`, make `refreshUpstream` return `PullOutcome = { status: "pulled" | "skipped" | "failed"; error?: string }` and have `remove()` await it, attaching it as `pull` on `RemovalResult` (present when `ok: true`); pull call passes `timeoutMs: PULL_TIMEOUT_MS = 30000`, nonzero exit returns display-ready `git pull failed: ${firstLine(stderr || stdout)}`, and timeout returns `git pull timed out after 30s`; notices and skip conditions unchanged. Verify with `worktrunk.test.ts`: pulled, skipped (branch mismatch / undetectable default, including thrown gate checks), failed nonzero or thrown pull execution (exact prefixed error and notice), timeout (exact error), no refresh rejection after successful removal, and `pull` present on every ok result.
- [x] 1.3 In `rpc.ts`, extend the `removalSchema` passthrough validator to accept only `pulled | skipped | failed` for `pull.status` and a string `pull.error` when present. Verify with `rpc.test.ts`: every valid status and a missing `pull` validate; an unknown status or non-string `error` is rejected.

## 2. TUI: animated rows and closing sequence

- [x] 2.1 In `tui.tsx`, export pure helpers `spinnerChar(frame)` indexing `SPINNER_FRAMES` (⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏) with `frame % SPINNER_FRAMES.length` and the closing label builder `Closing session${".".repeat(1 + frame % 4)}`; add a plugin-level per-session `removalActivities` record with phases `in-flight | closing | failed`. Verify with unit tests covering all ten spinner frames, wraparound, and closing-dot cycles.
- [x] 2.2 Extend `createWorktrunkRemoval` deps with `sessionID`, `getActivity`, `setActivity`, `closeDelayMs = 1000`; ignore clicks while that session has activity, update/clear only its own entry, and follow design D3 (including closing for a legacy missing `pull`). Verify with `tui.test.ts` using a tiny `closeDelayMs`: every transition, exact failure text, missing-pull legacy success, repeat-click suppression, cross-session isolation, and home navigation when `closeTab` returns false.
- [x] 2.3 Extend `PanelContent` with trailing `activity?` and `frame = 0` params rendering the three rows per design D4 (failed row in `theme.text.feedback.error.base`); add the `<Show>`-gated ticking wrapper in the slot tree using `onAnimationTick(10, ...)`. Verify with `tui.render.test.tsx`: each row kind at explicit frames, error color, no row without activity, and activity surviving a re-mount (pre-set signal).

## 3. Full verification

- [x] 3.1 Run `mise exec -- bun install` in `.opencode/plugins/openspec`, then `bun test` and `tsc --noEmit` from that directory; all green with no skipped tests.

## 4. Review

- [x] 4.1 Run the ponytail-review skill over the full diff and address findings.
- [x] 4.2 Run the caveman-review skill over the full diff and address findings.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.

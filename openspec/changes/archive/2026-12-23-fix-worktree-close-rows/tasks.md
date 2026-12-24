# Tasks
Use the typescript skill for all TypeScript edits.

## 1. TUI: wrapping rows and label suppression

- [x] 1.1 In `tui.tsx`, switch the removal activity row's `<text>` in `removalActivityRow` from `wrapMode="none"` to `wrapMode="word"` (one renderer covers the in-flight, closing, and failed phases, expanded and collapsed). Verify with `tui.render.test.tsx`: a narrow-width render (e.g. width 30) shows the in-flight label `⠋ Removing worktree & pulling upstream...` wrapped at word boundaries with no line wider than the panel and the full text present, a long failed error line (e.g. `git pull failed: fatal: Not possible to fast-forward, aborting.`) wraps the same way, and the existing width-64 single-line assertions still pass unchanged.
- [x] 1.2 In `tui.tsx`, gate the `Remove worktrunk git worktree` label in `PanelContent` on the session's removal activity: render it only when `worktrunkRemove === true` AND the activity is `undefined` (refusal/failure-before-removal clears the activity, so the label returns for retry; a failed pull keeps it set, so the label stays hidden). Verify with `tui.render.test.tsx`: with a gated snapshot the label is absent while the activity row shows (in-flight, closing, and failed phases, with the row still rendering beside the absence), the label still renders with no activity, and the existing plugin-level re-mount test asserts the label returns after the removal resolves as refused.

## 2. Full verification

- [x] 2.1 Run `mise exec -- bun install` in `.opencode/plugins/openspec` (fresh worktree, deps gitignored), then `bun test` and `tsc --noEmit` from that directory; all green with no skipped tests.

## 3. Review

- [x] 3.1 Run the ponytail-review skill over the full diff and address findings.
- [x] 3.2 Run the caveman-review skill over the full diff and address findings.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.

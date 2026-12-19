# Tasks

## 1. Title markup

- [x] 1.1 Grep `.opencode/plugins/openspec/src` for `TITLE_EXPANDED`/`TITLE_COLLAPSED` usages; if only the sidebar title uses them, delete the constants. Replace the single title `<text>` in `PanelContent` with a wrapping row `<box onMouseDown={onToggle}>` holding `<text fg={theme.text.base}>{collapsed ? "▶" : "▼"}</text>` and `<text fg={theme.text.base}><b>OpenSpec</b></text>` (design.md decisions 1-3). Verify existing render tests still pass: `cd .opencode/plugins/openspec && bun test` shows the title-line cases green (visible text, colors, click target unchanged).
- [x] 1.2 If the existing collapse-toggle test dispatches mousedown on the old title text node, update it to click the title row box, and verify it passes (panel still toggles both ways).

## 2. Bold assertions

- [x] 2.1 In `tui.render.test.tsx`, add span-level assertions using `t.captureSpans()` and `createTextAttributes({bold: true})`: the `OpenSpec` span carries bold attributes and the triangle span does not, in both expanded and collapsed renders. Verify with `bun test` (new cases pass, no regressions).

## 3. Verification and review

- [x] 3.1 Run the full gate from the plugin dir: `bun test` and `tsc --noEmit` both pass (fresh worktree: run `mise exec -- bun install` first).
- [x] 3.2 Review the finished code with the ponytail-review skill and fix every issue it reports before considering the change done.
- [x] 3.3 Review the finished code with the caveman-review skill and fix every issue it reports before considering the change done.

## Workflow follow-up

- Archive the change after the reviews pass and the project's review requirements are satisfied.

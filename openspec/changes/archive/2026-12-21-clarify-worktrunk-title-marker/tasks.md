# Tasks

## 1. Setup

- [x] 1.1 In this fresh worktree, run `mise exec -- bun install` inside `.opencode/plugins/openspec` so test and typecheck runs work. Verify: the install exits successfully and `node_modules` exists.

## 2. Marker rename

- [x] 2.1 Change the title-suffix span in `.opencode/plugins/openspec/src/tui.tsx` from `(Worktrunk)` to `(worktrunk detected)`, keeping the muted italic styling and placement. Verify: the string swap is in place and no other live occurrence remains in the file.
- [x] 2.2 Update the marker assertions in `.opencode/plugins/openspec/src/tui.render.test.tsx` (the `worktrunk title marker` describe and the move-into-worktree test) to `(worktrunk detected)`. Verify: `mise exec -- bun test` passes with those tests green.

## 3. Final checks

- [x] 3.1 Run the full headless gate: `mise exec -- bun test` and `bunx tsc --noEmit` in `.opencode/plugins/openspec`. Verify: both pass.
- [x] 3.2 Sweep for leftovers: `grep -rn "(Worktrunk)" .opencode/plugins/openspec/src`. Verify: no occurrences remain (main specs update at archive sync; change docs quote the old string on purpose).
- [x] 3.3 Review the finished code via the ponytail-review skill (.agents/skills/ponytail-review); address any issue found before declaring the change done.
- [x] 3.4 Review it via the caveman-review skill (.agents/skills/caveman-review); address any issue found before declaring the change done.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.

# Tasks

## 1. Gate logic and stamp

- [x] 1.1 Add the pure parser `removalSafe(stdout)` to `worktrunk.ts` (design decision 1:
      trim the trailing newline, then one output line, header contains `...`, bracket suffix
      contains no `ahead`) and verify `worktrunk.test.ts` unit cases pass over verbatim
      `\n`-terminated fixture strings: clean+pushed (gitignored files never appear in the
      output), `[gone]`, `[behind N]`, and a branch name containing `ahead` with no bracket
      suffix (`## ahead-x...origin/ahead-x`) → true; never-pushed (no `...`), `[ahead N]`,
      dirty entry lines, detached HEAD, empty and garbage output → false.
- [x] 1.2 Extend `stamp()` in `worktrunk.ts`: inside the directory-exists branch, once the
      record is valid and the change has left the active proposal list, run the injected
      `gitStatus` exec (`status --porcelain=v1 --branch --untracked-files=normal`, cwd =
      record directory) and stamp `worktrunkRemove: true` only when `removalSafe` verifies,
      `worktrunkBlocked: true` otherwise; strip stale `worktrunkBlocked` on re-stamp; treat
      exec errors and nonzero exits as blocked. Give `worktreeHarness` a default clean+pushed
      `gitStatus` fake so the existing gate and remove tests keep passing. Verify
      `worktrunk.test.ts` gate cases: dirty, ahead, and never-pushed keep `worktrunkRemove`
      unset and set `worktrunkBlocked: true`; gone+clean opens the gate; the exec never runs
      while the change is active, no record exists, or the worktree directory is missing.
- [x] 1.3 Add `spawnGit` to `cli.ts` (the `spawnWt` shape) and wire it as the `gitStatus`
      dep in `index.ts`'s `createWorktrunkTrigger` call. Verify `mise exec -- bunx tsc
      --noEmit` passes in `.opencode/plugins/openspec`.

## 2. Snapshot transport

- [x] 2.1 Add `worktrunkBlocked?: true` to all three `Snapshot` variants in `state.ts` and
      validate it true-or-absent in `isSnapshot`, mirroring `worktrunkRemove`. Verify
      `state.test.ts`: a snapshot with `worktrunkBlocked: true` is accepted, `false` and
      `"yes"` are rejected.

## 3. TUI hint

- [x] 3.1 Render the hint in `PanelContent` (`tui.tsx`): when
      `snapshot.worktrunkBlocked === true`, a muted `(commit & push to enable worktree
      removal)` row in the removal label's slot, no click handler, expanded panel only.
      Verify `tui.render.test.tsx` frame assertions: the hint renders under the title with
      the removal label absent, gives way to the label when the gate opens, and renders
      nothing while the change is active or integration is tier 3/toggled off.

## 4. Full suite and reviews

- [x] 4.1 Integration check: run `mise exec -- bun test` and `mise exec -- bunx tsc
      --noEmit` in `.opencode/plugins/openspec` and verify both are green with no test
      skipped.
- [x] 4.2 Review the finished code with the ponytail-review skill
      (.agents/skills/ponytail-review) and fix every issue it finds.
- [x] 4.3 Review the finished code with the caveman-review skill
      (.agents/skills/caveman-review) and fix every issue it finds; any issue found at the
      end of coding must be addressed before the change is considered done.

## Workflow follow-up

- Archive the change after the review tasks pass — the delta folds into the main
  `worktrunk-integration` spec.
- Verify the archived result: `openspec show worktrunk-integration --type spec` carries
  the extended gate wording and the new hint requirement.

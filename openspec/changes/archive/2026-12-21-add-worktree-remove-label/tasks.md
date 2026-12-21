# Tasks

Apply this change from the worktrunk worktree on branch
`feature/#1-add-worktree-remove-label` (the `add-` → `feature/` branch-naming rule
from `worktrunk-integration`); this proposal is already authored there.

## 1. Pin the two open contract details

- [x] 1.1 Read `SessionDomain.move` typings and the existing status-label click
  precedent in `tui.tsx`; record in code comments how the removal handler must order
  the move (await vs safe-boundary) and how the TUI obtains the session id for the
  RPC call. Verify: no unknown ordering/context assumption remains in the removal
  code written later.
- [x] 1.2 Verify in a scratch git repo that `wt remove <branch> -y --format json`
  refuses branches with unmerged or unpushed commits without `--force`, and record
  the outcome in design.md Open Questions; if wt deletes them instead, note the
  merged/unpushed guard the removal handler must add. Verify: outcome recorded and
  the handler's guard decision is explicit.

## 2. Metadata blob and gate

- [x] 2.1 Extend `worktrunk.ts` to persist `{ branch, directory, changeName,
  homeDirectory }` under key `worktrunk:record:<worktree-directory>` at successful creation,
  read it at stamp time, and clear stale records whose directory no longer exists.
  Verify: `worktrunk.test.ts` cases — record written at creation, readable with no
  in-memory state, stale record cleared — pass under `mise exec -- bun test`.
- [x] 2.2 Add the removal-gate snapshot field(s) to `state.ts` (validated by
  `isSnapshot`) and stamp them in `index.ts` at `get`/`onSnapshot`: open only when the
  session directory is a recorded worktree whose `changeName` is absent from the
  active proposal list. Verify: `state.test.ts` + `worktrunk.test.ts` gate cases
  (archived opens, still-active closes, unrecorded directory never gates) pass.

## 3. Removal action (server)

- [x] 3.1 Implement the removal action in `worktrunk.ts`: move the session to the
  recorded `homeDirectory` (fallback: canonical default checkout; abort on move
  failure), then remove via tier 1 `ctx.worktree.remove({ directory, force: false })`
  or tier 2 `wt remove <branch> -y --format json` + worktree refresh; on success clear
  the record, republish the snapshot, and toast; on dirty refusal / move failure /
  wt missing toast the failure and keep the label. Verify: `worktrunk.test.ts` cases
  for tier-1 success, tier-2 success, move-home fallback, move-failure abort,
  dirty-worktree refusal, wt-missing — pass with injected fakes.
- [x] 3.2 Expose the action as a Standard-Schema-validated RPC method in `rpc.ts` and
  bind it in `index.ts`. Verify: `rpc.test.ts` method cases (valid payload forwarded,
  invalid payload rejected, error envelope on action failure) pass.

## 4. Sidebar label (TUI)

- [x] 4.1 Render the actionable `Remove worktrunk git worktree` label under the title
  line in `tui.tsx` when the stamped gate field is present, wired to call the removal
  RPC with the session id per 1.1; absent otherwise, including collapsed/closed-gate
  states. Verify: `tui.render.test.tsx` testRender frames — label present when gate
  open, absent when closed, absent for unrecorded sessions — pass.

## 5. Integration gate

- [x] 5.1 Run `mise exec -- bun test` and `mise exec -- bun tsc --noEmit` in
  `.opencode/plugins/openspec` with zero failures, and cross-check every scenario in
  `specs/worktrunk-integration/spec.md` (this change's delta) has a covering test
  including error and empty states. Verify: both commands exit clean and the
  scenario-to-test list is complete.

## 6. Reviews

- [x] 6.1 Review the finished code with the ponytail-review skill and fix everything
  it finds. Verify: review report lists no unresolved issue.
- [x] 6.2 Review the finished code with the caveman-review skill and fix everything it
  finds. Verify: review report lists no unresolved issue.

## Workflow follow-up

- Archive the change after reviews pass and the user confirms.
- After archive, the new removal label itself becomes the in-app path to remove this
  worktree.

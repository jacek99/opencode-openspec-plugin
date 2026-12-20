# Tasks

## 1. Runner accepts the `skipped` artifact status

- [x] 1.1 In `.opencode/plugins/openspec/src/runner.ts`, add `skipped` to the artifact-status type and the known-status allowlist so the CLI's `skip_specs` report parses and is carried as reported. Verify: `mise exec -- bun tsc --noEmit` in `.opencode/plugins/openspec` passes.
- [x] 1.2 Update `runner.test.ts`: an artifact reported as `skipped` parses and appears in the output unchanged; a genuinely unknown artifact status still makes the runner answer `cli-unavailable` (fail-closed drift detector unchanged). Verify: `mise exec -- bun test` passes.

## 2. State ladder treats `skipped` as satisfied

- [x] 2.1 In `.opencode/plugins/openspec/src/state.ts`, change the planning-artifacts readiness predicate from "every core artifact is done" to "done or skipped"; task-driven paths are unchanged. Verify: `mise exec -- bun tsc --noEmit` passes.
- [x] 2.2 Update `state.test.ts`: a change with proposal, design, and tasks artifacts done and specs skipped derives `ready-to-apply` (not `drafting`); artifacts still missing keep deriving `drafting`; complete tasks still derive `ready-to-archive` regardless of artifact statuses. Verify: `mise exec -- bun test` passes.

## 3. Full headless gate

- [x] 3.1 Run the complete suite in `.opencode/plugins/openspec`: `mise exec -- bun install` (fresh worktree guard), `mise exec -- bun test`, `mise exec -- bun tsc --noEmit`. Verify: all green.

## 4. Reviews

- [x] 4.1 Review the finished code via the ponytail-review skill (`.agents/skills/ponytail-review`); address every finding.
- [x] 4.2 Review the finished code via the caveman-review skill (`.agents/skills/caveman-review`); address every finding.

## Workflow follow-up

- Apply this change from a `bug/`-prefixed worktree per the worktrunk-integration branch-naming rule (the name contains `fix`).
- Archive the change after the reviews pass; verify the archived result.

# Tasks

## 1. Setup

- [x] 1.1 Run `mise exec -- bun install` in `.opencode/plugins/openspec` and verify it completes so the fresh worktree can run headless tests and typechecking.

## 2. Worktrunk disable guard

- [x] 2.1 Add regressions for in-memory-off and persisted-off triggers, await the existing toggle seed, and gate creation in `worktrunk.ts`; verify no lookup, spawn, toast, or move occurs with `mise exec -- bun test src/worktrunk.test.ts`.

## 3. CLI contract enforcement

- [x] 3.1 Pass the startup `CliStatus` through `index.ts` into `openspecRunner`, return `cli-unavailable` before spawning when it is unavailable, and verify the no-spawn behavior with `mise exec -- bun test src/runner.test.ts src/cli.test.ts`.
- [x] 3.2 Add wrong-type and malformed-envelope fixtures for every consumed list/status field, implement the runtime guards while preserving compatible extra fields and missing concurrent status entries, and verify with `mise exec -- bun test src/runner.test.ts src/state.test.ts`.

## 4. Queued-launch retry

- [x] 4.1 Add rejection regressions for immediate idle retry and stale rejection isolation, track queued prompt identity in `launcher.ts`, preserve successful queue dedupe, and verify with `mise exec -- bun test src/launcher.test.ts`.

## 5. Most-current fallback

- [x] 5.1 Replace the contradictory absent-mark expectation and cover newer-absent, only-absent, and empty-fetch cases; restrict head-mark selection to fetched names in `state.ts` and verify with `mise exec -- bun test src/state.test.ts src/poller.test.ts`.

## 6. Verification and review

- [x] 6.1 Run `openspec validate fix-audit-runtime-contracts --strict`, `mise exec -- bun test`, and `mise exec -- bunx tsc --noEmit`; verify strict validation, all tests, and typechecking pass.
- [x] 6.2 Review the finished change with the `ponytail-review` skill, address every issue found with its focused regression coverage, and rerun the affected tests.
- [x] 6.3 After the ponytail review is resolved, review the finished change with the `caveman-review` skill, address every issue found with its focused regression coverage, and rerun the affected tests before considering the change done.

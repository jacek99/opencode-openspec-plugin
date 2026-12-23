# Tasks

## 1. Single creation route

- [x] 1.1 Delete `createTier1` and the `worktreeCreate` dependency from `CreateDeps`, and route both tiers through the existing `wt switch --create` path in `worktrunk.ts`. Verify the tier-1 creation test asserts the `wt` spawn (and no host worktree-API call) and `mise exec -- bunx tsc --noEmit` is clean.

## 2. Verified-additive guard

- [x] 2.1 Add the post-creation directory check between the shared creation step and the record write / toast / session move in `start()`: compare realpaths of the returned directory, the canonical main checkout, and the session's current directory, and reject on any equality, throwing into the existing creation-failure degrade path. Verify new unit tests cover: guard rejects the canonical checkout, guard rejects the session's own directory, an aliased path to the canonical checkout is still rejected, a reused feature worktree is accepted, and the CLI returning no directory degrades — and the existing creation tests still pass.
- [x] 2.2 Verify each degrade case leaves no side effects: no record written, no toast, session not moved, failure logged. Verify by assertion in the same unit tests (fake storage/toast/move counters stay empty).

## 3. Tier classification gating

- [x] 3.1 Gate tiers 1 and 2 on the `wt` CLI being on PATH in `classify()`: tier 1 = CLI present plus strategy or plugin evidence; tier 2 = CLI present only; tier 3 otherwise. Verify unit tests for all five classification scenarios in the delta (registered + CLI → tier 1, plugin id + CLI without strategy → tier 1, CLI only → tier 2, CLI missing → tier 3 with and without host registration).

## 4. Integration checks

- [x] 4.1 Cross-check every delta scenario has a covering test (detection, creation route, guard accept/reject), then run the full gates: `mise exec -- bun test`, `mise exec -- bunx tsc --noEmit`, `openspec validate --changes` — all green.

## Workflow follow-up

- Start the apply phase explicitly; implementation happens there, not in this planning phase.
- Archive the change after the project's review requirements are satisfied, then verify the archived result.

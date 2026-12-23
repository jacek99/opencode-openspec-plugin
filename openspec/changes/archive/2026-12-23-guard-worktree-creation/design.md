# Design

## Context

`worktrunk.ts` has two creation routes: `createTier1` calls the host worktree API (`deps.worktreeCreate`), `createTier2` spawns `wt ...WT_ARGS` (`WT_ARGS` already pins `switch --create --no-cd -y --format json`) and parses the returned directory via `parseWtDirectory`. `classify()` promotes strategy/plugin evidence to tier 1 even when the `wt` CLI is missing. `start()` already skips sessions under the canonical checkout (`underCanonical`) or inside a foreign worktree entry (`insideForeignEntry`), and wraps creation in the existing failure-degrade path (log only, no toast/record/move). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Both tiers create through the single existing `createTier2` path.
- A verified-additive guard between creation and record/move, using inputs already in `CreateDeps` (`projectCanonical`, `sessionDirectory`).
- Tier 1/2 classification requires the `wt` CLI on PATH.

**Non-Goals:**
- Detecting or repairing a home checkout that is already overtaken.
- Changing removal routing, the record format, the marker, or any TUI rendering.
- New dependencies or fallback creation routes.

## Decisions

1. **Delete the tier 1 host-API route, no fallback.** The host `worktree.create` route is exactly the creation path that carries no additivity guarantee; keeping it as a fallback would preserve the risk the guard exists to remove. Alternative (keep as degraded fallback) rejected with the user: without `wt` on PATH the integration is tier 3 and does nothing by design.
2. **The guard throws inside the shared creation step**, so a violation flows into the existing try/catch degrade path in `start()` — no new failure plumbing. Compare realpaths of the parsed directory, `projectCanonical`, and `sessionDirectory` before equality — never raw or merely normalized strings — so aliased paths cannot hide a home collision.
3. **`classify()` gates on `wtOnPath` first.** tier 1 = `wtOnPath && (strategy evidence || plugin evidence)`; tier 2 = `wtOnPath`; tier 3 = otherwise. Single boolean reorder of the existing checks.
4. **`worktreeRefresh` runs for both tiers** (already the last step of the creation path) — the tier distinction remains only for classification and removal routing.

## Risks / Trade-offs

- [Host-registered setups without the `wt` CLI drop to tier 3] → intended per the settled decision: the user manages worktrees manually; the system does nothing.
- [`wt switch --create` may return an existing worktree] → intended ("create if needed"); the guard rejects only home/current-directory collisions, never pre-existing feature directories.
- [Aliased paths could defeat the guard in both directions: a false negative moves the session into the canonical checkout (the exact bug this change prevents); a false positive rejects a legitimate worktree] → realpath all three paths before comparing; a false positive then degrades safely (logged), and the realpath comparison itself prevents the false negative.
- [Guard failure is silent to the user] → by design (existing D9 degrade); the log line carries the reason.

## Migration Plan

None: pure plugin-code change, no storage or protocol changes. Rollback = revert the commit.

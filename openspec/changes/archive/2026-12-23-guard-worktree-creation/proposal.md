# Proposal

## Why

The home checkout is the place the user returns to when a session ends, and the plugin must never put it at risk. Today creation has two routes (tier 1 host worktree API, tier 2 `wt switch --create`), and only the tier 2 route guarantees an *additive* result: a new worktree in a new directory. Any route that can resolve to the existing checkout — or any unverified creation result — can leave the default checkout occupied, which the user experiences as losing their default branch (incident: the home checkout was left on a feature branch and read as "default branch gone — MAJOR BUG").

## What Changes

- **Single creation route**: both tiers create worktrees exclusively through `wt switch --create`; the tier 1 host-worktree-API route and its `worktreeCreate` dependency are deleted (no fallback route).
- **Post-creation guard**: before moving the session or writing the record, the returned worktree directory MUST differ from the canonical main checkout and from the session's current directory. A violation follows the existing creation-failure degrade path: no toast, no session move, no record written, log only.
- **wt on PATH is a precondition for any active tier**: tier 1 = wt on PATH **and** (registered worktree strategy or worktrunk plugin evidence); tier 2 = wt on PATH only; tier 3 = everything else. Without the CLI the user is assumed to manage worktrees manually and the integration does nothing.
- Reuse stays allowed: `wt switch --create` may return an existing worktree for an existing branch ("create if needed"); the guard rejects only home/canonical collisions, never pre-existing feature directories.
- Removal routing is unchanged (tier 1 host API, tier 2 `wt remove`); this change is prevention only — no detection or repair of an already-overtaken home checkout.

These decisions were settled through the grilling skill: pin + verify (single `wt switch --create` route with an additivity check) over guard-only or repair approaches; wt-missing → treat as manual management (tier 3); verify failure reuses the existing degrade path; dead tier 1 route deleted rather than kept as fallback.

## Capabilities

### New Capabilities

_None — the guard belongs to the existing worktrunk integration capability._

### Modified Capabilities

- `worktrunk-integration`: "Worktrunk integration detection" changes (tier 1 and 2 both require the `wt` CLI on PATH; tier 3 covers everything else); "Proposal trigger starts worktree creation" changes (single creation route for both tiers, plus a new requirement that creation is verified additive: the returned directory never equals the canonical main checkout or the session's current directory).

## Impact

- `.opencode/plugins/openspec/src/worktrunk.ts`: `classify()` tier rules; `createTier1` deleted; `createTier2` becomes the single creation path; `CreateDeps` loses `worktreeCreate`; `start()` gains the post-creation directory check between creation and record/session-move.
- Tests: `.opencode/plugins/openspec/src/worktrunk.test.ts` — tier classification cases, creation route cases, guard accept/reject cases through the existing deps-fake harness.
- No host API, schema, or storage-format changes; removal flow untouched.

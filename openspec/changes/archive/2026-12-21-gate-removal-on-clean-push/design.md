# Design

## Context

`createWorktrunkTrigger.stamp()` (`worktrunk.ts`) computes today's removal gate: a valid
record whose directory exists and whose change name is absent from the snapshot's active
proposal list → stamp `worktrunkRemove: true`. Git state is never consulted — a dirty
worktree only fails later, at click time. All effects are injected (`WorktrunkTriggerDeps`),
with `Exec` (`cli.ts`) the established shell-out pattern (`spawnCli`, `spawnWt`) and
`worktrunk.test.ts`'s `worktreeHarness` driving fakes. The snapshot crosses the RPC trust
boundary through `isSnapshot` (`state.ts`), which validates `worktrunkRemove` as
true-or-absent; `PanelContent` (`tui.tsx`) renders the clickable label in the expanded
panel. Poll cycle is 10 s; OpenCode has no file-content events.

## Goals / Non-Goals

**Goals:**

- The gate verifies git state at snapshot time, in the worktree, fail-safe closed.
- One new snapshot field carries "archived but git-blocked" so the TUI shows the hint.

**Non-Goals:**

- No new RPC methods or events — the hint is render-only; the click path is unchanged.
- No state-specific hint texts — one string covers dirty, unpushed, mixed, undeterminable.
- No forced removal — `remove()`'s existing refusals stay as the click-time race guard.
- No network or forge integration — push detection reads local refs only.
- No ignored-file gating — gitignored files (`node_modules`, build output) never appear in
  `git status` and are by definition not meant for commit.

## Decisions

1. **One git exec at stamp time: `git status --porcelain=v1 --branch
   --untracked-files=normal`, cwd pinned to the recorded worktree.** The explicit
   `--untracked-files` pins the default: the bare command honors `status.showUntrackedFiles`
   (verified live), which would hide untracked files and open the gate. Verified live
   against git 2.x: the header line alone distinguishes every state — `## branch` (never
   pushed), `## b...u` (pushed), `## b...u [ahead N]` (unpushed), `## b...u [gone]` (remote
   branch deleted after push), `## b...u [behind N]` (pushed); any line beyond the header is
   a staged, unstaged, or untracked change. Gate rule: open iff exactly one line, the header
   contains `...`, and its bracket suffix does not contain `ahead`. Detached HEAD
   (`## HEAD (no branch)`) has no `...` → closed.
   Alternatives: `git rev-list @{upstream}..HEAD` needs a second exec and still errors
   without an upstream; `--porcelain=v2 --branch` drops `branch.ab` in the `[gone]` case,
   so v1's single header is the simpler, complete parse.
2. **`[gone]` counts as pushed** (grilling Q2a): upstream config only exists because a push
   created it, and the deleted-remote case is the merged-PR flow the label exists for.
   `wt remove` retains unmerged branches regardless, so committed work survives either way.
3. **Fail-safe: exec error, nonzero exit, or unparseable output → blocked** (hint shows).
   The label requires positive verification; broken git can never unlock removal.
4. **New `gitStatus: Exec` dep on `WorktrunkTriggerDeps`, wired to `spawnGit` in `cli.ts`**
   (the `spawnWt` shape: pinned cwd, piped stdout/stderr, exit code). It runs only when a
   valid record exists, its directory exists, AND the change has left the active list —
   inside `stamp()`'s directory-exists branch, so a vanished worktree clears its record
   (existing behavior) instead of failing the exec. It never runs during normal proposal
   work. No cache window: one `git status` per stamp on a recorded, archived worktree is
   cheap at the 10 s poll; `reclassify`'s 5 s window is untouched.
5. **Snapshot gains `worktrunkBlocked?: true`** on all three variants, validated
   true-or-absent in `isSnapshot` exactly like `worktrunkRemove`, and stripped on re-stamp
   alongside the existing stale fields. Semantics: `worktrunkRemove: true` = archived AND
   clean AND pushed; `worktrunkBlocked: true` = archived but git-blocked; neither = change
   still active or unrecorded. No RPC/schema changes — `isSnapshot` already guards every
   transport path (get, `updated` event).
6. **TUI: the hint renders in the label's slot in `PanelContent`'s expanded branch**, muted
   via `theme.text.muted`, with no `onMouseDown` handler. Collapsed renders neither
   (matching the label today).
7. **A pure exported parse helper in `worktrunk.ts`** (e.g. `removalSafe(stdout): boolean`)
   so tests assert fixture strings without spawning git; gate tests override the injected
   exec via `worktreeHarness` like every existing removal test. It trims the trailing
   newline every real command output carries before counting lines — the exec returns
   untrimmed stdout — so fixtures are verbatim `\n`-terminated output, not trimmed strings.

## Risks / Trade-offs

- [A huge worktree makes `git status` slow] → it runs at most once per 10 s poll, only for
  sessions in a recorded worktree whose change is archived; all other stamps skip the exec.
- [Upstream deleted manually without merging reads as pushed] → wt/host still refuse dirty
  worktrees and wt retains unmerged branches; committed work is not lost.
- [Squash-merge + remote branch delete leaves the local branch unmerged] → the gate still
  opens (the work reached the remote); `wt remove` retains the branch and the success toast
  already notes it.
- [After committing and pushing, the label appears only on the next poll] → up to ~10 s,
  the same latency the existing archived-change gate already accepts; the hint says what
  unlocks the label.

## Migration Plan

Server and TUI ship in one plugin version; `worktrunkBlocked` is additive and validated as
absent on old snapshots. No data to migrate; rollback is reverting the plugin version.

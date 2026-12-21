# Proposal

## Why

The sidebar's `Remove worktrunk git worktree` option appears as soon as the recorded
change leaves the active proposal list — without checking the worktree's git state.
Clicking it on a worktree with uncommitted changes fails with an error toast (observed:
unstaged changes refused), and removal would delete uncommitted and untracked files
along with the worktree. The option should only be offered when it can actually run.

## What Changes

- The removal gate gains git-state conditions, evaluated at snapshot time in the
  worktree directory: the option renders only when the worktree is **clean** (no
  staged, unstaged, or untracked entries in `git status --porcelain`) and **pushed**
  (the branch tracks an upstream with zero unpushed commits; `[ahead N]` hides the
  option, never-pushed hides the option).
- A remote branch deleted after pushing (`[gone]` — the PR-merged-with-GitHub-
  auto-delete flow) **counts as pushed**, so the merge → archive → clean-up flow still
  offers removal. Settled by grilling (Q2a).
- Any status entry blocks, including untracked files — "everything added, committed
  and pushed". Settled by grilling (Q1a). Gitignored files (`node_modules`, build
  output) do not block: they are not meant for commit and would otherwise lock every
  worktree.
- While the change has left the active list but the worktree is still dirty or
  unpushed, the label's slot shows a muted, non-actionable hint reading
  `(commit & push to enable worktree removal)` instead. Settled by grilling (Q3b,
  Q4a). No hint while the change is still active, and the hint follows the label's
  existing visibility rule (integration tier 1/2, toggle enabled).
- The existing removal refusal paths stay unchanged as the click-time race guard.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `worktrunk-integration`: the "Completed-change removal gate" requirement gains
  clean-and-pushed conditions (the gate no longer opens on archived-change state
  alone), and a new "Blocked-removal hint" requirement covers the muted hint shown
  while the gate is closed for git reasons.

## Impact

- `.opencode/plugins/openspec/src/worktrunk.ts` — `stamp()` gate extension, a new
  injected git-status dependency, and a pure parse helper for `git status
  --porcelain=v1 --branch` output.
- `.opencode/plugins/openspec/src/cli.ts` — a `spawnGit` exec following the
  `spawnWt` pattern.
- `.opencode/plugins/openspec/src/index.ts` — dependency wiring.
- `.opencode/plugins/openspec/src/state.ts` — `Snapshot` gains
  `worktrunkBlocked?: true`; `isSnapshot` validates it like `worktrunkRemove`.
- `.opencode/plugins/openspec/src/tui.tsx` — the hint row in `PanelContent`.
- Tests: `worktrunk.test.ts` (gate cases, parse cases, git-failure fail-safe),
  `state.test.ts` (validator), `tui.render.test.tsx` (hint rendering and
  non-clickability).

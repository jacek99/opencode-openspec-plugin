# Proposal

## Why

When a proposal finishes in a worktrunk-created worktree, the session ends up in a folder the user cannot clean up from: after archiving (or abandoning) the change and closing OpenCode, the terminal is back in the default-branch checkout, so `wt remove` cannot target the worktree — the user must manually `wt switch` into the worktree and remove it there. The worktree outlives its purpose with no in-app path to remove it.

## What Changes

- Persist a `worktrunk:record:<worktree-directory>` metadata blob at worktree-creation time: `{ branch, directory, changeName, homeDirectory }` (survives restart; cleared on successful removal). The `record:` infix keeps it distinct from the toggle key `worktrunk:<directory>`, which would collide once the session lives in the worktree.
- Gate a new "Remove worktrunk git worktree" action on the change that the worktree was created for no longer being in the active proposal list (covers archive and delete/abandon; observed via the existing 10 s poll).
- Surface an actionable `Remove worktrunk git worktree` label under the `OpenSpec (Worktrunk)` sidebar title, only when the session directory is a tracked plugin-created worktree AND the gate is open. Never shown pre-gate.
- On click: move the session back to the persisted home directory (fallback: the project's canonical default checkout when the blob is missing/corrupt after a restart), then remove the worktree — tier 1 via `ctx.worktree.remove({ directory, force: false })`, tier 2 via `wt remove <branch> -y --format json` + `worktree.refresh` (mirrors the creation routes) — clear the blob, republish the snapshot (label gone), and toast success.
- Removal failures toast explicitly (dirty worktree refused without force and label stays for retry; move-back failure aborts removal; `wt` missing). Creation-time silent degradation is unchanged.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `worktrunk-integration`: adds requirements for persisting worktree metadata at creation, the archived-change removal gate, the actionable sidebar label, and the click-through session-move + worktree-removal flow with its failure handling.

## Impact

- `.opencode/plugins/openspec/src/worktrunk.ts` — metadata blob read/write; gate evaluation at stamp time; removal action (tier 1 host `worktree.remove`, tier 2 `wt remove` spawn) with session move-back ordering.
- `.opencode/plugins/openspec/src/index.ts` — new RPC handler for the removal action; stamping the gate/label state onto snapshots.
- `.opencode/plugins/openspec/src/rpc.ts` — new removal method + any new payload fields (Standard Schema validated).
- `.opencode/plugins/openspec/src/state.ts` — snapshot field(s) for the removal label (dumb-TUI: presence decides render).
- `.opencode/plugins/openspec/src/tui.tsx` — render + click wiring of the actionable label.
- Tests: `worktrunk.test.ts`, `rpc.test.ts`, `state.test.ts`, `tui.render.test.tsx` — gate open/closed, blob persistence/restart fallback, click flow, dirty-worktree refusal, wt-missing failure, label render frames.
- No new dependencies; shells out to the already-required `wt` CLI for tier 2 only.

## Grilling answers (settled design decisions)

1. **Surface the remove action in-app rather than only displaying a shell command** — settled after briefly preferring "just show the command, simpler": the label is actionable (one click runs it), because the command is otherwise unreachable at quit time and the terminal lands in the wrong folder.
2. **Rejected: `opencode` shell wrapper for cd-on-exit.** A subprocess cannot change its parent shell's directory; `wt`'s shell integration is a wrapper function that plugin spawns bypass. It would need a per-shell install matrix (bash/zsh/PowerShell), OpenCode has no session-exit hook, and it is untestable headless.
3. **Rejected: toast-only and auto-removal.** Toasts last ~3 s (gone by quit time); auto-removal on archive is too destructive.
4. **Gate: change-name-based, not archive-event-based.** The gate opens when the worktree's `changeName` is no longer in the active proposal list — literal archive-command detection is unobservable from the plugin; the name-based gate covers archive AND delete/abandon with one-cycle (≤10 s poll) latency.
5. **Explicit failure handling.** A user-clicked action must not degrade silently (unlike creation): dirty worktree → refusal toast, label stays for retry; move-back failure → abort removal; `wt` missing → failure toast.

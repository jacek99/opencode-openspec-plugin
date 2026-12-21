# Design

## Context

The worktrunk integration (archived `add-worktrunk-integration`) creates a worktree per
`openspec new change`, moves the session into it, and stamps `(Worktrunk)` on the
sidebar title. Removal is currently manual: after the change is archived or abandoned
and OpenCode closes, the terminal sits in the default checkout and `wt remove` cannot
target the worktree from there — the user must `wt switch` into the worktree and
remove it there. See proposal.md for the full motivation.

Everything this change needs already exists: the `createWorktrunkTrigger` service in
`worktrunk.ts` (tier classification, creation routes, storage access), the
snapshot-stamping seam in `index.ts` (`get` + `onSnapshot`), the Standard-Schema RPC
surface in `rpc.ts`, and the dumb-TUI sidebar in `tui.tsx` where clickable status
labels already start session turns.

## Goals / Non-Goals

**Goals:**
- One click in the sidebar removes a completed change's worktree and lands the session
  back in its home directory.
- The action appears only when it is safe-ish and meaningful (gate open), and survives
  restarts.
- Removal failures are explicit — the user clicked, so silence is a bug.

**Non-Goals:**
- No cd-on-exit for the user's terminal shell (rejected: a subprocess cannot change
  its parent shell's directory; wt's shell integration is a wrapper function that
  plugin spawns bypass; per-shell install matrix; OpenCode has no session-exit hook;
  untestable headless).
- No auto-removal on archive (too destructive).
- No change to creation-time silent degradation.
- No forced removal path (dirty worktrees keep their uncommitted work).

## Decisions

### D1 — Gate on proposal-list membership, not archive detection

The gate opens when the worktree record's `changeName` is no longer in the active
proposal list (the snapshot already carries it — zero extra CLI calls). Literal
archive-command detection is unobservable from the plugin; name-based absence covers
archive AND delete/abandon, at one poll cycle (≤10 s) latency. Evaluated server-side
at stamp time; the TUI stays dumb (field presence decides render).

Alternative rejected: hooking the archive lifecycle — OpenSpec archive runs as a
session turn, not a host event the plugin can observe.

### D2 — Metadata blob at creation, cleared on removal

One storage blob per worktree, key `worktrunk:record:<worktree-directory>` (same pattern as
the toggle key `worktrunk:<directory>`; the `record:` infix avoids the collision that
would occur once the session lives in the worktree and both keys share the directory),
value `{ branch, directory, changeName,
homeDirectory }`. Written where creation already succeeds; read at stamp time; cleared
only on successful removal. `homeDirectory` is the session directory at creation
time; if it is missing or invalid after a restart, fall back to the project's
canonical default checkout (the `underCanonical` helper already knows it).

Alternative rejected: in-memory tracking — dies on restart, exactly when the user
quits OpenCode and needs the label most.

### D3 — Actionable label under the title, presence-gated

A `Remove worktrunk git worktree` label renders directly under the title line only
when integration is tier 1 or 2 with the toggle enabled (same visibility rule as the
title marker), the session directory is a recorded worktree, AND the gate is open.
Clicking it calls one new RPC method. No palette command, no confirm dialog: the
action is refusal-safe by design (D6), but NOT reversible — removal deletes the
worktree and, in tier 2, its merged branch (verified `branch_outcome: deleted`).
The success toast confirms the worktree is gone and whether the branch was deleted or
retained (unmerged branches keep their branch).

### D4 — Session moves home before removal

The click handler moves the session back to `homeDirectory` (fallback: default
checkout) BEFORE removing the worktree, so the session never sits in a directory that
is about to be deleted. If the move fails, removal aborts and the label stays.

### D5 — Removal routes mirror creation routes

- Tier 1: `ctx.worktree.remove({ directory, force: false })` — host API, non-forced.
- Tier 2: spawn `wt remove <branch> -y --format json` from the home directory, then
  `worktree.refresh` — symmetric with the tier-2 creation route (`wt switch --create
  --no-cd -y --format json` + refresh). Branch-targeted (not path-defaulted) so the
  command works from any cwd; `-y` auto-confirms; non-forced keeps uncommitted work.
  Unmerged branches lose no commits: wt removes the worktree but retains the branch
  (`branch_outcome: retained_unmerged`, verified in task 1.2); only `-D`/`--force`
  would drop it and we never pass those.

On success: clear the blob, republish the snapshot (label disappears), toast success.

### D6 — Explicit failure contract

Dirty worktree → host API or wt refuses (non-forced) → toast the refusal, label
stays for retry. Move-back failure → abort removal. `wt` missing in tier 2 → toast.
This is deliberately different from creation's silent degradation: a user-clicked
action must not swallow errors.

### D7 — What we reuse (no new modules)

`worktrunk.ts` grows the blob read/write and a `remove` action on the existing
service; `index.ts` adds one RPC handler and two stamp fields; `state.ts` adds an
optional field; `tui.tsx` adds one label element next to the existing title marker;
tests extend the four existing files. No new dependencies, no new event names beyond
the existing `worktrunk-toast`.

## Verified host contract

- `WorktreeApi.remove` exists in @opencode/plugin 2.6.3 (`dist/effect/worktree.d.ts`):
  `WorktreeRemoveInput = { projectID: Project.ID; directory: AbsolutePath; force: boolean }`, returns
  `Effect<void>`; `WorktreeDomain extends WorktreeApi`.
- `SessionDomain` exposes `move`; SessionHooks has NO session-exit event (cd-on-exit
  is therefore not host-supported).
- `wt remove [BRANCHES]...` (wt 0.82.0) accepts a branch name from any checkout:
  verified in a scratch repo that `wt remove <branch> -y --format json` run from the
  main checkout removes the worktree and deletes the merged branch; bare `wt remove`
  from the main checkout fails ("The main worktree cannot be removed").
- Task 1.2 scratch-repo verification (wt 0.82.0): a DIRTY worktree is refused
  (exit 1, "Cannot remove worktree: ... has uncommitted changes", files survive); an
  UNMERGED branch's worktree IS removed but the branch is retained
  (`branch_outcome: "retained_unmerged"`, "to delete, run wt remove -D") — committed
  work survives without any plugin-side guard.
- Removal toasts ride the RPC RESULT, not a `worktrunk-toast` event: events are
  location-scoped, and after the session moves home the old location's events no
  longer reach the panel. The TUI click handler toasts the resolved `{ ok, message }`.
- OpenCode runs natively on Windows but WSL is the recommended path; tier-2 spawn
  keeps the existing `Bun.spawn` pattern which already handles the user's Linux env.
  Windows `wt` behavior stays out of scope until a Windows user reports it.

## Risks / Trade-offs

- [Gate latency] one poll cycle (≤10 s) after archive before the label appears →
  acceptable; user is still reviewing the archive result.
- [Blob orphans] a worktree removed by hand out-of-band leaves a stale blob → the
  removal click on a missing directory fails visibly; also add cheap liveness: if the
  recorded directory no longer exists, treat the record as stale and clear it at
  stamp time.
- [Move-back target gone] home directory deleted while working → fall back to the
  canonical default checkout (already computed for `underCanonical`).
- [Concurrent sessions] another session still working in the worktree when removal
  fires → out of scope; wt/host refusal on a checked-out branch is the safety net,
  and the failure toasts.
- [Tier-1 host remove may not delete the branch] unlike wt (which deletes the merged
  branch) → acceptable; branch cleanup is wt's job in tier-2 land, and tier-1 users
  chose the host-managed route.

## Open Questions (resolved during implementation)

- `session.move` promise semantics — RESOLVED (task 1.1): `SessionMoveInput = { sessionID;
  directory; delivery? }` returns a void Effect, so awaiting it applies the move. The
  removal handler awaits the move before removing the worktree, same as creation.
- How the TUI passes the current session id into the removal RPC — RESOLVED (task 1.1):
  `SidebarSlot` receives `props.sessionID` from the slot render input (the
  `createReadyActionLauncher` precedent); the RPC is dispatched with
  `{ location: context.location }`, matching `toggleWorktrunk`.

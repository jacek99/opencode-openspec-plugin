# Proposal

## Why

Worktrunk creation cuts the worktree branch from the main checkout's HEAD before the
openspec CLI's change scaffold exists, and nothing carries that scaffold into the
worktree afterwards. The just-created change is therefore invisible from the new
session directory — empty sidebar, `openspec status` reports "change not found" —
and planning artifacts written while the workflow resolves the old folder strand the
change in the main checkout. Observed live this session: `fix-removal-home-location`
was scaffolded in main, the session moved into the worktree, and the sidebar stayed
empty until the scaffold was carried over by hand.

## What Changes

- The worktrunk creation flow carries the CLI-written change scaffold directory
  (`openspec/changes/<changeName>/`) from the session's home directory into the
  created worktree: copy it into the worktree, then remove the home copy. The
  worktree's copy is the single source of truth; the change returns to main through
  the branch merge.
- The carry runs after the verified-additive guard and before the record write, the
  creation toast, and the session move, so a failed carry leaves no removal label
  pointing at a worktree the session never entered.
- Creation starts on the tool's before-phase, before the CLI has written anything, so
  the carry waits a bounded time (about two seconds) for the home scaffold to appear.
- When no scaffold directory ever appears in the home checkout — the normal state for
  store-based projects, where the CLI writes changes into the store repo — the carry
  has nothing to move and proceeds silently.
- A change name that is not a plain name (it contains `/`, `\`, or `..`) skips the
  carry entirely: no path is read, copied, or removed.
- A filesystem error during the copy or removal fails creation through the existing
  degrade path: no record, no toast, no session move, log only. The orphaned worktree
  is left in place — it may hold an untracked scaffold copy — degraded behaves like
  tier 3 and the user manages worktrees manually via `wt`; no best-effort removal.
- A creation already in flight ignores re-entry: the new-change command fires the
  trigger on both tool phases, and the second phase returns without a second
  worktree, carry, record, toast, or session move.
- The carry reads the scaffold at the nearest `openspec/` root at or above the
  session's directory, so a session started in a subdirectory of the checkout is
  carried too; the target is the worktree root's `openspec/changes/<changeName>/`.
- Only a fresh scaffold moves: a source that already holds artifacts (a re-run for an
  existing name, which the CLI refuses) is left in place, the skip is logged, and
  nothing is copied or removed.

## Decisions

Design questions were settled through grilling; answers recorded:

1. **Mechanism — move, not copy.** Copy the scaffold into the worktree, then remove
   the home copy: single source of truth, matching the manual fix applied this
   session. Copy-keep-both was rejected (divergent twins); having the agent re-run
   the CLI from the worktree was rejected (the invariant is not enforceable by the
   plugin).
2. **Carry failure fails creation.** The user accepted the orphaned worktree next to
   the still-home session over a log-and-proceed that silently reintroduces the
   stranding bug.
3. **Leave the orphaned worktree.** No best-effort removal before degrading; log
   only. Degraded behaves like tier 3.
4. **Wait for the scaffold.** Review found the trigger fires before the CLI writes,
   so the carry polls the home directory briefly instead of deciding "missing" on
   the first check. End-phase-only triggering and awaiting the end event were
   rejected: both move creation and the session move later, after the agent's next
   call.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `worktrunk-integration`: ADDED requirements — creation carries the change scaffold
  into the worktree (copy in, remove the home copy), waits a bounded time for it,
  silently proceeds when no home scaffold exists, skips the carry for an unsafe
  change name, and fails creation through the existing degrade path on a filesystem
  error, leaving the orphaned worktree in place.

## Impact

- `.opencode/plugins/openspec/src/worktrunk.ts`: a carry step in `start()` between
  `assertAdditiveCreation` and the record write; one new injected filesystem dep
  (a single move-shaped function) plus an optional wait-window number keep the module
  headless-testable.
- `.opencode/plugins/openspec/src/index.ts`: wire the dep to the filesystem
  (recursive copy including dotfiles, then remove the source directory).
- Tests in `.opencode/plugins/openspec/src/worktrunk.test.ts`: carry happy path
  (scaffold copied into the worktree, home copy removed, record and move proceed),
  scaffold that appears during the wait, missing-scaffold proceed, unsafe-name skip,
  filesystem-error degrade (no record, no toast, no move, orphan left), and the
  tier-3 no-op path (`wtOnPath: () => false`).
- No CLI, RPC, or schema changes; tier classification, branch naming, and the
  removal flows stay unchanged.

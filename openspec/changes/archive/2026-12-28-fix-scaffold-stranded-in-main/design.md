# Design

## Context

See proposal.md for the stranding bug. The creation flow lives in `worktrunk.ts`
`start()`: wt detected → toggle seeded → tier reclassified → session lookup → guards
(under canonical, not inside a foreign worktree) → branch naming → `createViaWt` →
`assertAdditiveCreation` → record write (log-only failure) → creation toast → session
move, with a catch-all that degrades the integration for the project (D9). The
trigger fires on both tool phases (`index.ts` hooks `execute.before` and
`execute.after`; `archive.ts` calls `onShellCommand` for both), and `start()`
normally runs at `execute.before` — before `openspec new change` has written the
scaffold (`openspec/changes/<changeName>/` holding `.openspec.yaml`). The source can
therefore appear only after creation is under way, so the carry waits for it briefly
(decision 3). It never appears when the project is store-based and the CLI writes
into the store repo instead.

Deps are promise-based adapters wired in `index.ts` (`realpath` from
`node:fs/promises`, `existsSync` for `directoryExists`); `worktrunk.ts` itself stays
free of node imports and Effect, which is what keeps it headless-testable.

## Goals / Non-Goals

**Goals:**

- After creation passes the verified-additive guard, the scaffold directory exists
  in the worktree and not in the home checkout — before the record write, toast, or
  session move.
- A carry failure rides the existing D9 degrade path; no new failure surface.

**Non-Goals:**

- No change to tier classification, branch naming, the record shape, the toast, or
  the removal flows.
- No carry when the home scaffold never appears (store-based projects) — nothing to
  move, after a bounded wait.
- No wait beyond that window; a slower CLI skips the carry silently (accepted).
- No best-effort removal of the orphaned worktree on carry failure.
- No handling for scaffolds written anywhere other than
  `<home>/openspec/changes/<changeName>/`.

## Decisions

1. **One injected dep: `moveDirectory(source, target): Promise<void>`.** Copies the
   directory recursively, then removes the source. Wired in `index.ts` to
   `cp(source, target, { recursive: true, force: true })` plus
   `rm(source, { recursive: true, force: true })` from `node:fs/promises` — the same
   module `realpath` already comes from. Two separate deps (copy/remove) were
   rejected: a wider surface for one behavior. The missing-source check reuses the
   existing `directoryExists` dep, so no existence API is added.
2. **Carry sits between `assertAdditiveCreation` and the record write.** A carry
   failure then leaves no record, no toast, and no move: no removal label can point
   at a worktree the session never entered, and no stale record needs cleaning.
   After the record write was rejected (a removal label for an orphan); after the
   move was rejected (the session lands in a worktree whose scaffold is still
   stranded at home).
3. **A missing source waits briefly, then proceeds; a thrown fs error degrades.**
   After the additive guard the carry polls the scaffold's marker file —
   `directoryExists(`${source}/.openspec.yaml`)` — every 100 ms for up to
   `scaffoldWaitMs` (optional dep, default 2000, same shape as `reclassifyMs`)
   because creation starts before the CLI writes. Waiting for the marker, not the
   directory, closes the mkdir→write race: the CLI mkdir's before it writes, and a
   poll that caught the empty directory would copy nothing and delete the source
   mid-write. The scaffold is complete the moment the file exists.
   A source that never appears is the normal store-based state, not an error:
   creation proceeds with nothing carried. Triggering only on the tool-end phase was
   rejected (creation and the session move would land later, after the agent's next
   call); awaiting the matching `execute.after` event was rejected (deferred
   plumbing for the same outcome). A thrown copy/remove error propagates to
   `start()`'s existing catch-all — `degraded = true`, logWarning "OpenSpec worktrunk
   creation failed" — which per the grilling decision leaves the orphaned worktree in
   place, possibly holding an untracked scaffold copy. No new error type and no
   best-effort removal: degraded already behaves like tier 3.
4. **Path strings, no `node:path`.** Source and target are template literals with
   `/` (`${sessionDir}/openspec/changes/${changeName}`), matching the module's
   existing string handling and keeping it free of node imports.
5. **An existing target is merged into, not replaced.** `assertAdditiveCreation`
   accepts a reused feature worktree, which may already contain an older committed
   scaffold; `cp` with `force: true` merges the home copy over it — same-named files
   (`.openspec.yaml`) are overwritten, other committed artifacts survive. No special
   case.
6. **Unsafe change names skip the carry.** `matchChangeArg` returns any non-flag
   positional, so `changeName` can contain `/`, `\`, or `..`. Before building any
   path the carry rejects such names: no wait, no copy, no removal, a logWarning, and
   creation proceeds unchanged. Today `wt` rejects the same names incidentally
   through the branch ref; the check makes the filesystem guard explicit.
7. **A creation already in flight ignores re-entry.** The trigger fires on both tool
   phases, so `start()` can run a second time while the first is still between `wt`
   creation and the session move — the session is still in the home checkout, the
   location guard does not stop it, and the second run would spawn `wt switch
   --create` again on the branch the first run just made: a wt error degrades the
   integration for good, a tolerant wt duplicates the carry, toast, and move. A
   closure `Set` keyed `${sessionID}:${changeName}` makes the re-run return; the key
   is deleted in a `finally` when the run ends. Keyed rather than a boolean so a
   second session creating a different change is unaffected.
8. **The source is the nearest `openspec/` root at or above the session directory.**
   The CLI writes to the nearest `openspec/` root above its cwd, so a session in a
   subdirectory of the checkout leaves the scaffold at the repo root. The carry walks
   up from the session directory, bounded by `underCanonical(parent,
   projectCanonical)`, and reads the source there; no local root means no wait and no
   carry. The target stays the worktree root's `openspec/changes/<changeName>` — the
   session moves to the worktree root, where the CLI resolves the same root after
   the move.
9. **Only a fresh scaffold moves.** A re-run for a name that already exists makes the
   before-phase trigger create a worktree for a command the CLI refuses, and the
   carry would then move that existing change, artifacts and all, out of the home
   checkout. One new dep, `directoryEntries(path)`, lists the source: it moves only
   when the source holds `.openspec.yaml` alone, otherwise it logs the skip and
   copies and removes nothing.

## Risks / Trade-offs

- [CLI slower than the wait window] → the carry skips silently and that one change
  stays stranded in the home checkout → accepted at grilling: the window stays
  bounded (2 s) so creation latency stays predictable.
- [Copy succeeds, remove fails] → the worktree keeps the scaffold and the home copy
  survives as a twin → the catch-all has already degraded and logged the failure, so
  the state is discoverable; the user accepted the orphaned-worktree outcome over
  silent log-and-proceed.
- [Scaffold content differs mid-carry] → the carry is a plain directory move at
  trigger time, when only the CLI's seconds-old scaffold exists → nothing to diff or
  merge; accepted.
- [Large scaffold] → bounded by what the CLI just wrote; a recursive copy is fine.

# Proposal
## Why
After a user removes a worktree, the session returns to the main checkout, which is
often behind upstream: merged worktree branches land upstream and the default branch
only moves on a manual `git pull`, so the user shells out to pull right after every
removal. The plugin already owns this moment — it moves the session home and toasts
the removal — so refreshing the checkout automatically closes the loop without a
manual step.

## What Changes
- **Post-removal refresh.** After a successful worktree removal (tier 1 or tier 2),
  a detached job checks whether the session's home checkout is on the default branch
  (HEAD vs `refs/remotes/origin/HEAD`); if so it runs `git pull --ff-only` in the
  project's canonical checkout.
- **Session-history notice.** When the pull runs, the session history receives
  "Executing git pull to refresh upstream changes..." via the host's
  `session.synthetic` API. If the pull fails, a short follow-up message carries the
  first line of stderr; a successful pull posts nothing more.
- **Quiet skips.** A home checkout on a non-default branch, an origin whose default
  branch cannot be detected, or any detection error skips the pull silently, logged
  through the existing `logWarning` path — removal UX is unchanged and never delayed.

## Impact
- Affected specs: `worktrunk-integration` (new requirement: removal refreshes the
  default branch checkout).
- Affected code: `.opencode/plugins/openspec/src/worktrunk.ts` (post-removal hook,
  new injected deps), `index.ts` (dep wiring via `session.synthetic` and `spawnGit`);
  no TUI changes.

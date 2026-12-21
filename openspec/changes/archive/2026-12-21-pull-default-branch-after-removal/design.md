# Design
## Context
`worktrunk.ts` `remove(sessionID)` moves the session home, removes the worktree
(tier 1 host API / tier 2 `wt` CLI), clears the record, and returns a
`RemovalResult` that the TUI toasts. All host access flows through injected deps
(`WorktrunkTriggerDeps`); async side work follows the module's detached pattern:
fire-and-forget, failures logged via `logWarning`, never rejects (D9 in the plugin's
design conventions). Git subprocesses use `spawnGit` from `cli.ts` (wired today as
the `gitStatus` dep). The host exposes `ctx.session.synthetic` (`SessionDomain`,
@opencode/plugin effect/session.d.ts:235) to post `Synthetic` messages
(`{type:"synthetic", payload:{text, description?, metadata?}}`) into a session's
history server-side.

Design decisions settled through grilling (all answered by the user, one per
message; none assumed).

## Goals / Non-Goals
- Goal: after removal, the default-branch checkout the session lands on is refreshed
  from upstream without a manual `git pull`, and the user is told it is happening in
  the session history.
- Non-Goal: no TUI changes (OpenCode renders session history itself), no changes to
  creation, no pulling when the home checkout is not on the default branch, no merge
  commits ever (see D2), no new surfaces beyond the history messages.

## Decisions
- **D1 — Message surface: session history via `ctx.session.synthetic`.**
  The plugin posts a `Synthetic` message server-side; worktrunk.ts gets one new
  injected dep `sessionSynthetic({sessionID, text, description})` wired in
  `index.ts` from `ctx.session.synthetic`, always passing `resume: false` — the
  protocol's default "starts the agent unless resume is false", and a pull notice
  must never wake the session or count as a prompt. With `resume: false` the item
  waits in the inbox and is materialized into the transcript immediately; the
  `description` is the short label shown there instead of the full text, and the
  model reads the full `text` at the next wake. Verified against the running
  host's shipped protocol/plugin/client sources (see notes.md; the local HTTP API
  needs pairing auth, so no live post was possible). Fallback if the runtime host
  rejects the call or hides the label: the existing `emitToast` event surface.
- **D2 — Command: `git pull --ff-only`.** Fast-forward only: never creates a merge
  commit or drops the working tree into a conflicted merge state right after a
  removal. Diverged local branches fail the pull and are reported (D4) instead of
  auto-merging.
- **D3 — Default-branch gate: HEAD vs `refs/remotes/origin/HEAD`.**
  Run `git symbolic-ref --short refs/remotes/origin/HEAD` in the home checkout,
  strip its `origin/` prefix, and compare with the branch a
  `git status --porcelain=v1 --branch` run — the existing `gitStatus` dep, invoked
  inside the detached job — reports. Pull only on a match; on mismatch, symbolic-ref failure, or a
  missing origin, skip silently and log via `logWarning`. No message is posted when
  the gate skips, so non-default checkouts see nothing.
- **D4 — Outcome feedback: failure only.** The "Executing git pull to refresh
  upstream changes..." message (exact text per the request) posts before the pull;
  on failure a follow-up "git pull failed: <first stderr line>" posts on the same
  surface; success posts nothing more — the tree updating is the confirmation.
- **D5 — Timing: detached, immediately after removal succeeds.** `remove()`
  returns its result and the TUI toasts instantly; the gate + pull run in the
  background per the module's detached pattern. Detection runs inside the detached
  job, so the history message posts only after the gate passes. The worktree is
  already gone and the record already cleared by then; a pull failure cannot undo
  or block removal.
- **Recorded assumptions** (agent-set, noted for review): the pull runs with
  `cwd = projectCanonical` — the home directory may be a subdirectory of canonical
  but shares the working tree; the behavior is tier-agnostic (tier 1 and tier 2
  removals both trigger it); git subprocesses reuse the existing `gitStatus` dep
  (`spawnGit`) for the status, symbolic-ref, and pull calls — no new git dep.

## Risks / Trade-offs
- `session.synthetic` semantics are doc-inferred; task 1 verifies visibility before
  implementation proceeds, with the toast fallback as the bounded escape hatch.
- A failed `--ff-only` pull on a diverged default branch leaves the checkout stale
  but reports why — correct behavior, not a regression, since the pre-change
  alternative was no pull at all.
- Network latency sits in the background job only; removal latency is unchanged.

## Migration Plan
Additive: new deps on an existing injected-deps module, one detached hook after
removal success. No record format changes, no CLI changes, no spec deletions.

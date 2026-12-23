# Proposal: animate-worktree-close

## Why

When a worktree removal succeeds, the useful work that follows — refreshing the home
checkout's default branch with `git pull` — runs detached and invisibly: the TUI closes
the session's tab the moment the removal result arrives, so the pull and its
"Executing git pull to refresh upstream changes..." announcement land in a session
nobody is watching. The user cannot tell that removing the worktree also pulls the
default branch and then closes the session.

## What Changes

- The post-removal `git pull --no-rebase --ff-only` becomes part of the removal action
  itself: the removal RPC awaits it, bounded by a 30-second timeout that counts as
  failure, and returns the pull's outcome (`pulled` / `skipped` / `failed`) with the
  removal result.
- The sidebar panel shows an animated row for the whole in-flight action: a braille
  spinner plus `Removing worktree & pulling upstream...`. The row survives the
  session's mid-action move home (plugin-level state keyed by session id).
- On a `pulled` or `skipped` outcome the row becomes an animated `Closing session....`
  (dots cycling) for a 1-second read window, then the TUI closes the session's tab and
  navigates home — the existing close semantics; the session and its history are
  preserved, not deleted.
- On a `failed` pull (non-zero exit or timeout) the row shows the error line
  (`git pull failed: <first stderr line>` / `git pull timed out after 30s`) in the
  panel's error color and stays; closing the tab is manual. The announcement and
  failure notices in the session transcript are kept exactly as today, so the failure
  also has a durable record.
- Removal failures themselves (wt refusal, failed session move) are unchanged: toast
  only, no animation.

Design decisions settled through grilling, with the user's answers:

- **Surface**: the animated rows render in the sidebar panel — the surface the whole
  worktrunk UX already lives in, necessarily on screen at click time.
- **Awaited pull**: the pull runs inside the removal RPC so the animation reflects
  reality instead of a guessed duration; this replaces the archived design's "removal
  result stays instant" (D5) decision.
- **Failure holds the view**: on a failed or timed-out pull the tab stays open with the
  error shown; the user closes it manually.
- **Both transcript notices kept**: the pre-pull announcement and the failure
  follow-up stay in the session history as the durable record.
- **Close semantics**: existing `closeTab` + `navigateHome`; the session is never
  deleted.
- **Timeout**: 30 seconds, chosen by the user; on expiry the wait aborts, the git
  child is killed, and the outcome reads as failed.

Assumed details (user reviewed, none vetoed): in-flight row copy
`⠋ Removing worktree & pulling upstream...` — one honest label for the whole awaited
RPC, since mid-RPC progress cannot cross the location boundary the session just moved
over; braille spinner frames at 10 fps via OpenTUI's `onAnimationTick`;
`Closing session....` cycles its dots 1→4 over the 1 s window; the read window is a
1000 ms constant.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `worktrunk-integration`:
  - **Removal pulls the default branch checkout** — the pull moves from a detached job
    that never delays the removal result to an awaited step inside the removal action,
    bounded by a 30 s timeout that counts as failure.
  - **Removal resets the TUI to the home screen** — the tab close and home navigation
    are sequenced after the animated closing message and its 1 s read window, and a
    failed or timed-out pull now also keeps the view.
  - **Added requirements** — an animated in-flight row for the removal action; an
    animated `Closing session....` message with the 1 s read window before the close;
    and a pull-failure row that keeps the tab open for a manual close.

## Impact

- Server (`src/`): `worktrunk.ts` — `remove()` awaits the upstream refresh and returns
  the pull outcome; `RemovalResult` gains the outcome and error fields; the pull gains
  the 30 s timeout that kills the git child. `rpc.ts` — the removal result validator
  carries the new fields.
- TUI (`src/`): `tui.tsx` — plugin-level removal-activity state keyed by session id
  (survives the session's re-mount after the move home), animated panel rows driven by
  `onAnimationTick`, the delayed `closeTab` + `navigateHome`, and the 1000 ms read
  window.
- Tests: `worktrunk.test.ts` (awaited pull, outcome in the result, timeout), `tui.test.ts`
  and `tui.render.test.tsx` (row rendering, animation frames, sequencing, failure row),
  `rpc.test.ts` (result schema).
- No new dependencies (`onAnimationTick` ships in the already-installed `@opentui/solid`);
  no spec outside `worktrunk-integration` changes.

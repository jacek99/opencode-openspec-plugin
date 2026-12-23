# Spec Delta

## MODIFIED Requirements

### Requirement: Removal pulls the default branch checkout
When a worktree removal succeeds, the removal action SHALL check whether the
session's home checkout is on the origin's default branch by comparing its current
branch with `git symbolic-ref --short refs/remotes/origin/HEAD`. On a match the action
SHALL run `git pull --no-rebase --ff-only` in the project's canonical checkout and
await its outcome as part of the removal result, bounded by a 30-second timeout: on
expiry the wait SHALL abort, the git process SHALL be killed, and the outcome SHALL
read as failed. On a branch mismatch or an undetectable default branch the pull SHALL
be skipped, the skip logged through the existing warning path, and the outcome SHALL
read as skipped. The outcome (pulled / skipped / failed) and, on failure, a
display-ready error line (`git pull failed: <first stderr line>` /
`git pull timed out after 30s`) SHALL be carried on the removal result.

#### Scenario: Home on the default branch pulls
- **WHEN** removal succeeds and the session's home checkout is on
  `refs/remotes/origin/HEAD`'s target
- **THEN** `git pull --no-rebase --ff-only` runs in the project's canonical checkout
  and the removal action waits for it before returning

#### Scenario: Home on a feature branch skips
- **WHEN** removal succeeds and the home checkout's current branch differs from the
  origin's default branch
- **THEN** no pull runs and the outcome reads as skipped

#### Scenario: Undetectable default branch skips silently
- **WHEN** `git symbolic-ref --short refs/remotes/origin/HEAD` fails or names no
  branch (e.g. no origin configured)
- **THEN** no pull runs, the outcome reads as skipped, and the skip is logged through
  the warning path

#### Scenario: Pull timeout reads as failed
- **WHEN** the pull runs longer than 30 seconds
- **THEN** the action stops waiting, the git process is killed, and the outcome
  reads as failed with a timeout error line

#### Scenario: Any tier triggers the gate
- **WHEN** a tier 1 or tier 2 removal succeeds
- **THEN** the default-branch gate check runs, as for any removal

#### Scenario: Removal latency unchanged
- **WHEN** the pull job runs
- **THEN** the former immediate-result behavior is replaced: the removal result and
  toast await the pull, the wait is bounded by 30 seconds, and refresh failures are
  returned or logged instead of rejecting a successful removal

#### Scenario: Outcome returns with the removal result
- **WHEN** the removal action returns
- **THEN** its result carries the pull outcome — pulled, skipped, or failed — and on
  failure the display-ready error line built from the pull's first stderr line or the
  timeout

### Requirement: Removal resets the TUI to the home screen
When a worktree removal succeeds and its pull outcome is pulled or skipped, the TUI
SHALL run the closing sequence — the animated closing message with its 1-second read
window — then close the removed session's tab when session tabs are enabled and show
the home screen. The moved-home session SHALL NOT be deleted: it SHALL remain
retrievable from the session list with its history. On a failed or refused removal,
or a failed or timed-out pull, the TUI view SHALL stay unchanged and the tab SHALL
NOT close on its own.

#### Scenario: Successful removal lands on home
- **WHEN** the user invokes removal and it succeeds with a pulled or skipped outcome
- **THEN** the closing sequence runs, after its read window the removed session's tab
  closes, and the home screen is shown with no session in view (other tabs, if any,
  stay open)

#### Scenario: Tabs disabled still lands on home
- **WHEN** removal succeeds on a host with session tabs disabled
- **THEN** the home screen is shown after the closing sequence; there is no tab to
  close

#### Scenario: Failed removal keeps the view
- **WHEN** removal fails or is refused (dirty worktree, missing CLI, failed session
  move)
- **THEN** the session view, its tab, and the removal label stay as they were, and the
  existing failure toast reports why

#### Scenario: Failed pull keeps the view
- **WHEN** removal succeeds but the pull fails or times out
- **THEN** the session view and its tab stay open, the error shows in the panel, and
  closing the tab is a manual act

#### Scenario: Removed session keeps its history
- **WHEN** removal succeeds and the session has been moved home
- **THEN** the session is not deleted and remains listed with its history for later
  retrieval

## ADDED Requirements

### Requirement: Removal action shows an animated in-flight row
From the moment the removal action is invoked until its result arrives, the sidebar
SHALL render an animated row in the invoking session's panel: a spinner cycling
braille frames beside the label `Removing worktree & pulling upstream...`. The row
SHALL survive the session's mid-action move home, and SHALL disappear when the action
ends in a refusal or failure (the failure toast reports why).

#### Scenario: Row spans the awaited action
- **WHEN** the user invokes the removal action
- **THEN** the panel renders the animated in-flight row for as long as the action is
  in flight, its spinner frames advancing

#### Scenario: Row survives the move home
- **WHEN** the action moves the session home mid-flight and the panel re-mounts
- **THEN** the re-mounted panel keeps rendering the animated row

#### Scenario: Removal failure clears the row
- **WHEN** the action is refused or fails before a successful removal
- **THEN** the animated row disappears and the failure toast reports why

### Requirement: Closing message precedes the close
When the removal result carries a pulled or skipped outcome, the animated row SHALL
become `Closing session....` with its dots cycling over a 1-second read window. Only
after that window SHALL the TUI close the session's tab and show the home screen.

#### Scenario: Closing message animates
- **WHEN** the removal result carries a pulled or skipped outcome
- **THEN** the row reads `Closing session....` with its dots animating through the
  1-second read window

#### Scenario: Close follows the read window
- **WHEN** the 1-second read window elapses
- **THEN** the session's tab closes and the home screen is shown

### Requirement: Pull failure holds the view
When the removal result carries a failed pull outcome, the panel row SHALL show the
error in the panel's error color — `git pull failed: <first stderr line>` for a
non-zero exit, `git pull timed out after 30s` for a timeout — and SHALL keep showing
it: the tab SHALL NOT close on its own and the user closes it manually. The
session-history follow-up notice remains the durable record of the failure.

#### Scenario: Failed pull shows the error row
- **WHEN** the pull exits non-zero
- **THEN** the row shows `git pull failed: <first stderr line>` in the error color and
  the tab stays open until the user closes it

#### Scenario: Timed-out pull shows the timeout row
- **WHEN** the pull exceeds its 30-second bound
- **THEN** the row shows `git pull timed out after 30s` in the error color and the tab
  stays open

#### Scenario: Skipped pull never errors
- **WHEN** the home checkout is not on the default branch
- **THEN** no error row renders and the closing sequence runs instead

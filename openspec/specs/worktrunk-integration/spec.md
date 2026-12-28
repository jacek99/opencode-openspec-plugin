# worktrunk-integration Specification

## Purpose

When worktrunk (`wt`) manages a project's worktrees, the plugin creates each OpenSpec
proposal's worktree with wt at the moment the proposal name enters context and moves the
session into it, surfacing the integration in the sidebar with a live disable switch.

## Requirements

### Requirement: Worktrunk integration detection
The system SHALL classify worktrunk integration as one of three tiers at session start
and whenever worktree information updates: tier 1 (worktrunk plugin active) when the
`wt` CLI is on PATH and worktrunk is registered with the host as a worktree strategy or
present as a worktrunk plugin; tier 2 (worktrunk CLI active) when the CLI is on PATH
with no host registration; tier 3 (inactive) otherwise, including every session where
the CLI is missing.

#### Scenario: Worktrunk plugin registered
- **WHEN** the `wt` CLI is on PATH and worktrunk is registered with the host as a
worktree strategy
- **THEN** integration is classified as tier 1 (worktrunk plugin active)

#### Scenario: Worktrunk plugin without strategy registration
- **WHEN** the `wt` CLI is on PATH and a worktrunk plugin id is present but no worktree
strategy is registered with the host
- **THEN** integration is classified as tier 1 (worktrunk plugin active)

#### Scenario: Worktrunk CLI without plugin
- **WHEN** worktrunk is not registered with the host and the `wt` CLI is on PATH
- **THEN** integration is classified as tier 2 (worktrunk CLI active)

#### Scenario: No worktrunk
- **WHEN** worktrunk is not registered with the host and the `wt` CLI is not on PATH
- **THEN** integration is classified as tier 3 (inactive)

#### Scenario: Plugin registered but CLI missing
- **WHEN** worktrunk is registered with the host as a worktree strategy but the `wt`
CLI is not on PATH
- **THEN** integration is classified as tier 3 (inactive) and the system performs no
worktree management on the user's behalf

### Requirement: Proposal trigger starts worktree creation
When a tool call carries `openspec new change <name>` and integration is tier 1 or 2,
the toggle is enabled, and the session is not already inside a linked worktree, the
system SHALL create the change's worktree through the worktrunk CLI in both tiers and
then refresh the host worktree model. The session SHALL move into the created worktree
only after creation passes the verified-additive guard.

#### Scenario: Tier 1 creation
- **WHEN** a tool call carries `openspec new change sidebar-tweak` in a tier 1 session
- **THEN** the worktrunk CLI creates the worktree for the change's branch and the host
worktree model is refreshed

#### Scenario: Tier 2 creation
- **WHEN** a tool call carries `openspec new change sidebar-tweak` in a tier 2 session
- **THEN** the system creates the change's worktree through the worktrunk CLI, refreshes
the host worktree model, and moves the session

#### Scenario: Tier 3 does nothing
- **WHEN** a tool call carries `openspec new change sidebar-tweak` in a tier 3 session
- **THEN** no worktree is created and the session stays put

### Requirement: Creation is verified additive
Worktree creation SHALL be additive: after the worktrunk CLI returns a created or
reused worktree and before any record is written, toast shown, or session moved, the
system SHALL verify the returned directory differs from the canonical main checkout and
from the session's current directory. On violation the system SHALL follow the existing
creation-failure degrade path: no toast, no session move, no record written, log only.

#### Scenario: Guard rejects the canonical checkout
- **WHEN** creation returns the canonical main checkout's directory
- **THEN** no record is written, no toast is shown, the session is not moved, and the
failure is logged

#### Scenario: Guard rejects the session's own directory
- **WHEN** creation returns the session's current directory
- **THEN** no record is written, no toast is shown, and the session stays put

#### Scenario: Reused feature worktree is accepted
- **WHEN** creation returns an existing feature worktree directory that is neither the
canonical main checkout nor the session's current directory
- **THEN** the record is written, the toast is shown, and the session moves into it

#### Scenario: No directory from the CLI
- **WHEN** the worktrunk CLI exits without reporting a worktree directory
- **THEN** the system follows the same degrade path and the session stays put

### Requirement: Branch naming
The worktree branch SHALL be `<type>/<issue>-<change-name>`, where type is `bug/` when
the change name contains fix, bug, or hotfix keywords and `feature/` otherwise, and the
issue id is the first JIRA-style (`ABC-123`) id found in the session's original prompt,
omitted when none is found. Ids directly followed by a decimal suffix and GitHub-style
(`#123`) ids SHALL NOT count.

#### Scenario: Issue id present
- **WHEN** the change name is `sidebar-tweak` and the session's original prompt mentions `JIRA-12345`
- **THEN** the branch is `feature/JIRA-12345-sidebar-tweak`

#### Scenario: Id only outside the original prompt
- **WHEN** the change name is `sidebar-tweak`, the original prompt mentions no JIRA-style id, and a later user message or any assistant message mentions `JIRA-12345`
- **THEN** the branch is `feature/sidebar-tweak`

#### Scenario: GitHub-style id is not recognized
- **WHEN** the original prompt mentions `#8080` and no JIRA-style id
- **THEN** the branch carries no issue id

#### Scenario: Version-like token is rejected
- **WHEN** the original prompt mentions `GLM-5.3` and no other JIRA-style id
- **THEN** the branch carries no issue id

#### Scenario: Bug fix keywords
- **WHEN** the change name is `fix-sidebar-crash` and no JIRA-style id appears in the original prompt
- **THEN** the branch is `bug/fix-sidebar-crash`

#### Scenario: No issue id
- **WHEN** the change name is `sidebar-tweak` and no JIRA-style id appears in the original prompt
- **THEN** the branch is `feature/sidebar-tweak`

### Requirement: In-worktree sessions are skipped
When the session already runs inside a linked worktree, the system SHALL NOT create a
second worktree and SHALL NOT move the session; the worktrunk title marker SHALL stay
visible when integration is active.

#### Scenario: Dev session in a worktree
- **WHEN** `openspec new change` runs inside a linked worktree in a tier 1 or 2 session
- **THEN** no worktree is created, the session stays put, and the title marker remains

### Requirement: Session moves into the created worktree
After a worktree is created successfully, the system SHALL move the session into the
worktree's directory, applied at the next safe boundary without restarting the session.

#### Scenario: Move after creation
- **WHEN** the worktree for `sidebar-tweak` is created
- **THEN** the session moves into that directory at the next safe boundary

### Requirement: Creation toast
The system SHALL show a toast reading `Creating worktree <folder name>` when the
worktree for a change is created, visible for about 3 seconds.

#### Scenario: Toast on creation
- **WHEN** worktree creation completes for change `sidebar-tweak`
- **THEN** a toast `Creating worktree <folder name>` is shown for about 3 seconds

### Requirement: Worktrunk title marker
While integration is tier 1 or 2 and the toggle is enabled, the sidebar SHALL render an
inline title suffix reading `(worktrunk detected)` right after the panel's `OpenSpec`
name, on the expanded and the collapsed title line alike, in the panel's muted text
color and italic. The suffix SHALL be absent when the toggle is off or when integration
is tier 3. The marker means worktrunk was detected in the session's project — it SHALL
NOT imply the worktrunk plugin is installed.

#### Scenario: Active integration shows the marker
- **WHEN** integration is tier 1 or tier 2 and the toggle is enabled
- **THEN** the title line reads `OpenSpec (worktrunk detected)` — the suffix in the
  muted color, italic, right after the bold name — in both expanded and collapsed states

#### Scenario: Inactive integration hides the marker
- **WHEN** integration is tier 3 or the toggle is off
- **THEN** the title line reads plain `OpenSpec` with no suffix

### Requirement: Disable toggle
The system SHALL register a palette command that toggles worktrunk integration off and
on, persisted across sessions in plugin storage and taking effect live without restart.
While off, no worktree SHALL be created and the title marker SHALL be hidden.

#### Scenario: Toggle off
- **WHEN** the user runs the toggle command while integration is active
- **THEN** creation is suppressed, the marker disappears, and the state persists for future
  sessions

#### Scenario: Toggle back on
- **WHEN** the user runs the toggle command again while integration is active
- **THEN** creation resumes and the marker reappears without a restart

### Requirement: Silent degradation on failure
When worktree creation fails (wt missing mid-flight, branch already exists, or target
path occupied), the system SHALL create no worktree, keep the session where it is, and
hide the title marker for every session of that project, without surfacing an error to
the user.

#### Scenario: Branch already exists
- **WHEN** the branch for the change already exists and creation is attempted
- **THEN** no worktree is created, the session stays put, no error is shown, and the
  marker is hidden for every session of that project

### Requirement: Worktree metadata persistence
At the moment a worktree is created for a change, the system SHALL persist a metadata
record keyed by the worktree directory holding the branch, the directory, the change
name, and the session's original directory (home directory). The record SHALL survive
restarts and SHALL be cleared after the worktree has been removed successfully or when
the recorded directory no longer exists (stale record).

#### Scenario: Record written at creation
- **WHEN** the worktree for change `sidebar-tweak` is created from home directory `/repo`
- **THEN** a record keyed by the worktree directory persists `{ branch, directory,
changeName: sidebar-tweak, homeDirectory: /repo }`

#### Scenario: Record survives restart
- **WHEN** the host restarts while the session directory is a recorded worktree
- **THEN** the record is still readable without in-memory state

#### Scenario: Record cleared after removal
- **WHEN** the recorded worktree is removed successfully
- **THEN** the record for its directory is cleared

#### Scenario: Stale record cleared
- **WHEN** the recorded worktree directory no longer exists at snapshot time
- **THEN** the record is treated as stale and cleared

### Requirement: Completed-change removal gate
The system SHALL evaluate a removal gate at snapshot time for a session in a recorded
worktree. It is open only when the record's change name has left the active proposal list
(archived, deleted, or abandoned) AND the worktree is clean and fully pushed. It SHALL
stay closed while the change is active or the git state is dirty, unpushed, or
undeterminable, and SHALL NOT require observing the archive command itself. One poll
cycle of latency is acceptable.

#### Scenario: Change archived opens the gate
- **WHEN** the session directory is a recorded worktree for change `sidebar-tweak`,
  `sidebar-tweak` is no longer an active proposal, the worktree is clean, and the branch
  is pushed
- **THEN** the gate for that worktree is open

#### Scenario: Change still active keeps the gate closed
- **WHEN** the session directory is a recorded worktree for change `sidebar-tweak` and
  `sidebar-tweak` is still an active proposal
- **THEN** the gate for that worktree is closed

#### Scenario: Unrecorded directory never gates
- **WHEN** the session directory is not a recorded worktree
- **THEN** no gate is evaluated and no removal action is offered

#### Scenario: Uncommitted changes keep the gate closed
- **WHEN** the recorded worktree's change has left the active proposal list and the
  worktree has staged, unstaged, or untracked changes
- **THEN** the gate is closed

#### Scenario: Unpushed commits keep the gate closed
- **WHEN** the recorded worktree's change has left the active proposal list and the
  branch has never been pushed or carries commits ahead of its upstream
- **THEN** the gate is closed

#### Scenario: Deleted remote branch counts as pushed
- **WHEN** the recorded worktree's change has left the active proposal list, the
  worktree is clean, and the branch's remote was deleted after the branch was pushed
- **THEN** the gate is open

#### Scenario: Ignored files do not block the gate
- **WHEN** the recorded worktree's change has left the active proposal list, the worktree
  is clean and pushed, and it contains gitignored files
- **THEN** the gate is open

#### Scenario: Undeterminable git state keeps the gate closed
- **WHEN** the worktree's git state cannot be determined at snapshot time
- **THEN** the gate is closed and no removal action is offered

### Requirement: Blocked-removal hint
When the removal gate is closed only because of the worktree's git state — the change
has left the active proposal list but the worktree is dirty, unpushed, or undeterminable
— the sidebar SHALL render a muted, italic, non-actionable hint reading `commit & push` /
`before worktree removal` on two lines under the OpenSpec title line, following
the removal label's tier/toggle visibility rule. It SHALL NOT render while the change is
active and SHALL give way to the label within one poll cycle.

#### Scenario: Hint replaces the label slot while blocked
- **WHEN** the session is inside a recorded worktree whose change has left the active
  proposal list and whose worktree is dirty or has unpushed commits
- **THEN** the muted italic hint renders `commit & push` and `before worktree removal` on
  two lines under the title line and is not clickable

#### Scenario: No hint while the change is active
- **WHEN** the session is inside a recorded worktree whose change is still an active
  proposal
- **THEN** neither the removal label nor the hint renders

#### Scenario: Hint clears when the gate opens
- **WHEN** the worktree becomes clean and pushed after the change has left the active
  proposal list
- **THEN** the hint is replaced by the actionable removal label within one poll cycle

#### Scenario: Inactive integration hides the hint
- **WHEN** integration is tier 3 or the toggle is off
- **THEN** no hint renders

### Requirement: Actionable removal label
When the removal gate is open for the session's worktree, the sidebar SHALL render an
actionable label reading `Remove worktrunk git worktree` directly under the OpenSpec
title line. The label SHALL follow the title marker's visibility rule: integration
tier 1 or 2 with the toggle enabled. The label SHALL NOT be rendered while the gate
is closed, for sessions not inside a recorded worktree, or while integration is
tier 3 or toggled off.

#### Scenario: Label appears after gate opens
- **WHEN** the gate opens for the session's recorded worktree
- **THEN** the label `Remove worktrunk git worktree` renders under the title line and
is clickable

#### Scenario: No label before completion
- **WHEN** the session is inside a recorded worktree whose change is still an active
proposal
- **THEN** no removal label renders

#### Scenario: Inactive integration hides the label
- **WHEN** integration is tier 3 or the toggle is off, even with the gate open
- **THEN** no removal label renders

#### Scenario: No label at the home checkout
- **WHEN** the session sits in the project's home directory with no record for it (the worktree was already removed), even if the last snapshot the panel rendered was fetched in the removed worktree's directory
- **THEN** no removal label renders

### Requirement: Removal moves the session home first
When the removal action is invoked, the system SHALL move the session back to the
recorded home directory before removing the worktree. When the record's home directory
is missing or invalid after a restart or reload, the system SHALL move the session to
the project's default checkout instead. The worktree SHALL NOT be removed if the
session move fails.

#### Scenario: Move home then remove
- **WHEN** the user invokes removal from worktree `/repo.sidebar-tweak` with recorded
home directory `/repo`
- **THEN** the session moves back to `/repo` and the worktree is removed afterwards

#### Scenario: Home directory lost after restart
- **WHEN** removal is invoked and the record's home directory is missing or invalid
- **THEN** the session moves to the project's default checkout and the worktree is
removed

#### Scenario: Move failure aborts removal
- **WHEN** the session move fails
- **THEN** the worktree is not removed and the removal label remains available

### Requirement: Removal routes by tier
The system SHALL remove a recorded worktree through the tier the integration uses for
creation: tier 1 through the host worktree API with non-forced semantics; tier 2
through the worktrunk CLI with an auto-confirmed branch-targeted removal followed by a
host worktree model refresh. On success the system SHALL clear the metadata record,
republish the removed worktree's snapshot, and show a success toast.

#### Scenario: Tier 1 removal
- **WHEN** removal is invoked in a tier 1 session
- **THEN** the host worktree API removes the worktree without forcing, the record is
cleared, the label disappears, and a success toast is shown

#### Scenario: Tier 2 removal
- **WHEN** removal is invoked in a tier 2 session
- **THEN** the worktrunk CLI removes the worktree's branch, the host worktree model is
refreshed, the record is cleared, the label disappears, and a success toast is shown

#### Scenario: Label clears at home despite the foreign republish
- **WHEN** removal succeeds and the session is back in the home directory
- **THEN** the panel there renders no removal label after its re-mount re-fetch, even
though the republished snapshot carries the removed worktree's directory

#### Scenario: Unmerged branch retains its commits
- **WHEN** removal is invoked on a worktree whose branch carries unmerged or unpushed
commits
- **THEN** the worktree is removed but the branch is retained, so no committed work is
lost, and the success toast notes the branch was kept

### Requirement: Removal failures are explicit
Unlike worktree creation, a removal invoked by the user SHALL NOT degrade silently.
When the worktree has uncommitted changes and removal would not be forced, the system
SHALL refuse removal, keep the label available for retry, and toast the refusal. When
the worktrunk CLI is missing in a tier 2 removal, the system SHALL toast the failure
and keep the label.

#### Scenario: Dirty worktree refused
- **WHEN** removal is invoked on a worktree with uncommitted changes
- **THEN** removal is refused without forcing, a toast explains the refusal, and the
removal label remains for retry

#### Scenario: wt missing at removal time
- **WHEN** tier 2 removal is invoked and the worktrunk CLI is unavailable
- **THEN** a failure toast is shown and the removal label remains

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

### Requirement: The refresh is announced in session history
When the post-removal pull runs, the system SHALL post "Executing git pull to refresh
upstream changes..." to the session history before the pull. When the pull fails, the
system SHALL post a follow-up session-history message carrying the first line of the
pull's stderr. When the pull succeeds or the pull is skipped, no further message
SHALL be posted.

#### Scenario: Pull is announced
- **WHEN** the gate passes and the pull starts
- **THEN** the session history receives "Executing git pull to refresh upstream
  changes..."

#### Scenario: Failed pull is reported
- **WHEN** the `--ff-only` pull exits non-zero (e.g. the default branch has diverged)
- **THEN** the session history receives a follow-up message with the first stderr
  line and no merge state is created

#### Scenario: Success and skips stay silent
- **WHEN** the pull succeeds, or the gate skips the pull entirely
- **THEN** no session-history message beyond the announcement (if any) is posted

### Requirement: Removal resets the TUI to the home screen
When a worktree removal succeeds and its pull outcome is pulled or skipped, the TUI
SHALL run the closing sequence — the animated closing message with its 1-second read
window — then close the removed session's tab when session tabs are enabled and show
the home screen, opened at the directory the session was moved to. The moved-home
session SHALL NOT be deleted: it SHALL remain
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

#### Scenario: Home prompt lands in the home directory
- **WHEN** removal succeeds in a session whose host was started inside the removed
worktree
- **THEN** the home screen's prompt is located in the directory the session was moved
to, not in the removed worktree's directory

#### Scenario: Home prompt follows the default checkout
- **WHEN** removal succeeds and the record's home directory was missing, so the session
moved to the project's default checkout
- **THEN** the home screen is opened at the project's default checkout

### Requirement: Removal label hides during the removal activity
From the click that invokes the removal action until that action ends, the sidebar
SHALL NOT render the `Remove worktrunk git worktree` label in the invoking session's
panel — the removal activity row shows alone. When the action is refused or fails
before the worktree is removed, the label SHALL render again for retry. When the
removal succeeded and the pull failed or timed out, the label SHALL stay hidden: the
worktree is already removed, so there is nothing left to invoke.

#### Scenario: Label vanishes on click
- **WHEN** the user clicks the `Remove worktrunk git worktree` label
- **THEN** the label immediately stops rendering and the in-flight row shows without it

#### Scenario: Label stays hidden through the closing window
- **WHEN** the pull outcome is pulled or skipped and the `Closing session....` row
  animates through its read window
- **THEN** no removal label renders during that window

#### Scenario: Label returns when removal is refused
- **WHEN** the removal is refused or fails before the worktree is removed
- **THEN** the label renders again and remains clickable for retry

#### Scenario: Label stays hidden after a failed pull
- **WHEN** the removal succeeded but the pull failed or timed out and the error row
  shows
- **THEN** no removal label renders, because the worktree is already removed

### Requirement: Removal action shows an animated in-flight row
From the moment the removal action is invoked until its result arrives, the sidebar
SHALL render an animated row in the invoking session's panel: a spinner cycling
braille frames beside the label `Removing worktree & pulling upstream...`. The row
SHALL word-wrap at the available sidebar width instead of being clipped. The row SHALL
survive the session's mid-action move home, and SHALL disappear when the action ends
in a refusal or failure (the failure toast reports why).

#### Scenario: Row spans the awaited action
- **WHEN** the user invokes the removal action
- **THEN** the panel renders the animated in-flight row for as long as the action is
  in flight, its spinner frames advancing

#### Scenario: Long row wraps to the sidebar width
- **WHEN** the in-flight row's text is wider than the available sidebar width
- **THEN** the row wraps onto following lines at word boundaries and no part of the
  label is clipped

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
it: the tab SHALL NOT close on its own and the user closes it manually. The error row
SHALL word-wrap at the available sidebar width instead of being clipped. The
session-history follow-up notice remains the durable record of the failure.

#### Scenario: Failed pull shows the error row
- **WHEN** the pull exits non-zero
- **THEN** the row shows `git pull failed: <first stderr line>` in the error color and
  the tab stays open until the user closes it

#### Scenario: Long error line wraps
- **WHEN** the first stderr line pushes the error row past the available sidebar
  width
- **THEN** the row wraps at word boundaries and the full error line stays visible

#### Scenario: Timed-out pull shows the timeout row
- **WHEN** the pull exceeds its 30-second bound
- **THEN** the row shows `git pull timed out after 30s` in the error color and the tab
  stays open

#### Scenario: Skipped pull never errors
- **WHEN** the home checkout is not on the default branch
- **THEN** no error row renders and the closing sequence runs instead

### Requirement: Creation carries the change scaffold into the worktree
After the verified-additive guard and before the record write, toast, or session
move, the system SHALL move the change's scaffold directory
(`openspec/changes/<changeName>/`) from the nearest `openspec/` root at or above
the session's home directory into the worktree: copy it in, then remove the home
copy. A home scaffold that never appears SHALL proceed silently. A filesystem error
SHALL follow the existing creation-failure degrade path.

#### Scenario: Scaffold moves with the session
- **WHEN** `openspec new change sidebar-tweak` runs in the home checkout `/repo`,
  creating worktree `/repo.sidebar-tweak`, and `/repo/openspec/changes/sidebar-tweak/`
  exists
- **THEN** the scaffold directory is copied to
  `/repo.sidebar-tweak/openspec/changes/sidebar-tweak/`, the home copy is removed, and
  the change is visible from the worktree's directory

#### Scenario: Missing scaffold proceeds silently
- **WHEN** the CLI wrote the change into a registered store instead of the home
  checkout, so no `openspec/changes/<changeName>/` exists in the home directory
- **THEN** creation proceeds unchanged — record written, toast shown, session moved —
  with nothing carried

#### Scenario: Carry failure degrades creation
- **WHEN** copying or removing the scaffold directory fails with a filesystem error
- **THEN** no record is written, no toast is shown, the session stays in the home
  checkout, the failure is logged, and the integration degrades for the project

#### Scenario: Orphaned worktree is left in place
- **WHEN** the carry fails after the worktree was created
- **THEN** the worktree is left for manual management via `wt` — it may hold an
  untracked scaffold copy — and no best-effort removal runs

#### Scenario: Tier 3 carries nothing
- **WHEN** `openspec new change sidebar-tweak` runs in a tier 3 session
- **THEN** no worktree is created and no scaffold is carried

#### Scenario: A second trigger for the same creation carries nothing
- **WHEN** the same `openspec new change` command fires its end-phase trigger while
  the creation it started is still in flight
- **THEN** no second worktree is created and no second carry, record, toast, or
  session move runs

#### Scenario: Scaffold above the session directory is carried
- **WHEN** a session in a subdirectory of the home checkout runs
  `openspec new change sidebar-tweak` and the CLI writes the scaffold to the
  `openspec/` root above the session directory
- **THEN** the scaffold is carried from that root into the worktree's
  `openspec/changes/sidebar-tweak/` and the home copy is removed

### Requirement: Creation waits for the scaffold and guards the change name and source
Because creation starts before the CLI has written the change, the system SHALL wait
a bounded time for the scaffold's `.openspec.yaml` marker to appear before treating
the source as missing. A change name containing `/`, `\`, or `..` SHALL skip the
carry entirely, without reading, copying, or removing any path. A source that holds
entries beyond `.openspec.yaml` SHALL be left in place.

#### Scenario: Scaffold appears after creation starts
- **WHEN** the scaffold's `.openspec.yaml` marker is absent when the worktree is
  created and appears within the bounded wait
- **THEN** it is carried into the worktree and the home copy is removed

#### Scenario: Existing change is left in place
- **WHEN** the source already holds entries beyond `.openspec.yaml`, as when a
  `new change` command is re-run for a name that exists in the home checkout
- **THEN** nothing is copied or removed, the skip is logged, and creation continues
  unchanged

#### Scenario: Unsafe change name skips the carry
- **WHEN** the change name contains `/`, `\`, or `..`
- **THEN** no path is read, copied, or removed, the skip is logged, and creation
  proceeds unchanged

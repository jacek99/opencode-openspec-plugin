# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

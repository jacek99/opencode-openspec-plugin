# Spec Delta

## ADDED Requirements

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
The system SHALL evaluate a removal gate at snapshot time for a session whose directory
is a recorded worktree: the gate is open when the record's change name is no longer in
the active proposal list. The gate SHALL cover both archived and deleted or abandoned
changes and SHALL NOT require observing the archive command itself; one poll cycle of
latency is acceptable.

#### Scenario: Change archived opens the gate
- **WHEN** the session directory is a recorded worktree for change `sidebar-tweak` and
  `sidebar-tweak` is no longer an active proposal
- **THEN** the gate for that worktree is open

#### Scenario: Change still active keeps the gate closed
- **WHEN** the session directory is a recorded worktree for change `sidebar-tweak` and
  `sidebar-tweak` is still an active proposal
- **THEN** the gate for that worktree is closed

#### Scenario: Unrecorded directory never gates
- **WHEN** the session directory is not a recorded worktree
- **THEN** no gate is evaluated and no removal action is offered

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
republish the snapshot so the label disappears, and show a success toast.

#### Scenario: Tier 1 removal
- **WHEN** removal is invoked in a tier 1 session
- **THEN** the host worktree API removes the worktree without forcing, the record is
  cleared, the label disappears, and a success toast is shown

#### Scenario: Tier 2 removal
- **WHEN** removal is invoked in a tier 2 session
- **THEN** the worktrunk CLI removes the worktree's branch, the host worktree model is
  refreshed, the record is cleared, the label disappears, and a success toast is shown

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

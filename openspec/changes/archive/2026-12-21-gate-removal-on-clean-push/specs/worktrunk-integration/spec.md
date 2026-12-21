# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Blocked-removal hint
When the removal gate is closed only because of the worktree's git state — the change
has left the active proposal list but the worktree is dirty, unpushed, or undeterminable
— the sidebar SHALL render a muted, non-actionable hint reading `(commit & push to
enable worktree removal)` directly under the OpenSpec title line, following the removal
label's tier/toggle visibility rule. It SHALL NOT render while the change is active and
SHALL give way to the label within one poll cycle.

#### Scenario: Hint replaces the label slot while blocked
- **WHEN** the session is inside a recorded worktree whose change has left the active
  proposal list and whose worktree is dirty or has unpushed commits
- **THEN** the muted hint `(commit & push to enable worktree removal)` renders under the
  title line and is not clickable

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

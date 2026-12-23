# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

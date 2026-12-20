# worktrunk-integration Specification

## Purpose

When worktrunk (`wt`) manages a project's worktrees, the plugin creates each OpenSpec
proposal's worktree with wt at the moment the proposal name enters context and moves the
session into it, surfacing the integration in the sidebar with a live disable switch.

## Requirements

### Requirement: Worktrunk integration detection
The system SHALL classify worktrunk integration as one of three tiers at session start
and whenever worktree information updates: tier 1 (worktrunk plugin active) when
worktrunk is registered with the host as a worktree strategy; tier 2 (worktrunk CLI
active) when it is not registered but the `wt` CLI is on PATH; tier 3 (inactive)
otherwise.

#### Scenario: Worktrunk plugin registered
- **WHEN** worktrunk is registered with the host as a worktree strategy
- **THEN** integration is classified as tier 1 (worktrunk plugin active)

#### Scenario: Worktrunk CLI without plugin
- **WHEN** worktrunk is not registered with the host and the `wt` CLI is on PATH
- **THEN** integration is classified as tier 2 (worktrunk CLI active)

#### Scenario: No worktrunk
- **WHEN** worktrunk is not registered with the host and the `wt` CLI is not on PATH
- **THEN** integration is classified as tier 3 (inactive)

### Requirement: Proposal trigger starts worktree creation
When a tool call carries `openspec new change <name>` and integration is tier 1 or 2,
the toggle is enabled, and the session is not already inside a linked worktree, the
system SHALL create a worktree for the change and move the session into it. Tier 1
SHALL create through the host worktree API; tier 2 SHALL create the branch's worktree
through the worktrunk CLI and then refresh the host worktree model.

#### Scenario: Tier 1 creation
- **WHEN** a tool call carries `openspec new change sidebar-tweak` in a tier 1 session
- **THEN** the host worktree API creates the worktree for the change's branch

#### Scenario: Tier 2 creation
- **WHEN** a tool call carries `openspec new change sidebar-tweak` in a tier 2 session
- **THEN** the system creates the change's worktree through the worktrunk CLI, refreshes
  the host worktree model, and moves the session

#### Scenario: Tier 3 does nothing
- **WHEN** a tool call carries `openspec new change sidebar-tweak` in a tier 3 session
- **THEN** no worktree is created and the session stays put

### Requirement: Branch naming
The worktree branch SHALL be `<type>/<issue>-<change-name>`, where type is `bug/` when
the change name contains fix, bug, or hotfix keywords and `feature/` otherwise, and the
issue id is the first JIRA-style (`ABC-123`) or GitHub-style (`#123`) id found in the
session's messages, omitted when none is found.

#### Scenario: Issue id present
- **WHEN** the change name is `sidebar-tweak` and session messages mention `JIRA-12345`
- **THEN** the branch is `feature/JIRA-12345-sidebar-tweak`

#### Scenario: Bug fix keywords
- **WHEN** the change name is `fix-sidebar-crash` and no issue id appears in messages
- **THEN** the branch is `bug/fix-sidebar-crash`

#### Scenario: No issue id
- **WHEN** the change name is `sidebar-tweak` and no issue id appears in messages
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
inline title suffix reading `(Worktrunk)` right after the panel's `OpenSpec` name, on the
expanded and the collapsed title line alike, in the panel's muted text color and italic.
The suffix SHALL be absent when the toggle is off or when integration is tier 3. The
marker means worktree creation is
wt-managed — it SHALL NOT imply the worktrunk plugin is installed.

#### Scenario: Active integration shows the marker
- **WHEN** integration is tier 1 or tier 2 and the toggle is enabled
- **THEN** the title line reads `OpenSpec (Worktrunk)` — the suffix in the muted color,
  italic, right after the bold name — in both expanded and collapsed states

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

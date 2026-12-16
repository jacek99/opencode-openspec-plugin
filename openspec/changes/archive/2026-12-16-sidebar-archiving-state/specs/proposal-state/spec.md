# Spec Delta

## MODIFIED Requirements

### Requirement: State ladder
Each proposal SHALL be assigned exactly one state, by first match: `ready-to-archive` when its tasks are complete; `apply` when its tasks are in progress; `propose` when it has no tasks and its proposal, specs, and tasks artifacts are all done; `explore` otherwise. A proposal with an in-progress archive SHALL have state `archiving`, overriding the ladder. Artifact readiness beyond proposal/specs/tasks SHALL NOT affect the state.

#### Scenario: Completed tasks
- **WHEN** a proposal's tasks are complete
- **THEN** its state is `ready-to-archive` regardless of its artifact statuses

#### Scenario: In-progress tasks win over artifacts
- **WHEN** a proposal has at least one completed and one uncompleted task
- **THEN** its state is `apply` even if its artifacts are incomplete

#### Scenario: No tasks with core artifacts done
- **WHEN** a proposal has no task checkboxes and its proposal, specs, and tasks artifacts are all done
- **THEN** its state is `propose`

#### Scenario: Partially ready artifacts
- **WHEN** a proposal has no task checkboxes and any of its proposal, specs, or tasks artifact is not done
- **THEN** its state is `explore`

#### Scenario: Design artifact is ignored
- **WHEN** a proposal's design artifact is done, blocked, or absent
- **THEN** its state is what the ladder would assign without considering it

#### Scenario: In-progress archive overrides the ladder
- **WHEN** a proposal's tasks are complete and its archive is in progress
- **THEN** its state is `archiving`, not `ready-to-archive`

### Requirement: Poll cadence
The system SHALL fetch and derive at start-up, then repeat every 10 seconds (a single polling constant; no file watching), replacing the snapshot with each poll's result. It SHALL additionally fetch immediately after a tracked mutating archive command ends, without waiting for the next interval. A non-mutating archive-instructions command ending SHALL NOT trigger an event-driven fetch.

#### Scenario: First poll at start-up
- **WHEN** the poller starts
- **THEN** a fetch and derivation run immediately, without waiting for the first interval

#### Scenario: Periodic refresh
- **WHEN** 10 seconds elapse
- **THEN** the system fetches again and replaces the snapshot with the result

#### Scenario: Immediate refresh after a mutating archive command ends
- **WHEN** a tracked mutating archive command ends
- **THEN** the system fetches immediately, without waiting for the next interval

#### Scenario: Archive instructions ending does not refresh
- **WHEN** an `openspec instructions archive` command ends without a mutating archive command
- **THEN** no event-driven fetch runs and the archiving mark remains

## ADDED Requirements

### Requirement: Archive start detection
The system SHALL mark a proposal as archiving when a shell command starts in the project directory matching `openspec instructions archive --change <name>` or `openspec archive <name>`, parsing the change name from the command. When the name is unparseable, every `ready-to-archive` proposal SHALL be marked.

#### Scenario: Archive skill flow starts
- **WHEN** a shell command starts in the project directory matching `openspec instructions archive --change "add-ci"`
- **THEN** the proposal `add-ci` is marked archiving

#### Scenario: Classic CLI archive starts
- **WHEN** a shell command starts in the project directory matching `openspec archive add-ci`
- **THEN** the proposal `add-ci` is marked archiving

#### Scenario: Unparseable change name
- **WHEN** an archive command starts whose change name cannot be parsed
- **THEN** every proposal in state `ready-to-archive` is marked archiving

#### Scenario: Archive in another project directory
- **WHEN** an archive command starts in a different project directory
- **THEN** no proposal is marked archiving

### Requirement: Archive mark clearing
An archiving mark SHALL persist until its owning `openspec archive` command ends, a move into `changes/archive/` ends, the change vanishes from the fetched list, or 5 minutes elapse with no tracked command activity. A move into `changes/archive/` clears all marks; an `openspec archive` command clears exactly the marks recorded for that shell.

#### Scenario: Sticky through the silent sync phase
- **WHEN** the archive instructions fetch ends and no mutating archive command has run yet
- **THEN** the proposal remains marked archiving

#### Scenario: Archive move completes
- **WHEN** a command moving the change into `changes/archive/` ends
- **THEN** the system fetches immediately and the proposal is no longer marked archiving

#### Scenario: Disappeared change does not leave a stale mark
- **WHEN** a successful fetch no longer contains a marked change
- **THEN** that change's mark is deleted, so recreating the same name does not inherit it

#### Scenario: Unparseable archive command clears its own fallback marks
- **WHEN** an `openspec archive` command whose name could not be parsed ends after marking multiple proposals
- **THEN** exactly the marks created by that command are cleared and the system fetches immediately

#### Scenario: Aborted archive flow
- **WHEN** an archive flow stops without any mutating command running
- **THEN** the mark clears after the inactivity timeout and the proposal's state falls back to the ladder

# proposal-state Specification

## Purpose
Derived proposal state — ladder states, most-current marker, and progress counts — refreshed by a 10-second poll and published as a snapshot that UI consumers can request or subscribe to.

## Requirements

### Requirement: State ladder
Each proposal SHALL be assigned exactly one state, by first match: `ready-to-archive` when its tasks are complete; `apply` when its tasks are in progress; `propose` when it has no tasks and its proposal, specs, and tasks artifacts are all done; `explore` otherwise. A live task heartbeat SHALL upgrade `apply` to `applying`. A proposal with an in-progress archive SHALL have state `archiving`, overriding the ladder and any heartbeat. Artifact readiness beyond proposal/specs/tasks SHALL NOT affect the state.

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

#### Scenario: Live heartbeat upgrades apply
- **WHEN** a proposal's tasks are in progress and its heartbeat is live
- **THEN** its state is `applying`, not `apply`

#### Scenario: Archiving overrides a live heartbeat
- **WHEN** a proposal has a live heartbeat and its archive is in progress
- **THEN** its state is `archiving`, not `applying`

#### Scenario: Heartbeat does not upgrade completion
- **WHEN** a fetch completes a proposal's final task
- **THEN** its state is `ready-to-archive`, not `applying`

### Requirement: Apply heartbeat detection
The system SHALL record a heartbeat for a proposal when its completed task count differs between adjacent poll cycles when both fetches succeed, either direction counting as activity. A live heartbeat SHALL upgrade only the `apply` state. The first fetch after start-up SHALL record no heartbeat, having no baseline. A failed fetch SHALL reset the comparison baseline, so the next successful fetch records no heartbeat.

#### Scenario: Task tick recorded
- **WHEN** a fetch shows a proposal with 3 of 7 tasks complete where the previous fetch showed 2 of 7
- **THEN** a heartbeat is recorded for that proposal

#### Scenario: Untick recorded
- **WHEN** a fetch shows a proposal with 2 of 7 tasks complete where the previous fetch showed 3 of 7
- **THEN** a heartbeat is recorded for that proposal

#### Scenario: First fetch has no baseline
- **WHEN** the poller's first successful fetch shows in-progress tasks
- **THEN** no heartbeat is recorded from that fetch alone

#### Scenario: Failed fetch resets the baseline
- **WHEN** a successful fetch is followed by a failed fetch and then a successful fetch with a different completed task count
- **THEN** no heartbeat is recorded from the last fetch alone

#### Scenario: Unchanged counts are not activity
- **WHEN** consecutive successful fetches show the same completed task counts for every proposal
- **THEN** no heartbeat is recorded

### Requirement: Apply heartbeat expiry
A heartbeat SHALL persist until 10 minutes elapse without a completed-task change for that proposal, then its state SHALL fall back to the ladder. A heartbeat for a change absent from a successful fetch SHALL be dropped, so recreating the same name does not inherit it.

#### Scenario: Falls back after inactivity
- **WHEN** 10 minutes elapse with no completed-task change for a proposal whose heartbeat made it `applying`
- **THEN** its state falls back to `apply`

#### Scenario: Repeated ticks keep it live
- **WHEN** completed-task changes for a proposal continue with gaps under 10 minutes
- **THEN** the proposal remains `applying`

#### Scenario: Vanished change drops its heartbeat
- **WHEN** a successful fetch no longer contains a proposal with a recorded heartbeat
- **THEN** that heartbeat is dropped, and a later change with the same name starts without one

### Requirement: Most-current marker
The derived snapshot SHALL flag exactly one proposal as most-current: the first in fetch order, which the data layer guarantees is the most recently modified.

#### Scenario: Newest flagged
- **WHEN** a snapshot is derived from a fetch with one or more proposals
- **THEN** the first proposal is flagged most-current and no other proposal is

#### Scenario: Empty fetch
- **WHEN** a snapshot is derived from a fetch with no active proposals
- **THEN** the snapshot is valid and flags nothing

### Requirement: Progress counts
The snapshot SHALL carry each proposal's completed and total task counts verbatim from the fetch, for later rendering.

#### Scenario: Counts carried
- **WHEN** a snapshot is derived
- **THEN** each proposal's completed and total task counts equal the fetch's values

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

### Requirement: Change-only notification
The system SHALL notify subscribers exactly once per actual snapshot change: a poll whose derived snapshot is identical to the current one emits nothing; a poll whose snapshot differs emits one update.

#### Scenario: Unchanged snapshot
- **WHEN** a poll produces a derived snapshot identical to the current one
- **THEN** no update notification is emitted

#### Scenario: Changed snapshot
- **WHEN** a poll produces a derived snapshot that differs from the current one
- **THEN** exactly one update notification is emitted, carrying the new snapshot

### Requirement: Current-truth error snapshots
A failing poll SHALL replace the snapshot with its failure kind, not retain stale data: no-root when the fetch reports no OpenSpec root, and CLI-unavailable when the CLI is missing, crashing, or returning malformed output. A subsequent successful poll replaces it again.

#### Scenario: Transient CLI failure and recovery
- **WHEN** a poll fails with the CLI unavailable and a later poll succeeds
- **THEN** the snapshot is the CLI-unavailable kind after the failed poll, and the fetched proposals after the successful one

#### Scenario: No-root
- **WHEN** a poll reports no OpenSpec root
- **THEN** the snapshot becomes the no-root kind

### Requirement: Snapshot access
Consumers SHALL be able to request the current snapshot at any time and subscribe to snapshot updates. A request after start-up returns a real snapshot — one of the three kinds — never a "not yet fetched" placeholder.

#### Scenario: Request current snapshot
- **WHEN** a consumer requests the snapshot after start-up
- **THEN** it receives the current snapshot

#### Scenario: Subscribe to updates
- **WHEN** a consumer subscribes and a later poll changes the snapshot
- **THEN** the consumer receives the new snapshot

### Requirement: Archive start detection
The system SHALL mark a proposal as archiving when a matching archive command starts in the project directory, whether reported by a shell lifecycle event or an agent shell tool call. Matching SHALL recognize unquoted compound-command segments without treating quoted lookalikes as commands. When the name is unparseable, every `ready-to-archive` proposal SHALL be marked.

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

#### Scenario: Agent archive tool call starts
- **WHEN** an agent begins a shell tool call whose command targets `add-ci` in the project directory
- **THEN** the proposal `add-ci` is marked archiving before the tool call completes

#### Scenario: Compound archive command starts
- **WHEN** an unquoted segment of a compound shell command in the project directory matches an archive start command for `add-ci`
- **THEN** the proposal `add-ci` is immediately marked archiving

#### Scenario: Quoted archive lookalike starts
- **WHEN** a shell command starts with `echo "before && openspec archive add-ci; echo done"`
- **THEN** no proposal is marked archiving and no immediate fetch is triggered

### Requirement: Archive mark clearing
An archiving mark SHALL persist until its owning `openspec archive` command ends, a move into `changes/archive/` ends, the change vanishes from the fetched list, or 5 minutes pass without tracked activity. Host shell events and agent shell tool calls SHALL report ends. Matching SHALL recognize unquoted compound commands, not quoted lookalikes. A move clears all marks and scopes; a classic end removes its scope and clears a mark only when no other scope references it.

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

#### Scenario: Agent archive tool call ends
- **WHEN** an agent shell tool call running `openspec archive add-ci` ends after marking that proposal
- **THEN** exactly that call's marks are cleared and the system fetches immediately

#### Scenario: Compound archive move ends
- **WHEN** an agent shell tool call ends after an unquoted `&&` or `if/else` segment moves `add-ci` into `changes/archive/`
- **THEN** the system fetches immediately and the proposal is no longer marked archiving

#### Scenario: Duplicate classic archive scopes
- **WHEN** the same `openspec archive add-ci` command produces tool and host scopes with different IDs, and those scopes end one after the other
- **THEN** `add-ci` remains marked archiving after the first end and is cleared after the second, with an immediate fetch after each end

#### Scenario: Quoted archive move lookalike ends
- **WHEN** a command ends after `printf 'before && mv openspec/changes/add-ci openspec/changes/archive/add-ci; echo done'` while `add-ci` is marked archiving
- **THEN** the mark remains and no immediate fetch is triggered

# proposal-state Specification

## Purpose
Derived proposal state — ladder states, most-current marker, and progress counts — refreshed by a 10-second poll and published as a snapshot that UI consumers can request or subscribe to.

## Requirements

### Requirement: State ladder
Each proposal SHALL be assigned exactly one state, by first match: `ready-to-archive` when its tasks are complete; `apply` when its tasks are in progress; `propose` when it has no tasks and its proposal, specs, and tasks artifacts are all done; `explore` otherwise. Artifact readiness beyond proposal/specs/tasks SHALL NOT affect the state.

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
The system SHALL fetch and derive at start-up, then repeat every 10 seconds (a single polling constant; no file watching), replacing the snapshot with each poll's result.

#### Scenario: First poll at start-up
- **WHEN** the poller starts
- **THEN** a fetch and derivation run immediately, without waiting for the first interval

#### Scenario: Periodic refresh
- **WHEN** 10 seconds elapse
- **THEN** the system fetches again and replaces the snapshot with the result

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

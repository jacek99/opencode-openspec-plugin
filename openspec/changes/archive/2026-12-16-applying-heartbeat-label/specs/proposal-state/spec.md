# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

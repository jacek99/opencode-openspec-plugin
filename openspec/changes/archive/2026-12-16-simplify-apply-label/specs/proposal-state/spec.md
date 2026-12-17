# Spec Delta

## MODIFIED Requirements

### Requirement: State ladder
Each proposal SHALL be assigned exactly one state, by first match: `ready-to-archive` when its tasks are complete; `apply` when its tasks are in progress; `propose` when it has no tasks and its proposal, specs, and tasks artifacts are all done; `explore` otherwise. A live apply mark bound to the proposal SHALL upgrade `apply` to `applying`, regardless of its completed task count. A proposal with an in-progress archive SHALL have state `archiving`, overriding the ladder and any apply mark. Artifact readiness beyond proposal/specs/tasks SHALL NOT affect the state.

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

#### Scenario: Live apply mark upgrades apply
- **WHEN** a proposal's tasks are in progress and a live apply mark is bound to it
- **THEN** its state is `applying`, not `apply`

#### Scenario: Zero completed tasks with a live mark
- **WHEN** a proposal has zero completed tasks and a live apply mark is bound to it
- **THEN** its state is `applying`

#### Scenario: Partially completed from an interrupted apply
- **WHEN** a proposal has 3 of 7 tasks complete and no live apply mark is bound to it
- **THEN** its state is `apply`, not `applying`

#### Scenario: Archiving overrides a live apply mark
- **WHEN** a proposal has a live apply mark and its archive is in progress
- **THEN** its state is `archiving`, not `applying`

#### Scenario: Apply mark does not upgrade completion
- **WHEN** a fetch completes a proposal's final task while an apply mark is bound to it
- **THEN** its state is `ready-to-archive`, not `applying`

## REMOVED Requirements

### Requirement: Apply heartbeat detection
**Reason**: The completed-task heartbeat inferred apply activity indirectly and never fired during the whole first-apply window (no counts move until the first task completes); the session's `openspec-apply-change` skill activation is the direct signal that an apply workflow is running.
**Migration**: Superseded by the `Apply mark detection` requirement in this change.

### Requirement: Apply heartbeat expiry
**Reason**: A fixed TTL since the last count change expired mid-apply during one long task; the mark's lifetime is now gated by the session's execution state, not a timer.
**Migration**: Superseded by the `Apply mark lifetime` requirement in this change.

## ADDED Requirements

### Requirement: Apply mark detection
The system SHALL record an apply mark, bound to a change name, when the `openspec-apply-change` skill activates in a session whose project directory matches the plugin's. Each activation SHALL reset the binding, and the first openspec command carrying `--change <name>` in that session SHALL set it; only the bound change MAY read as applying. Only agent shell tool calls bind; host shell commands do not.

#### Scenario: Skill activation with no binding yet
- **WHEN** the `openspec-apply-change` skill activates in the project directory and no `--change` command has run in that session
- **THEN** no proposal is marked applying

#### Scenario: First status command binds
- **WHEN** the marked session runs `openspec status --change "add-ci" --json`
- **THEN** the apply mark is bound to `add-ci` and only `add-ci` may read as applying

#### Scenario: Other mid-flight changes stay unmarked
- **WHEN** the mark is bound to `add-ci` and another active change `add-auth` has 2 of 5 tasks complete
- **THEN** `add-auth` is not marked applying

#### Scenario: Skill activation in another project directory
- **WHEN** the `openspec-apply-change` skill activates in a session for a different project directory
- **THEN** no proposal is marked applying

#### Scenario: Another skill activation rebinds
- **WHEN** the mark is bound to `add-ci` and the skill activates again in the same session, after which `openspec status --change "add-logger" --json` runs
- **THEN** the mark is bound to `add-logger`, and `add-ci` is no longer marked applying

#### Scenario: Host shell command does not bind
- **WHEN** a host shell event reports `openspec status --change "add-ci" --json` in a session with no prior binding
- **THEN** no binding is created

### Requirement: Apply mark lifetime
A bound apply mark SHALL be live while its session has an execution open, or has shown activity within the last 10 minutes. When neither holds, the mark SHALL become inactive while retaining its session activation and binding so any later execution in that session can re-arm it. A mark for a change absent from a successful fetch SHALL be dropped, so recreating the same name does not inherit it.

#### Scenario: Long single task stays live
- **WHEN** the bound session is mid-execution running a 20-minute test suite
- **THEN** the mark stays live throughout and the change reads as applying

#### Scenario: Interrupted apply session goes quiet
- **WHEN** the bound session's execution ends and 10 minutes pass with no further activity
- **THEN** the mark is inactive and the change's state falls back to the ladder

#### Scenario: Re-arm on a later turn
- **WHEN** the mark was inactive after a pause and the user continues the apply in the same session, starting a new execution
- **THEN** the mark is live again and the change reads as applying

#### Scenario: Vanished change drops its mark
- **WHEN** a successful fetch no longer contains the bound change
- **THEN** the mark is dropped, and a later change with the same name starts unmarked

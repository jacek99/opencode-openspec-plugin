# Spec Delta

## MODIFIED Requirements

### Requirement: Skill-driven state ladder
Each proposal SHALL be assigned exactly one state. The newest live mark bound to it wins — `archiving`, `verifying`, or `applying` (reading `ready-for-verification` when tasks complete) — except a planning mark (`exploring`/`proposing`), which wins only over `drafting`; at `ready-to-apply` or beyond the durable state wins. Otherwise the durable ladder: `ready-to-archive` when tasks are complete; `ready-to-apply` when tasks are in progress or all four planning artifacts are done or skipped; `drafting`.

#### Scenario: Completed tasks rest at ready-to-archive
- **WHEN** a proposal's tasks are complete and no live mark is bound to it
- **THEN** its state is `ready-to-archive`

#### Scenario: In-progress tasks win over artifacts
- **WHEN** a proposal has at least one completed and one uncompleted task
- **THEN** its state is `ready-to-apply` even if its artifacts are incomplete

#### Scenario: No tasks with all four artifacts done
- **WHEN** a proposal has no task checkboxes and its proposal, design, specs, and tasks artifacts are all done
- **THEN** its state is `ready-to-apply`

#### Scenario: Missing design pins drafting
- **WHEN** a proposal has no task checkboxes and its design artifact is neither done nor skipped
- **THEN** its state is `drafting` even when its proposal, specs, and tasks artifacts are done

#### Scenario: Partially ready artifacts
- **WHEN** a proposal has no task checkboxes and any of its four artifacts is neither done nor skipped
- **THEN** its state is `drafting`

#### Scenario: A skipped artifact counts as satisfied
- **WHEN** a proposal has no task checkboxes and its proposal, design, and tasks artifacts are done while its specs artifact is skipped
- **THEN** its state is `ready-to-apply`

#### Scenario: Newest archive mark wins
- **WHEN** an archive command mark is the newest live mark bound to a proposal
- **THEN** its state is `archiving`, regardless of older live marks or the durable ladder

#### Scenario: Live exploring mark overlays the ladder
- **WHEN** the newest live mark bound to a proposal is exploring and its durable ladder state is `drafting`
- **THEN** the proposal's state is `exploring`

#### Scenario: Live proposing mark overlays the ladder
- **WHEN** the newest live mark bound to a proposal is proposing and its durable ladder state is `drafting`
- **THEN** the proposal's state is `proposing`

#### Scenario: A planning mark yields at the durable gate
- **WHEN** the newest live mark bound to a proposal is exploring or proposing and its durable ladder state is `ready-to-apply` or `ready-to-archive`
- **THEN** its state is the durable state, not the mark's phase — and it settles there within one poll tick of the durable state arriving

#### Scenario: Live apply mark with tasks in progress
- **WHEN** the newest live mark bound to a proposal is applying and its tasks are in progress
- **THEN** its state is `applying`

#### Scenario: Live apply mark completes its tasks
- **WHEN** a fetch completes a proposal's final task while an apply mark is the newest live mark bound to it
- **THEN** its state is `ready-for-verification`, not `applying` and not `ready-to-archive`

#### Scenario: Live verify mark
- **WHEN** the newest live mark bound to a proposal is verifying
- **THEN** its state is `verifying` regardless of task completion

#### Scenario: Mark expiry settles to the durable ladder
- **WHEN** a proposal's live mark goes inactive with its tasks complete
- **THEN** its state settles to `ready-to-archive`

#### Scenario: Partially completed from an interrupted apply
- **WHEN** a proposal has 3 of 7 tasks complete and no live mark is bound to it
- **THEN** its state is `ready-to-apply`, not `applying`

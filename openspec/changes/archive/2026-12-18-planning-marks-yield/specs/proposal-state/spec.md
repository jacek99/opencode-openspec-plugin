# Spec Delta

## MODIFIED Requirements

### Requirement: Skill mark binding
A session's mark SHALL bind to a change on the first openspec command it runs that carries a name: positional `openspec new change "<name>"` or `--change "<name>"`. A `new change` command SHALL also promote the phase to proposing. An applying or verifying activation SHALL inherit the previous binding; exploring and proposing start unbound. A name-bearing command binds an unbound mark and rebinds on a differing name. Binding applies to every phase; only agent shell tool calls bind.

#### Scenario: New change command binds
- **WHEN** a proposing-marked session runs `openspec new change "add-auth"`
- **THEN** the mark binds to `add-auth` and `add-auth` may read as proposing

#### Scenario: New change promotes an exploring mark
- **WHEN** an exploring-marked session runs `openspec new change "add-auth"`
- **THEN** the mark's phase becomes proposing and it binds to `add-auth`, which may read as proposing

#### Scenario: New change promotes an applying mark
- **WHEN** an applying-marked session runs `openspec new change "add-auth"`
- **THEN** the mark's phase becomes proposing and binds to `add-auth`; `add-auth` does not read as applying

#### Scenario: First status command binds
- **WHEN** an applying-marked session runs `openspec status --change "add-ci" --json`
- **THEN** the mark is bound to `add-ci` and only `add-ci` may read as applying

#### Scenario: Exploring binds to the referenced change
- **WHEN** an exploring-marked session runs `openspec status --change "add-auth" --json` and `add-auth`'s durable state is drafting
- **THEN** `add-auth` reads as exploring while the mark stays live

#### Scenario: Other mid-flight changes stay unmarked
- **WHEN** the mark is bound to `add-ci` and another active change `add-auth` has 2 of 5 tasks complete
- **THEN** `add-auth` shows only its durable ladder state

#### Scenario: Verify activation inherits the binding
- **WHEN** the mark is bound to `add-ci` and `openspec-verify-change` activates in that session
- **THEN** `add-ci` reads as verifying without any new command

#### Scenario: Differing name-bearing command rebinds
- **WHEN** the mark is bound to `add-ci` and `openspec status --change "add-logger" --json` runs
- **THEN** the mark rebinds to `add-logger`, and `add-ci` is no longer overlaid by that session

#### Scenario: Host shell command does not bind
- **WHEN** a host shell event reports `openspec status --change "add-ci" --json` in a session with no prior binding
- **THEN** no binding is created

#### Scenario: Skill prompt text does not bind
- **WHEN** a skill activates whose prompt text mentions `add-auth` and no name-bearing openspec command runs in that session
- **THEN** the mark stays unbound

### Requirement: Skill-driven state ladder
Each proposal SHALL be assigned exactly one state. The newest live mark bound to it wins — `archiving`, `verifying`, or `applying` (reading `ready-for-verification` when tasks complete) — except a planning mark (`exploring`/`proposing`), which wins only over `drafting`; at `ready-to-apply` or beyond the durable state wins. Otherwise the durable ladder: `ready-to-archive` when tasks are complete; `ready-to-apply` when tasks are in progress or all four planning artifacts are done; `drafting`.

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
- **WHEN** a proposal has no task checkboxes and its design artifact is not done
- **THEN** its state is `drafting` even when its proposal, specs, and tasks artifacts are done

#### Scenario: Partially ready artifacts
- **WHEN** a proposal has no task checkboxes and any of its four artifacts is not done
- **THEN** its state is `drafting`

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

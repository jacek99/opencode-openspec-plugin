# Spec Delta

## MODIFIED Requirements

### Requirement: Most-current marker
The derived snapshot SHALL flag exactly one proposal as most-current: the proposal bound to the newest live bound mark; when no live bound mark exists, the first in fetch order, which the data layer guarantees is the most recently modified. With no proposals and no live bound marks, nothing SHALL be flagged.

#### Scenario: Newest live mark is flagged
- **WHEN** a live applying mark is bound to `add-ci` while `add-auth` is first in fetch order
- **THEN** `add-ci` is flagged most-current and `add-auth` is not

#### Scenario: Newest flagged
- **WHEN** a snapshot is derived from a fetch with one or more proposals and no live marks
- **THEN** the first proposal is flagged most-current and no other proposal is

#### Scenario: Empty fetch
- **WHEN** a snapshot is derived from a fetch with no active proposals and no live marks
- **THEN** the snapshot is valid and flags nothing

## REMOVED Requirements

### Requirement: State ladder
**Reason**: The file-derived ladder and mark-overlay rules are rewritten by the skill-driven lifecycle redesign; several scenarios reverse outright (the design artifact now counts; a live apply mark completing its tasks now reads `ready-for-verification`).
**Migration**: Replaced by the ADDED `Skill-driven state ladder` requirement in this change, which states the full new ladder and overlay precedence.

### Requirement: Apply mark detection
**Reason**: Superseded by phase-mapped skill mark detection covering the whole proposal lifecycle, of which apply is one phase.
**Migration**: Replaced by the `Skill mark detection` and `Skill mark binding` requirements in this change; apply binding keeps its rules within the generalized model.

### Requirement: Apply mark lifetime
**Reason**: Superseded by skill mark lifetime applying the same liveness rule to every lifecycle phase.
**Migration**: Replaced by the `Skill mark lifetime` requirement; the execution-open and 10-minute activity rules are retained unchanged.

## ADDED Requirements

### Requirement: Skill-driven state ladder
Each proposal SHALL be assigned exactly one state: the newest live mark bound to it wins — `archiving`, `exploring`, `proposing`, `verifying`, or `applying` (which reads `ready-for-verification` when its tasks are complete); with no live bound mark, the durable ladder: `ready-to-archive` when tasks are complete; `ready-to-apply` when tasks are in progress or all four artifacts (proposal, design, specs, tasks) are done; `drafting` otherwise.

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
- **WHEN** the newest live mark bound to a proposal is exploring
- **THEN** the proposal's state is `exploring`, overriding its durable ladder state

#### Scenario: Live proposing mark overlays the ladder
- **WHEN** the newest live mark bound to a proposal is proposing
- **THEN** the proposal's state is `proposing` even when all four artifacts are done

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

### Requirement: Skill mark detection
Per session, the system SHALL record the newest lifecycle skill activation in the project directory as that session's phase mark, replacing any previous one, mapping: explore → exploring; the authoring family → proposing; apply → applying; verify → verifying. Archive skills mark via archive commands, not activation. `openspec-sync-specs`, `openspec-onboard`, and the `openspec` router are ignored.

#### Scenario: Authoring family sets proposing
- **WHEN** any of `openspec-propose`, `openspec-new-change`, `openspec-ff-change`, `openspec-continue-change`, `openspec-update-change` activates in the project directory
- **THEN** the session's phase mark is proposing

#### Scenario: Apply skill sets applying
- **WHEN** `openspec-apply-change` activates in the project directory
- **THEN** the session's phase mark is applying

#### Scenario: Verify skill sets verifying
- **WHEN** `openspec-verify-change` activates in the project directory
- **THEN** the session's phase mark is verifying

#### Scenario: A newer skill replaces the phase
- **WHEN** a session's applying mark is live and `openspec-verify-change` activates in it
- **THEN** the session's phase mark becomes verifying

#### Scenario: Explore sets an exploring mark
- **WHEN** `openspec-explore` activates in the project directory
- **THEN** the session's phase mark is exploring and initially unbound

#### Scenario: Ignored skills leave the mark alone
- **WHEN** `openspec-sync-specs` (or `openspec-onboard`, or the `openspec` router) activates
- **THEN** the session's phase mark is unchanged

#### Scenario: Skill activation in another project directory
- **WHEN** a lifecycle skill activates in a session for a different project directory
- **THEN** no phase mark is created

#### Scenario: Archive skill does not mark on activation
- **WHEN** `openspec-archive-change` activates and no archive command has run
- **THEN** no proposal reads as archiving from the activation alone

### Requirement: Skill mark binding
A session's mark SHALL bind to a change on the first openspec command it runs that carries a name: positional `openspec new change "<name>"` or `--change "<name>"`. An applying or verifying activation SHALL inherit the binding of the session's previous mark; exploring and proposing activations start unbound. A name-bearing command binds an unbound mark, and rebinds a mark whose binding names a different change. Binding applies to every phase, exploring included; only agent shell tool calls bind.

#### Scenario: New change command binds
- **WHEN** a proposing-marked session runs `openspec new change "add-auth"`
- **THEN** the mark binds to `add-auth` and `add-auth` may read as proposing

#### Scenario: First status command binds
- **WHEN** an applying-marked session runs `openspec status --change "add-ci" --json`
- **THEN** the mark is bound to `add-ci` and only `add-ci` may read as applying

#### Scenario: Exploring binds to the referenced change
- **WHEN** an exploring-marked session runs `openspec status --change "add-auth" --json`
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

### Requirement: Skill mark lifetime
A mark SHALL be live while its session has an execution open, or has shown activity within the last 10 minutes; otherwise inactive, retaining its phase and any binding so a later execution re-arms it. A verifying mark also rests when its session goes idle after the verify turn. A mark whose change is absent from a successful fetch SHALL be dropped, so recreating the same name starts unmarked. Archive marks keep their existing clearing rules.

#### Scenario: Long single task stays live
- **WHEN** the bound session is mid-execution running a 20-minute test suite
- **THEN** the mark stays live throughout and the change reads with its phase

#### Scenario: Quiet session settles to the ladder
- **WHEN** the bound session's execution ends and 10 minutes pass with no further activity
- **THEN** the mark is inactive and the change shows its durable ladder state

#### Scenario: Unbound activity expires
- **WHEN** an unbound exploring mark's session ends its execution and 10 minutes pass with no further activity
- **THEN** the mark is inactive and the snapshot carries no unbound activity

#### Scenario: Re-arm on a later turn
- **WHEN** an inactive mark's session starts a new execution continuing the same phase
- **THEN** the mark is live again and the change reads with its phase

#### Scenario: Vanished change drops its mark
- **WHEN** a successful fetch no longer contains the bound change
- **THEN** the mark is dropped, and a later change with the same name starts unmarked

#### Scenario: Verify expiry rests at ready-to-archive
- **WHEN** a verifying mark goes inactive on a change whose tasks are complete
- **THEN** the change's state settles to `ready-to-archive`

#### Scenario: Verify rests when the session goes idle
- **WHEN** the session's verifying mark is bound to a complete change and the session goes idle
- **THEN** the change reads as its durable state, `ready-to-archive`

### Requirement: Same-proposal conflict resolution
When multiple live marks are bound to the same proposal, the mark with the latest activation SHALL drive its state. Archive command marks participate with their mark time. When the newest mark expires, the newest remaining live mark drives.

#### Scenario: Later verification wins over earlier apply
- **WHEN** session A's applying mark is bound to `add-ci` and session B's verifying mark binds to `add-ci` later
- **THEN** `add-ci` reads as `verifying`

#### Scenario: The newer mark expires first
- **WHEN** the verifying mark from the later session goes inactive while the earlier applying mark is still live
- **THEN** `add-ci` reads as `applying` again

### Requirement: Unbound activity in snapshot
The snapshot SHALL carry at most one unbound activity — the newest live unbound mark's phase (exploring, or proposing before its first binding) — for detached rendering; none is carried once every live mark is bound or no mark exists.

#### Scenario: Exploring before any name
- **WHEN** an exploring mark is live and unbound
- **THEN** the snapshot carries one unbound activity: exploring

#### Scenario: Proposing before the scaffold command
- **WHEN** a proposing mark is live and no name-bearing command has run in its session
- **THEN** the snapshot carries one unbound activity: proposing

#### Scenario: Binding clears the unbound activity
- **WHEN** the unbound mark binds to a change
- **THEN** the snapshot carries no unbound activity and the overlay moves to the proposal's row

#### Scenario: No unbound marks
- **WHEN** every live mark is bound (or none exists)
- **THEN** the snapshot carries no unbound activity

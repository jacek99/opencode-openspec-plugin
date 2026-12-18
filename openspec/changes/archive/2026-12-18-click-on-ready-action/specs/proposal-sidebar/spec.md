# Spec Delta

## REMOVED Requirements

### Requirement: Read-only panel
**Reason**: The ready-state status labels become launchers (issue #35): clicking `Ready to apply`, `Ready to verify`, or `Ready to archive` starts a session turn that runs the matching bundled lifecycle skill. The blanket read-only ban is replaced by a launcher contract — the panel still never mutates OpenSpec data itself.
**Migration**: The `Launcher panel` requirement below carries over the unchanged no-direct-mutation guarantee and adds the single sanctioned action.

## ADDED Requirements

### Requirement: Launcher panel
The panel SHALL NOT mutate OpenSpec data itself, and the only OpenSpec lifecycle action it SHALL offer is starting a session turn that runs a bundled lifecycle skill. No row, command, or other panel surface SHALL write, archive, or otherwise mutate OpenSpec data directly, and the prompt.footer fallback SHALL remain non-interactive.

#### Scenario: No direct mutation
- **WHEN** the panel renders proposals
- **THEN** no row or command exposed by the panel writes, archives, or otherwise mutates OpenSpec data directly

#### Scenario: Footer fallback stays inert
- **WHEN** the panel is collapsed and the footer item is visible
- **THEN** the footer item offers no action

### Requirement: Ready-label click starts the lifecycle action
When a proposal row's state is `ready-to-apply`, `ready-for-verification`, or `ready-to-archive`, its status label SHALL be clickable, and a click SHALL start a turn in the current session carrying the matching bundled lifecycle skill and text naming that row's change, so the action targets the row the user clicked. Status labels in every other state SHALL NOT start a turn.

#### Scenario: Click Ready to apply
- **WHEN** the user clicks the `Ready to apply` label of the proposal `add-ci`
- **THEN** a turn starts in the current session carrying the `openspec-apply-change` skill with text naming `add-ci` (e.g. `openspec apply add-ci`)

#### Scenario: Click Ready to verify
- **WHEN** the user clicks the `Ready to verify` label of the proposal `add-auth`
- **THEN** a turn starts in the current session carrying the `openspec-verify-change` skill with text naming `add-auth` (e.g. `openspec verify add-auth`)

#### Scenario: Click Ready to archive
- **WHEN** the user clicks the `Ready to archive` label of the proposal `add-ci`
- **THEN** a turn starts in the current session carrying the `openspec-archive-change` skill with text naming `add-ci` (e.g. `openspec archive add-ci`)

#### Scenario: Non-ready labels do nothing
- **WHEN** the user clicks the status label of a row in any state other than the three ready states
- **THEN** no turn starts

### Requirement: Ready-label affordance color
The status labels of the three ready states SHALL render in the theme's success base color — the same token the progress bar uses — and status labels in every other state SHALL render in the muted color.

#### Scenario: Ready labels read as actionable
- **WHEN** a row's state is `ready-to-apply`, `ready-for-verification`, or `ready-to-archive`
- **THEN** its status label renders in the theme's success base color

#### Scenario: Other labels stay muted
- **WHEN** a row's state is `drafting`, `proposing`, `applying`, `verifying`, `archiving`, or `exploring`
- **THEN** its status label renders in the theme's muted color

### Requirement: Busy-session queueing and click dedupe
A click SHALL start the turn immediately when the target session is idle and no launch for that (action, change) pair is still queued, and SHALL queue it to run when the running turn ends when the session is mid-turn. At most one queued launch SHALL exist per (action, change) pair: further clicks on the same pair while its launch is queued SHALL add nothing; a click on a different pair SHALL queue its own launch.

#### Scenario: Click while idle
- **WHEN** the session is idle and the user clicks a ready label
- **THEN** the turn starts immediately

#### Scenario: Click while a turn is running
- **WHEN** the session is mid-turn and the user clicks a ready label
- **THEN** the invocation is queued and runs when the running turn ends

#### Scenario: Repeated clicks add nothing
- **WHEN** the user clicks the `Ready to apply` label of `add-ci` twice while the session is mid-turn
- **THEN** exactly one queued launch exists for the (apply, `add-ci`) pair

#### Scenario: A still-queued launch survives an idle reading
- **WHEN** the (apply, `add-ci`) launch is queued and the session momentarily reads idle before the queue flushes
- **AND** the user clicks the `Ready to apply` label of `add-ci` again
- **THEN** no additional launch is added and the queued launch remains

#### Scenario: A different row still queues
- **WHEN** the (apply, `add-ci`) launch is queued and the user clicks the `Ready to archive` label of `add-auth`
- **THEN** a second queued launch is added for the (archive, `add-auth`) pair, and both run in turn

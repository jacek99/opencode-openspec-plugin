# Spec Delta

## MODIFIED Requirements

### Requirement: Ready-label click starts the lifecycle action
When a proposal row's state is `ready-to-apply`, `ready-for-verification`, or `ready-to-archive`, its status label SHALL be clickable, and a click SHALL start a turn in the current session carrying the matching bundled lifecycle skill and text naming that row's change, so the action targets the clicked row. The turn SHALL run on the model selected in the prompt; a click that cannot carry a selection the prompt made SHALL start no turn. Status labels in every other state SHALL NOT start a turn.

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

## ADDED Requirements

### Requirement: The launched turn runs on the model selected in the prompt
A click SHALL commit the model currently selected in the prompt to the target session before the turn starts, so the launched turn runs on that model instead of the model of the previous turn. The commit SHALL happen at click time for a queued launch as well. When the prompt has no model selected, the click SHALL start the turn without a commit.

#### Scenario: The selected model is committed before the turn
- **WHEN** the prompt's selected model is `anthropic/claude-haiku` and the user clicks the `Ready to apply` label of `add-ci`
- **THEN** the session's model is set to `anthropic/claude-haiku` before the turn starts and the turn runs on it

#### Scenario: A queued launch commits at click time
- **WHEN** the session is mid-turn and the user clicks the `Ready to apply` label of `add-ci`
- **THEN** the selected model is committed to the session at click time and the queued turn runs on it

#### Scenario: No selected model launches without a commit
- **WHEN** the prompt has no model selected and the user clicks the `Ready to apply` label of `add-ci`
- **THEN** the turn starts and no model is committed

### Requirement: A click that cannot carry the selected model starts no turn
When the host can start a turn but exposes no prompt model selection or no session model commit, a click SHALL start no turn and SHALL tell the user to update OpenCode (`/update`). When committing the selected model fails, a click SHALL start no turn and SHALL surface the error, and the next click on that label SHALL retry the commit.

#### Scenario: An out-of-date host refuses the launch
- **WHEN** the host can start a turn but exposes no prompt model selection or no session model commit
- **AND** the user clicks the `Ready to apply` label of `add-ci`
- **THEN** no turn starts and the user is told to run `/update`

#### Scenario: A failing commit refuses the launch
- **WHEN** committing the selected model fails
- **AND** the user clicks the `Ready to apply` label of `add-ci`
- **THEN** no turn starts and the error is surfaced to the user

#### Scenario: The next click retries a failed commit
- **WHEN** a commit failed and the user clicks the `Ready to apply` label of `add-ci` again
- **THEN** the commit is attempted again

# Spec Delta

## MODIFIED Requirements

### Requirement: State labels
Each row SHALL display the proposal's derived state as `Explore`, `Propose`, `Ready to apply`, `Applying...`, `Ready to archive`, or `Archiving...`.

#### Scenario: One row per ladder state
- **WHEN** proposals in all four base ladder states are active
- **THEN** their rows are labeled `Explore`, `Propose`, `Ready to apply`, and `Ready to archive` respectively

#### Scenario: Applying proposal
- **WHEN** a proposal's state is applying
- **THEN** its row is labeled `Applying...`

#### Scenario: Archiving proposal
- **WHEN** a proposal's state is archiving
- **THEN** its row is labeled `Archiving...`

### Requirement: Progress bar
Each row SHALL display the proposal's completed/total task progress as a bar with the `X/Y` count, colored with the theme's success base (opencode-quota's regular-status update color, read live so it follows theme switches), and not rendered when the proposal has no tasks.

#### Scenario: In-progress proposal
- **WHEN** a proposal's state is Ready to apply with 2 of 7 tasks complete
- **THEN** its row shows a proportionally filled bar colored with the theme's success base, with the count `2/7`

#### Scenario: Ready-to-archive proposal
- **WHEN** a proposal's state is Ready to archive
- **THEN** its bar is fully filled

#### Scenario: Proposal without tasks
- **WHEN** a proposal has no tasks
- **THEN** its row renders no bar and no count

### Requirement: Collapsed detail line
When the panel is collapsed, the plugin SHALL render the title line reading `▶ OpenSpec`, and underneath it the most-current proposal's state label and name as a single line, e.g. `Ready to apply sidebar-panel-proposals-list`. With no active proposals, the title line SHALL render alone.

#### Scenario: Collapse with active proposals
- **WHEN** the panel is collapsed and the newest proposal is `add-ci` in state Ready to apply
- **THEN** the panel renders `▶ OpenSpec` and one detail line reading `Ready to apply add-ci`

#### Scenario: Collapse with no active proposals
- **WHEN** the panel is collapsed and there are no active proposals
- **THEN** the panel renders the title line and no detail line

### Requirement: Live snapshot updates
The panel SHALL reflect the current snapshot; updates SHALL appear without restarting the plugin or toggling the panel.

#### Scenario: A proposal completes its tasks
- **WHEN** a poll produces a snapshot where a proposal's state changed from Ready to apply to Ready to archive
- **THEN** the panel re-renders with that proposal's new state label and full bar

#### Scenario: Update arrives during initial load
- **WHEN** an `updated` event arrives while the initial `get()` call is pending
- **THEN** the panel renders the event snapshot and the pending call's older result does not replace it

#### Scenario: First get races the host's lazy plugin load
- **WHEN** the initial `get()` is rejected because the plugin's server part is still registering
- **THEN** the store retries the call and the panel populates once it resolves, without a TUI restart

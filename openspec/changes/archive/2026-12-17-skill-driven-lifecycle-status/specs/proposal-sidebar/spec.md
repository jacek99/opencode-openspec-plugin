# Spec Delta

## MODIFIED Requirements

### Requirement: Sidebar panel lists active proposals
When OpenCode runs at an OpenSpec root, the plugin SHALL render a sidebar panel led by a title line `▼ OpenSpec`, then — when the snapshot carries an unbound activity — one detached `Exploring...`/`Proposing...` row, then one two-line row per active proposal in snapshot order. Each row's first line shows the full name, `▸` only on the most-current row, wherever it appears; the second line the state label, then the bar with its `X/Y` count when the proposal has tasks. The host clips overflow.

#### Scenario: Rows match the snapshot
- **WHEN** the snapshot contains N active proposals
- **THEN** the panel renders the title line and exactly N two-line rows in snapshot order, with only the most-current row marked `▸`

#### Scenario: Long proposal names
- **WHEN** a proposal name is longer than the available sidebar width
- **THEN** the row's first line still shows the full name and the host clips the overflow

#### Scenario: Detached activity row rides on top
- **WHEN** the snapshot carries an unbound exploring activity and two active proposals
- **THEN** the panel renders one `Exploring...` row above both proposal rows, with no bar and no count

#### Scenario: No unbound activity, no detached row
- **WHEN** the snapshot carries no unbound activity
- **THEN** the panel renders only the title line and proposal rows

### Requirement: Collapsed detail line
When the panel is collapsed, the plugin SHALL render the title line reading `▶ OpenSpec`; with active proposals, underneath it the most-current proposal's state label and name as a single line, e.g. `Ready to apply sidebar-panel-proposals-list`; with zero proposals and an unbound activity, a single line with the activity label (`Exploring...` or `Proposing...`); with nothing to show, the title line alone.

#### Scenario: Collapse with active proposals
- **WHEN** the panel is collapsed and the newest proposal is `add-ci` in state Ready to apply
- **THEN** the panel renders `▶ OpenSpec` and one detail line reading `Ready to apply add-ci`

#### Scenario: Collapse while exploring with no proposals
- **WHEN** the panel is collapsed, the snapshot has zero proposals, and it carries an unbound exploring activity
- **THEN** the panel renders `▶ OpenSpec` and one detail line reading `Exploring...`

#### Scenario: Collapse with no active proposals
- **WHEN** the panel is collapsed and there are no active proposals and no unbound activity
- **THEN** the panel renders the title line and no detail line

### Requirement: Empty state row
When expanded at an OpenSpec root with no active proposals, the panel SHALL render the title line and one row: the unbound activity row (`Exploring...` or `Proposing...`) when the snapshot carries one, otherwise a `No active proposals` row.

#### Scenario: Exploring replaces the empty row
- **WHEN** the snapshot reports zero active proposals, carries an unbound exploring activity, and the panel is expanded
- **THEN** the panel renders the title line and one `Exploring...` row, and no `No active proposals` row

#### Scenario: No active changes
- **WHEN** the snapshot reports zero active proposals and no unbound activity, and the panel is expanded
- **THEN** the panel renders the title line and one `No active proposals` row

## REMOVED Requirements

### Requirement: State labels
**Reason**: The durable `Explore`/`Propose` labels are replaced by the skill-driven label set — `Drafting`, phase overlays, and the verification states — whose meanings differ from the old durable labels.
**Migration**: Replaced by the ADDED `Sidebar state labels` requirement with the new label-to-state mapping.

## ADDED Requirements

### Requirement: Sidebar state labels
Each row SHALL display the proposal's derived state as `Drafting`, `Ready to apply`, `Proposing...`, `Applying...`, `Ready to verify`, `Verifying...`, `Ready to archive`, or `Archiving...`, and an exploring overlay as `Exploring...`.

#### Scenario: Durable ladder states
- **WHEN** proposals in every durable ladder state are active (docs incomplete, ready to apply, ready to archive)
- **THEN** their rows are labeled `Drafting`, `Ready to apply`, and `Ready to archive` respectively

#### Scenario: Proposing proposal
- **WHEN** a proposal's state is proposing
- **THEN** its row is labeled `Proposing...`

#### Scenario: Applying proposal
- **WHEN** a proposal's state is applying
- **THEN** its row is labeled `Applying...`

#### Scenario: Exploring proposal
- **WHEN** a proposal's state is exploring
- **THEN** its row is labeled `Exploring...`

#### Scenario: Ready to verify
- **WHEN** a proposal's state is ready-for-verification
- **THEN** its row is labeled `Ready to verify`

#### Scenario: Verifying proposal
- **WHEN** a proposal's state is verifying
- **THEN** its row is labeled `Verifying...`

#### Scenario: Archiving proposal
- **WHEN** a proposal's state is archiving
- **THEN** its row is labeled `Archiving...`

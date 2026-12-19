# Spec Delta

## MODIFIED Requirements

### Requirement: Sidebar panel lists active proposals
When OpenCode runs at an OpenSpec root, the plugin SHALL render a sidebar panel led by a title line — a non-bold triangle `▼` followed by the name `OpenSpec` in bold, both in the theme's base text color — then — when the snapshot carries an unbound activity — one detached `Exploring...`/`Proposing...` row, then one two-line row per active proposal in snapshot order. Each row's first line shows the full name, `▸` only on the most-current row, wherever it appears; the second line the state label, then the bar with its `X/Y` count when the proposal has tasks. The host clips overflow.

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

#### Scenario: Title matches the other sidebar panels
- **WHEN** the panel is expanded
- **THEN** the title line renders `▼` non-bold and `OpenSpec` in bold, both in the theme's base text color

### Requirement: Collapsed detail line
When the panel is collapsed, the plugin SHALL render the title line — a non-bold triangle `▶` followed by the name `OpenSpec` in bold, both in the theme's base text color; with active proposals, underneath it the most-current proposal's state label and name as a single line, e.g. `Ready to apply sidebar-panel-proposals-list`; with zero proposals and an unbound activity, a single line with the activity label (`Exploring...` or `Proposing...`); with nothing to show, the title line alone.

#### Scenario: Collapse with active proposals
- **WHEN** the panel is collapsed and the newest proposal is `add-ci` in state Ready to apply
- **THEN** the panel renders `▶ OpenSpec` and one detail line reading `Ready to apply add-ci`

#### Scenario: Collapse while exploring with no proposals
- **WHEN** the panel is collapsed, the snapshot has zero proposals, and it carries an unbound exploring activity
- **THEN** the panel renders `▶ OpenSpec` and one detail line reading `Exploring...`

#### Scenario: Collapse with no active proposals
- **WHEN** the panel is collapsed and there are no active proposals and no unbound activity
- **THEN** the panel renders the title line and no detail line

#### Scenario: Collapsed title stays bold
- **WHEN** the panel is collapsed
- **THEN** the title line renders `▶` non-bold and `OpenSpec` in bold, both in the theme's base text color

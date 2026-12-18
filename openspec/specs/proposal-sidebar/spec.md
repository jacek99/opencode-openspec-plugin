# proposal-sidebar Specification

## Purpose

The persistent OpenCode sidebar panel that surfaces active OpenSpec proposals: a quota-style title bar, per-proposal rows with state and progress, a collapsed detail line, the palette command that switches between them, and the empty and error surfaces when OpenSpec data cannot be shown.

## Requirements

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

### Requirement: Collapse toggle command
The plugin SHALL register a palette command `OpenSpec: Toggle Sidebar` that toggles the panel between expanded and collapsed; clicking the panel's title line SHALL toggle as well (opencode-quota's affordance). The command SHALL have no keybind and no slash alias; the panel SHALL start expanded, and the collapse state SHALL live only for the current session.

#### Scenario: Toggle from the palette
- **WHEN** the user runs `OpenSpec: Toggle Sidebar` from the command palette
- **THEN** the panel switches between the expanded rows and the collapsed detail line

#### Scenario: Session-only collapse
- **WHEN** the panel is collapsed and OpenCode restarts
- **THEN** the panel starts expanded again

### Requirement: Empty state row
When expanded at an OpenSpec root with no active proposals, the panel SHALL render the title line and one row: the unbound activity row (`Exploring...` or `Proposing...`) when the snapshot carries one, otherwise a `No active proposals` row.

#### Scenario: Exploring replaces the empty row
- **WHEN** the snapshot reports zero active proposals, carries an unbound exploring activity, and the panel is expanded
- **THEN** the panel renders the title line and one `Exploring...` row, and no `No active proposals` row

#### Scenario: No active changes
- **WHEN** the snapshot reports zero active proposals and no unbound activity, and the panel is expanded
- **THEN** the panel renders the title line and one `No active proposals` row

### Requirement: CLI-unavailable error row
When the openspec CLI is missing, crashing, or unsupported, the panel SHALL render the title line and one error row reading `openspec CLI unavailable (requires >= 1.11.0 < 3)`, in both expanded and collapsed states.

#### Scenario: CLI unavailable while expanded
- **WHEN** the snapshot kind is CLI-unavailable and the panel is expanded
- **THEN** the panel renders the error row

#### Scenario: CLI unavailable while collapsed
- **WHEN** the snapshot kind is CLI-unavailable and the panel is collapsed
- **THEN** the panel still renders the error row

### Requirement: No-root renders nothing
When the project has no OpenSpec root, the panel SHALL render nothing at all — no rows, no error row, no collapsed line — regardless of collapse state.

#### Scenario: Not an OpenSpec project
- **WHEN** the snapshot kind is no-root
- **THEN** the panel contributes no visible content in either collapse state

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

### Requirement: Read-only panel
The panel SHALL be read-only: it SHALL NOT offer or trigger any write, archive, or other OpenSpec-mutating action.

#### Scenario: No mutating actions
- **WHEN** the panel renders proposals
- **THEN** no row or command exposed by the panel mutates OpenSpec data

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


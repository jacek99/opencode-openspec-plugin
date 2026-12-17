# proposal-sidebar Specification

## Purpose

The persistent OpenCode sidebar panel that surfaces active OpenSpec proposals: a quota-style title bar, per-proposal rows with state and progress, a collapsed detail line, the palette command that switches between them, and the empty and error surfaces when OpenSpec data cannot be shown.

## Requirements

### Requirement: Sidebar panel lists active proposals
When OpenCode runs at an OpenSpec root with active proposals, the plugin SHALL render a sidebar panel led by a title line `▼ OpenSpec` (disclosure triangle + plugin name), then one two-line row per active proposal in snapshot order (most-current first). Each row's first line SHALL show the full proposal name with `▸` only on the most-current row; the second line the state label, then the bar with its `X/Y` count when the proposal has tasks. The host clips overflow.

#### Scenario: Rows match the snapshot
- **WHEN** the snapshot contains N active proposals
- **THEN** the panel renders the title line and exactly N two-line rows in snapshot order, with only the first row marked `▸`

#### Scenario: Long proposal names
- **WHEN** a proposal name is longer than the available sidebar width
- **THEN** the row's first line still shows the full name and the host clips the overflow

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

### Requirement: Collapse toggle command
The plugin SHALL register a palette command `OpenSpec: Toggle Sidebar` that toggles the panel between expanded and collapsed; clicking the panel's title line SHALL toggle as well (opencode-quota's affordance). The command SHALL have no keybind and no slash alias; the panel SHALL start expanded, and the collapse state SHALL live only for the current session.

#### Scenario: Toggle from the palette
- **WHEN** the user runs `OpenSpec: Toggle Sidebar` from the command palette
- **THEN** the panel switches between the expanded rows and the collapsed detail line

#### Scenario: Session-only collapse
- **WHEN** the panel is collapsed and OpenCode restarts
- **THEN** the panel starts expanded again

### Requirement: Empty state row
When expanded at an OpenSpec root with no active proposals, the panel SHALL render the title line and a `No active proposals` row.

#### Scenario: No active changes
- **WHEN** the snapshot reports zero active proposals and the panel is expanded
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

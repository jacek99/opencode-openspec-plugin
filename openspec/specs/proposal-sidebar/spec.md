# proposal-sidebar Specification

## Purpose

The persistent OpenCode sidebar panel that surfaces active OpenSpec proposals: a quota-style title bar, per-proposal rows with state and progress, a collapsed detail line, the palette command that switches between them, and the empty and error surfaces when OpenSpec data cannot be shown.

## Requirements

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

### Requirement: Collapsed detail line colors
When the panel is collapsed and the detail line shows the most-current proposal, the line SHALL follow the expanded rows' color hierarchy: the state label SHALL render in the theme's muted color (unchanged from the collapsed line's current label color) and the proposal name SHALL render in the theme's base text color — the same token the expanded rows use for the name line. The line stays a single line and never becomes a click target; the title line's colors are unaffected.

#### Scenario: Collapsed name matches the expanded rows
- **WHEN** the panel is collapsed and the newest proposal is shown on the detail line
- **THEN** the state label renders in the theme's muted color and the proposal name renders in the theme's base text color, the same color the expanded rows render the name in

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
The panel SHALL reflect the current snapshot; updates SHALL appear without restarting the plugin or toggling the panel. The panel's project directory SHALL be resolved at evaluation time — not captured when the plugin loads — so a session directory change re-binds the panel without a plugin re-setup. The panel SHALL apply an `updated` event only when the event and the panel both belong to a project directory and the two directories are the same; any other `updated` event SHALL be ignored.

#### Scenario: A proposal completes its tasks
- **WHEN** a poll produces a snapshot where a proposal's state changed from Ready to apply to Ready to archive
- **THEN** the panel re-renders with that proposal's new state label and full bar

#### Scenario: Update arrives during initial load
- **WHEN** an `updated` event from the panel's own project directory arrives while the initial `get()` call is pending
- **THEN** the panel renders the event snapshot and the pending call's older result does not replace it

#### Scenario: First get races the host's lazy plugin load
- **WHEN** the initial `get()` is rejected because the plugin's server part is still registering
- **THEN** the store retries the call and the panel populates once it resolves, without a TUI restart

#### Scenario: Update from another project directory
- **WHEN** an `updated` event arrives carrying a project directory other than the panel's own, before or during the panel's initial load
- **THEN** the panel ignores the event, keeps showing its own project's proposals, and an initial `get()` still in flight completes and populates the panel

#### Scenario: Update without a known project directory
- **WHEN** an `updated` event arrives carrying no project directory, or the panel's own project directory is unknown
- **THEN** the panel ignores the event and keeps its current snapshot

#### Scenario: Session moves into a created worktree
- **WHEN** the session's directory changes after a worktrunk worktree is created and the next `updated` event arrives for the new directory
- **THEN** the panel renders that event's snapshot — the worktree's proposals and, when integration is active, the `(worktrunk detected)` marker — without a plugin re-setup

#### Scenario: Pre-move data does not outlive the move
- **WHEN** the panel shows the previous directory's snapshot at the moment worktrunk moves the session into a newly created worktree
- **THEN** the panel replaces it with the next `updated` event's snapshot for the new directory within one poll cycle (~10 s) of the move

### Requirement: Sidebar re-mount re-fetch
Whenever the host mounts the panel's sidebar slot, the panel SHALL re-fetch the snapshot for the project directory resolved at that moment, unless a fetch for that same directory is already in flight and no newer event has superseded it; a fetch dispatched before that re-fetch SHALL NOT apply its result afterwards.

#### Scenario: Sidebar re-mount re-fetches after a move home
- **WHEN** the session has moved from a worktree back to the home directory, the home snapshot is unchanged so no `updated` event for it arrives, and the host mounts the sidebar slot for a new session or tab
- **THEN** the panel re-fetches the home directory's snapshot and renders it, dropping worktree-scoped state such as the worktrunk removal label

#### Scenario: A fetch superseded by the re-mount re-fetch
- **WHEN** a `get()` dispatched before a sidebar re-mount re-fetch resolves after the re-fetch was dispatched
- **THEN** its result is not applied; the re-fetch's result populates the panel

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

### Requirement: Launcher panel
The panel SHALL NOT mutate OpenSpec data itself, and the only OpenSpec lifecycle action it SHALL offer is starting a session turn that runs a bundled lifecycle skill. No row, command, or other panel surface SHALL write, archive, or otherwise mutate OpenSpec data directly, and the prompt.footer fallback SHALL remain non-interactive.

#### Scenario: No direct mutation
- **WHEN** the panel renders proposals
- **THEN** no row or command exposed by the panel writes, archives, or otherwise mutates OpenSpec data directly

#### Scenario: Footer fallback stays inert
- **WHEN** the panel is collapsed and the footer item is visible
- **THEN** the footer item offers no action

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

### Requirement: Rejected queued launches are retryable
When a queue request is rejected, the system SHALL stop treating that launch as queued. The next eligible click SHALL retry it immediately, and a late rejection SHALL NOT remove a newer queued launch for the same action and change.

#### Scenario: A rejected queued launch retries on the next click
- **WHEN** the queue request for (apply, `add-ci`) is rejected and the session is idle
- **AND** the user clicks the `Ready to apply` label of `add-ci`
- **THEN** that click starts the turn immediately without requiring a second retry click

#### Scenario: A stale rejection preserves a newer queued launch
- **WHEN** an older queue request for (apply, `add-ci`) rejects after a newer request for that pair has been queued
- **THEN** the newer launch remains deduplicated and further clicks add nothing while it is still queued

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

### Requirement: A fetched snapshot from another directory is never displayed
The panel SHALL discard a fetched snapshot whose project directory is known and differs from the panel's current project directory. When either directory is unknown — a panel without a current project directory, or a snapshot from a server that predates the directory stamp — the panel SHALL apply the snapshot as it did before provenance existed; unverifiable provenance SHALL NOT leave a panel permanently empty.

#### Scenario: Get result from another project directory
- **WHEN** a fetch resolves with a snapshot whose project directory is not the panel's current project directory
- **THEN** the panel discards it and no proposal data from it is displayed

#### Scenario: Fetch result while the panel's directory is unknown
- **WHEN** a fetch resolves while the panel's current project directory is unknown
- **THEN** the panel applies the result, as before provenance was stamped

#### Scenario: Snapshot without a directory
- **WHEN** a fetch resolves with a snapshot that carries no project directory
- **THEN** the panel applies it, because its provenance cannot be compared

### Requirement: Fetching continues until an applicable snapshot arrives
Discarding a fetched snapshot SHALL NOT end the fetch cycle. The panel keeps fetching on its retry schedule until a snapshot it can apply arrives — by fetch or by `updated` event — or a newer fetch supersedes it.

#### Scenario: Mismatched get result after a worktree switch
- **WHEN** the session's directory has just switched to a new worktree and an in-flight fetch resolves with the previous directory's snapshot
- **THEN** the panel discards it without displaying its proposals and fetches again on the retry schedule

#### Scenario: Matching retry result ends the cycle
- **WHEN** a retry fetch resolves with a snapshot for the panel's current project directory
- **THEN** the panel applies that snapshot and stops the retry cycle

#### Scenario: Matching event ends the cycle first
- **WHEN** a fetch result has been discarded for a directory mismatch and an `updated` event for the panel's current project directory arrives before the next retry resolves
- **THEN** the panel applies the event's snapshot and a later mismatched fetch result does not replace it


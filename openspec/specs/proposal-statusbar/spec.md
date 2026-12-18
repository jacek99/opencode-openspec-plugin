# proposal-statusbar Specification

## Purpose

The status-bar fallback that keeps the most-current OpenSpec proposal visible as a right-aligned item in the session screen's footer row (appended via the `prompt.footer` slot, after the host's own status items) when the sidebar panel is collapsed or the host's whole sidebar is hidden: what it shows, when it appears and hides, and how it truncates.

## Requirements

### Requirement: Status-bar item while the panel is collapsed or the host sidebar is hidden
While the sidebar panel is collapsed or the host's whole sidebar is hidden, the plugin SHALL contribute a status-bar item in the session screen's footer row via the `prompt.footer` slot, right-aligned to the row's end, reading the most-current proposal's (first in snapshot order) name in the theme's muted text color. While the panel is expanded and the host sidebar is visible, the plugin SHALL contribute no such item.

#### Scenario: Right-aligned, undelimited
- **WHEN** the item is visible
- **THEN** it sits at the far right end of the footer row, after the host's own status items, with no separator characters around it

#### Scenario: Collapsed with an active proposal
- **WHEN** the panel is collapsed and the most-current proposal is `add-ci` in the apply state with 2 of 7 tasks complete
- **THEN** the session footer shows the item `add-ci 2/7`

#### Scenario: Expanded panel
- **WHEN** the panel is expanded at an OpenSpec root with active proposals and the host sidebar is visible
- **THEN** the session footer shows no OpenSpec item

#### Scenario: Toggling the panel
- **WHEN** the user toggles the panel between expanded and collapsed
- **THEN** the footer item disappears and reappears accordingly, in the same session

#### Scenario: Host sidebar hidden
- **WHEN** the host's whole sidebar is hidden (its Hide sidebar keybind, Ctrl+X B) while the panel is expanded
- **THEN** the footer item appears for the most-current proposal, the plugin learning of the hiding through its own sidebar slot render being unmounted

#### Scenario: Host sidebar shown again
- **WHEN** the host sidebar is brought back while the panel stays expanded
- **THEN** the footer item disappears in the same session

### Requirement: Progress counter only in the Apply phase
When the most-current proposal's state is `ready-to-apply` or `applying` with a nonzero total task count, the item SHALL include the proposal's completed/total count after the name (`add-ci 2/7`), rendered in the same theme color as the sidebar's progress bar. Every other state, and a `ready-to-apply` or `applying` proposal with zero total tasks, SHALL show the name alone with no counter — matching the sidebar's rule of rendering no bar and no count for taskless proposals.

#### Scenario: Apply-phase proposal with tasks
- **WHEN** the panel is collapsed and the most-current proposal is `add-ci` in the ready-to-apply state with 2 of 7 tasks complete
- **THEN** the footer item reads `add-ci 2/7`, its counter in the sidebar progress bar's theme color

#### Scenario: Other ladder states
- **WHEN** the most-current proposal is in the drafting, exploring, proposing, ready-for-verification, verifying, ready-to-archive, or archiving state
- **THEN** the footer item shows the name alone, with no counter

#### Scenario: Taskless proposal
- **WHEN** the panel is collapsed and the most-current proposal has zero total tasks
- **THEN** the footer item shows the name alone, with no counter

### Requirement: Truncation to the footer width budget
The footer message — the `<name>[ X/Y]` text — SHALL fit within a fixed 40-column width budget. When the proposal name would push the message past that budget, the plugin SHALL truncate the name with a trailing ellipsis character; the progress counter, when present, SHALL always remain intact.

#### Scenario: Long proposal name
- **WHEN** the most-current proposal is in the apply state with 3 of 7 tasks complete and a name long enough that the item would exceed 40 columns
- **THEN** the item stays within 40 columns, the name is cut with a trailing `…`, and the `3/7` counter is fully visible

#### Scenario: Short proposal name
- **WHEN** the item fits within 40 columns as built
- **THEN** the name is shown in full with no ellipsis

### Requirement: Hidden when there is nothing to show
The footer item SHALL be absent when there are zero active proposals and no unbound activity, when the project has no OpenSpec root, or when the openspec CLI is unavailable. With zero active proposals and an unbound activity, the item SHALL read the activity label (`Exploring...` or `Proposing...`). The footer SHALL NOT render any error or placeholder text in those states; the sidebar panel remains the sole error surface.

#### Scenario: No active proposals
- **WHEN** the panel is collapsed and the snapshot reports zero active proposals and no unbound activity
- **THEN** the footer shows no OpenSpec item

#### Scenario: Exploring with no proposals
- **WHEN** the panel is collapsed and the snapshot reports zero active proposals carrying an unbound exploring activity
- **THEN** the footer shows the item `Exploring...`

#### Scenario: No OpenSpec root
- **WHEN** the project has no OpenSpec root
- **THEN** the footer shows no OpenSpec item in either collapse state

#### Scenario: CLI unavailable
- **WHEN** the openspec CLI is missing, crashing, or unsupported and the panel is collapsed
- **THEN** the footer shows no OpenSpec item, while the sidebar panel shows its error row

### Requirement: Live snapshot updates
The footer item SHALL reflect the current snapshot; snapshot changes SHALL appear in the item without restarting the plugin or re-toggling the panel.

#### Scenario: A proposal progresses
- **WHEN** the panel is collapsed and a poll produces a new completed-tasks count for the most-current proposal
- **THEN** the footer item re-renders with the new `X/Y` count


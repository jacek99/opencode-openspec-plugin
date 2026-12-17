# Spec Delta

## MODIFIED Requirements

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

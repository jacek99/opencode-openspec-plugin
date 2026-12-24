# Spec Delta

## MODIFIED Requirements

### Requirement: Front page has a dedicated worktrunk-integration section
The front page SHALL carry a section dedicated to the worktrunk integration, describing what it does end to end: worktree creation per proposal, tier detection, branch naming, the session move, the disable toggle, the safe removal gate, the removal close flow with its upstream pull refresh, and the verified-additive creation guard. The top menu SHALL link to it as `Worktrunk`.

#### Scenario: Visitor reads the worktrunk section
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it describes worktree creation per proposal when worktrunk is active (tier 1 through the host API, tier 2 through the `wt` CLI), branch naming (`feature/` or `bug/` plus the change name, with the first JIRA-style id from the original prompt when present), and the session moving into the created worktree

#### Scenario: Visitor reads the safety behaviors
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it describes the live disable toggle, the completed-change removal gate with its actionable removal label, silent degradation on creation failure, and the explicit refusal of removal with uncommitted changes

#### Scenario: Visitor reads the removal close flow
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it describes the removal close flow — the session moves home first, the worktree is removed, the default branch is refreshed with a `git pull`, an animated in-flight row (`Removing worktree & pulling upstream...`) spans the wait, and `Closing session....` reads for about a second before the session's tab closes on the home screen
- **AND** it states that the moved-home session is kept — retrievable from the session list with its history

#### Scenario: Visitor reads the pull-failure hold
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it states that a failed pull holds the view open with an error row instead of closing the tab

#### Scenario: Visitor reads the verified-additive creation guard
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it states that worktree creation is verified additive — the session only moves into a directory proven to be a new worktree, never the main checkout or the session's own directory

#### Scenario: Top menu anchors to the section
- **WHEN** a visitor clicks the `Worktrunk` pill in the top menu
- **THEN** the front page scrolls to the worktrunk-integration section

# Spec Delta

## MODIFIED Requirements

### Requirement: Branch naming
The worktree branch SHALL be `<type>/<issue>-<change-name>`, where type is `bug/` when
the change name contains fix, bug, or hotfix keywords and `feature/` otherwise, and the
issue id is the first JIRA-style (`ABC-123`) id found in the session's original prompt,
omitted when none is found. Ids directly followed by a decimal suffix and GitHub-style
(`#123`) ids SHALL NOT count.

#### Scenario: Issue id present
- **WHEN** the change name is `sidebar-tweak` and the session's original prompt mentions `JIRA-12345`
- **THEN** the branch is `feature/JIRA-12345-sidebar-tweak`

#### Scenario: Id only outside the original prompt
- **WHEN** the change name is `sidebar-tweak`, the original prompt mentions no JIRA-style id, and a later user message or any assistant message mentions `JIRA-12345`
- **THEN** the branch is `feature/sidebar-tweak`

#### Scenario: GitHub-style id is not recognized
- **WHEN** the original prompt mentions `#8080` and no JIRA-style id
- **THEN** the branch carries no issue id

#### Scenario: Version-like token is rejected
- **WHEN** the original prompt mentions `GLM-5.3` and no other JIRA-style id
- **THEN** the branch carries no issue id

#### Scenario: Bug fix keywords
- **WHEN** the change name is `fix-sidebar-crash` and no JIRA-style id appears in the original prompt
- **THEN** the branch is `bug/fix-sidebar-crash`

#### Scenario: No issue id
- **WHEN** the change name is `sidebar-tweak` and no JIRA-style id appears in the original prompt
- **THEN** the branch is `feature/sidebar-tweak`

# Spec Delta: worktrunk-integration

## MODIFIED Requirements

### Requirement: Worktrunk title marker
While integration is tier 1 or 2 and the toggle is enabled, the sidebar SHALL render an
inline title suffix reading `(worktrunk detected)` right after the panel's `OpenSpec`
name, on the expanded and the collapsed title line alike, in the panel's muted text
color and italic. The suffix SHALL be absent when the toggle is off or when integration
is tier 3. The marker means worktrunk was detected in the session's project — it SHALL
NOT imply the worktrunk plugin is installed.

#### Scenario: Active integration shows the marker
- **WHEN** integration is tier 1 or tier 2 and the toggle is enabled
- **THEN** the title line reads `OpenSpec (worktrunk detected)` — the suffix in the
  muted color, italic, right after the bold name — in both expanded and collapsed states

#### Scenario: Inactive integration hides the marker
- **WHEN** integration is tier 3 or the toggle is off
- **THEN** the title line reads plain `OpenSpec` with no suffix

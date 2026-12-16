# Spec Delta

## MODIFIED Requirements

### Requirement: State labels
Each row SHALL display the proposal's derived state as `Explore`, `Propose`, `Apply`, `Applying...`, `Ready to archive`, or `Archiving...`.

#### Scenario: One row per ladder state
- **WHEN** proposals in all four base ladder states are active
- **THEN** their rows are labeled `Explore`, `Propose`, `Apply`, and `Ready to archive` respectively

#### Scenario: Applying proposal
- **WHEN** a proposal's state is applying
- **THEN** its row is labeled `Applying...`

#### Scenario: Archiving proposal
- **WHEN** a proposal's state is archiving
- **THEN** its row is labeled `Archiving...`

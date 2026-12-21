# Spec Delta

## MODIFIED Requirements

### Requirement: Most-current marker
The derived snapshot SHALL flag exactly one proposal as most-current whenever proposals exist: the proposal bound to the newest live bound mark whose name is present in the fetch. Marks naming absent proposals SHALL be ignored for marker selection. When no live bound mark names a fetched proposal, the first in fetch order SHALL be flagged. With no proposals, nothing SHALL be flagged.

#### Scenario: Newest live mark is flagged
- **WHEN** a live applying mark is bound to `add-ci` while `add-auth` is first in fetch order
- **THEN** `add-ci` is flagged most-current and `add-auth` is not

#### Scenario: Newer absent mark does not hide an older matching mark
- **WHEN** a live mark is bound to fetched proposal `add-ci` and a newer live mark names absent proposal `ghost-change`
- **THEN** `add-ci` is flagged most-current and every other proposal is not

#### Scenario: Only absent marks fall back to fetch order
- **WHEN** a fetch contains proposals but every live bound mark names an absent proposal
- **THEN** the first proposal in fetch order is flagged most-current and no other proposal is

#### Scenario: Newest flagged
- **WHEN** a snapshot is derived from a fetch with one or more proposals and no live marks
- **THEN** the first proposal is flagged most-current and no other proposal is

#### Scenario: Empty fetch
- **WHEN** a snapshot is derived from a fetch with no active proposals and no live marks
- **THEN** the snapshot is valid and flags nothing

#### Scenario: Empty fetch with an absent mark
- **WHEN** a snapshot is derived from a fetch with no active proposals and a live bound mark names an absent proposal
- **THEN** the snapshot is valid and flags nothing

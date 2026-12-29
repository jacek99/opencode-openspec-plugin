# Spec Delta
## ADDED Requirements
### Requirement: Snapshot carries its source directory
Every snapshot — `ok`, `no-root`, and `cli-unavailable` alike — SHALL carry the project directory of the server plugin instance that produced it: the directory its fetch ran in. The field SHALL be optional on the wire, so a snapshot from a server that predates the stamp stays valid; when present it SHALL be a string, and a snapshot whose directory is not a string SHALL be treated as malformed and SHALL NOT be applied by any consumer.

#### Scenario: ok snapshot carries the directory
- **WHEN** the data layer produces an `ok` snapshot for a project directory
- **THEN** the snapshot carries that directory

#### Scenario: error snapshots carry the directory
- **WHEN** the data layer produces a `no-root` or `cli-unavailable` snapshot for a project directory
- **THEN** the snapshot carries that directory

#### Scenario: Snapshot without a directory stays valid
- **WHEN** a snapshot arrives without a directory
- **THEN** it is accepted as valid with unknown provenance

#### Scenario: Snapshot with a non-string directory is malformed
- **WHEN** a snapshot arrives with a directory that is not a string
- **THEN** it is rejected as malformed and not applied by any consumer

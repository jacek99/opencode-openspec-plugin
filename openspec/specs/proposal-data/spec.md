# proposal-data Specification

## Purpose
The plugin's data source: turns openspec CLI output into a typed proposal
list with normalized fetch outcomes and a session-assumed CLI version, for
consumption by every later UI slice.

## Requirements

### Requirement: Fetch and join proposal data
The system SHALL fetch proposal data from the openspec CLI and return the
joined list of active proposals, preserving the CLI's most-recent-first
order (the most-current proposal is the first entry).

#### Scenario: Active changes present
- **WHEN** the CLI reports multiple active changes with tasks and artifact statuses
- **THEN** the fetch outcome is ok and the returned list contains every change joined with its per-change status data, newest first

#### Scenario: Empty project
- **WHEN** the CLI reports an openspec root with no active changes
- **THEN** the fetch outcome is ok with zero proposals

### Requirement: Proposal model
The system SHALL expose, for each proposal: its name, last-modified time,
completed and total task counts, task status, and the per-artifact statuses
as reported by the CLI. Artifacts SHALL be carried as reported, without
state interpretation — deriving state from them is a later slice.

#### Scenario: Model fields
- **WHEN** a proposal is returned
- **THEN** it carries name, lastModified, completedTasks, totalTasks, taskStatus, and artifacts with per-artifact status

### Requirement: Session-assumed CLI version
The system SHALL determine the installed openspec CLI's version once at
plugin startup and assume it for the rest of the session; the version SHALL
be re-determined when OpenCode restarts its config. The session-assumed
version SHALL be exposed to consuming layers.

#### Scenario: Startup probe
- **WHEN** the plugin starts
- **THEN** the CLI version is determined from the CLI's version output and retained for the session

#### Scenario: Config restart
- **WHEN** OpenCode restarts its config
- **THEN** the CLI version is re-determined and assumed for the new session

### Requirement: Supported CLI range
The system SHALL support openspec CLI versions >= 1.11.0 and < 3. Output
from either major within this range SHALL be handled by one parse path. A
version outside the range SHALL be treated as CLI-unavailable.

#### Scenario: Supported 1.x
- **WHEN** the session-assumed version is >= 1.11.0 and < 2
- **THEN** proposal data is fetched normally

#### Scenario: Supported 2.x
- **WHEN** the session-assumed version is >= 2 and < 3
- **THEN** proposal data is fetched normally

#### Scenario: Out-of-range version
- **WHEN** the determined version is below 1.11.0 or >= 3
- **THEN** the fetch outcome is cli-unavailable

### Requirement: Normalized fetch outcomes
The system SHALL expose exactly three fetch outcomes: ok (with proposals),
no-root, and cli-unavailable.

#### Scenario: No openspec root
- **WHEN** the CLI reports that no openspec root exists for the workspace
- **THEN** the fetch outcome is no-root

#### Scenario: CLI unavailable
- **WHEN** the openspec CLI cannot be spawned, returns unparseable output, or the startup version probe failed
- **THEN** the fetch outcome is cli-unavailable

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

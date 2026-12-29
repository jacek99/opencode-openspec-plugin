# Spec Delta
## ADDED Requirements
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

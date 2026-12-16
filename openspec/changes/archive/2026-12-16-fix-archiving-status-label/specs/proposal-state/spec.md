# Spec Delta

## MODIFIED Requirements

### Requirement: Archive start detection
The system SHALL mark a proposal as archiving when a matching archive command starts in the project directory, whether reported by a shell lifecycle event or an agent shell tool call. Matching SHALL recognize unquoted compound-command segments without treating quoted lookalikes as commands. When the name is unparseable, every `ready-to-archive` proposal SHALL be marked.

#### Scenario: Archive skill flow starts
- **WHEN** a shell command starts in the project directory matching `openspec instructions archive --change "add-ci"`
- **THEN** the proposal `add-ci` is marked archiving

#### Scenario: Classic CLI archive starts
- **WHEN** a shell command starts in the project directory matching `openspec archive add-ci`
- **THEN** the proposal `add-ci` is marked archiving

#### Scenario: Unparseable change name
- **WHEN** an archive command starts whose change name cannot be parsed
- **THEN** every proposal in state `ready-to-archive` is marked archiving

#### Scenario: Archive in another project directory
- **WHEN** an archive command starts in a different project directory
- **THEN** no proposal is marked archiving

#### Scenario: Agent archive tool call starts
- **WHEN** an agent begins a shell tool call whose command targets `add-ci` in the project directory
- **THEN** the proposal `add-ci` is marked archiving before the tool call completes

#### Scenario: Compound archive command starts
- **WHEN** an unquoted segment of a compound shell command in the project directory matches an archive start command for `add-ci`
- **THEN** the proposal `add-ci` is immediately marked archiving

#### Scenario: Quoted archive lookalike starts
- **WHEN** a shell command starts with `echo "before && openspec archive add-ci; echo done"`
- **THEN** no proposal is marked archiving and no immediate fetch is triggered

### Requirement: Archive mark clearing
An archiving mark SHALL persist until its owning `openspec archive` command ends, a move into `changes/archive/` ends, the change vanishes from the fetched list, or 5 minutes pass without tracked activity. Host shell events and agent shell tool calls SHALL report ends. Matching SHALL recognize unquoted compound commands, not quoted lookalikes. A move clears all marks and scopes; a classic end removes its scope and clears a mark only when no other scope references it.

#### Scenario: Sticky through the silent sync phase
- **WHEN** the archive instructions fetch ends and no mutating archive command has run yet
- **THEN** the proposal remains marked archiving

#### Scenario: Archive move completes
- **WHEN** a command moving the change into `changes/archive/` ends
- **THEN** the system fetches immediately and the proposal is no longer marked archiving

#### Scenario: Disappeared change does not leave a stale mark
- **WHEN** a successful fetch no longer contains a marked change
- **THEN** that change's mark is deleted, so recreating the same name does not inherit it

#### Scenario: Unparseable archive command clears its own fallback marks
- **WHEN** an `openspec archive` command whose name could not be parsed ends after marking multiple proposals
- **THEN** exactly the marks created by that command are cleared and the system fetches immediately

#### Scenario: Aborted archive flow
- **WHEN** an archive flow stops without any mutating command running
- **THEN** the mark clears after the inactivity timeout and the proposal's state falls back to the ladder

#### Scenario: Agent archive tool call ends
- **WHEN** an agent shell tool call running `openspec archive add-ci` ends after marking that proposal
- **THEN** exactly that call's marks are cleared and the system fetches immediately

#### Scenario: Compound archive move ends
- **WHEN** an agent shell tool call ends after an unquoted `&&` or `if/else` segment moves `add-ci` into `changes/archive/`
- **THEN** the system fetches immediately and the proposal is no longer marked archiving

#### Scenario: Duplicate classic archive scopes
- **WHEN** the same `openspec archive add-ci` command produces tool and host scopes with different IDs, and those scopes end one after the other
- **THEN** `add-ci` remains marked archiving after the first end and is cleared after the second, with an immediate fetch after each end

#### Scenario: Quoted archive move lookalike ends
- **WHEN** a command ends after `printf 'before && mv openspec/changes/add-ci openspec/changes/archive/add-ci; echo done'` while `add-ci` is marked archiving
- **THEN** the mark remains and no immediate fetch is triggered

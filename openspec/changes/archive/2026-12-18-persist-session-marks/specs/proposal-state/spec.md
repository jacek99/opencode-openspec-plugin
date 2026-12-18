# Spec Delta

## ADDED Requirements

### Requirement: Session mark persistence across plugin reloads
Session marks SHALL persist in durable plugin storage, written through on every mutation, and SHALL be restored before the first snapshot published after a plugin reload. Restored entries older than the mark TTL at restore time SHALL be discarded. Archive marks and the open-execution set SHALL NOT persist.

#### Scenario: Reload mid-apply keeps the overlay
- **WHEN** the plugin reloads while a live applying mark is bound to `add-ci`
- **THEN** the first snapshot published after the reload shows `add-ci` as applying, with the mark's phase and binding intact

#### Scenario: Mutations survive a later reload
- **WHEN** a bound mark rebinds to a differing change and the plugin reloads
- **THEN** the restored mark is bound to the new name only, and the previously bound change shows its durable state

#### Scenario: A mark set during the restore read is not clobbered
- **WHEN** a session mark is created while the persisted table is still being read
- **THEN** the restored entries do not overwrite it, and that mark behaves as if no reload happened

#### Scenario: A mark deleted during the restore read stays deleted
- **WHEN** a session mark is deleted (verifying session goes idle, or its bound change vanishes) while the persisted table is still being read
- **THEN** the restored entries do not re-create it, and the change shows its durable state

#### Scenario: Stale-at-restore is discarded
- **WHEN** a persisted mark's last activity is older than the mark TTL at restore time
- **THEN** it is discarded: the change shows its durable state and a later execution does not re-arm it

#### Scenario: Restored mark obeys vanished-change reconciliation
- **WHEN** a restored mark is bound to a change absent from a successful fetch
- **THEN** the mark is dropped, so a later change with the same name starts unmarked

#### Scenario: Unreadable stored value starts clean
- **WHEN** the stored marks value is missing or malformed
- **THEN** the poller starts with no marks and every change shows its durable state, without failing

#### Scenario: Archive marks do not persist
- **WHEN** the plugin reloads while an archive command is in flight
- **THEN** no archiving overlay is restored; the change shows its durable state until a new mark or sweep applies

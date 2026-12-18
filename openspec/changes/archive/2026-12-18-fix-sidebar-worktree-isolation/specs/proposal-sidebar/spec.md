# Spec Delta

## MODIFIED Requirements

### Requirement: Live snapshot updates
The panel SHALL reflect the current snapshot; updates SHALL appear without restarting the plugin or toggling the panel. The panel SHALL apply an `updated` event only when the event and the panel both belong to a project directory and the two directories are the same; any other `updated` event SHALL be ignored.

#### Scenario: A proposal completes its tasks
- **WHEN** a poll produces a snapshot where a proposal's state changed from Ready to apply to Ready to archive
- **THEN** the panel re-renders with that proposal's new state label and full bar

#### Scenario: Update arrives during initial load
- **WHEN** an `updated` event from the panel's own project directory arrives while the initial `get()` call is pending
- **THEN** the panel renders the event snapshot and the pending call's older result does not replace it

#### Scenario: First get races the host's lazy plugin load
- **WHEN** the initial `get()` is rejected because the plugin's server part is still registering
- **THEN** the store retries the call and the panel populates once it resolves, without a TUI restart

#### Scenario: Update from another project directory
- **WHEN** an `updated` event arrives carrying a project directory other than the panel's own, before or during the panel's initial load
- **THEN** the panel ignores the event, keeps showing its own project's proposals, and an initial `get()` still in flight completes and populates the panel

#### Scenario: Update without a known project directory
- **WHEN** an `updated` event arrives carrying no project directory, or the panel's own project directory is unknown
- **THEN** the panel ignores the event and keeps its current snapshot

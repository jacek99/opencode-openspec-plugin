# Spec Delta

## ADDED Requirements

### Requirement: Rejected queued launches are retryable
When a queue request is rejected, the system SHALL stop treating that launch as queued. The next eligible click SHALL retry it immediately, and a late rejection SHALL NOT remove a newer queued launch for the same action and change.

#### Scenario: A rejected queued launch retries on the next click
- **WHEN** the queue request for (apply, `add-ci`) is rejected and the session is idle
- **AND** the user clicks the `Ready to apply` label of `add-ci`
- **THEN** that click starts the turn immediately without requiring a second retry click

#### Scenario: A stale rejection preserves a newer queued launch
- **WHEN** an older queue request for (apply, `add-ci`) rejects after a newer request for that pair has been queued
- **THEN** the newer launch remains deduplicated and further clicks add nothing while it is still queued

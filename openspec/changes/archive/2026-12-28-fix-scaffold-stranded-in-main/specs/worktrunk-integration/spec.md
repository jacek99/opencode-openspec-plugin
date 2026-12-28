# Spec Delta

## ADDED Requirements

### Requirement: Creation carries the change scaffold into the worktree
After the verified-additive guard and before the record write, toast, or session
move, the system SHALL move the change's scaffold directory
(`openspec/changes/<changeName>/`) from the nearest `openspec/` root at or above
the session's home directory into the worktree: copy it in, then remove the home
copy. A home scaffold that never appears SHALL proceed silently. A filesystem error
SHALL follow the existing creation-failure degrade path.

#### Scenario: Scaffold moves with the session
- **WHEN** `openspec new change sidebar-tweak` runs in the home checkout `/repo`,
  creating worktree `/repo.sidebar-tweak`, and `/repo/openspec/changes/sidebar-tweak/`
  exists
- **THEN** the scaffold directory is copied to
  `/repo.sidebar-tweak/openspec/changes/sidebar-tweak/`, the home copy is removed, and
  the change is visible from the worktree's directory

#### Scenario: Missing scaffold proceeds silently
- **WHEN** the CLI wrote the change into a registered store instead of the home
  checkout, so no `openspec/changes/<changeName>/` exists in the home directory
- **THEN** creation proceeds unchanged — record written, toast shown, session moved —
  with nothing carried

#### Scenario: Carry failure degrades creation
- **WHEN** copying or removing the scaffold directory fails with a filesystem error
- **THEN** no record is written, no toast is shown, the session stays in the home
  checkout, the failure is logged, and the integration degrades for the project

#### Scenario: Orphaned worktree is left in place
- **WHEN** the carry fails after the worktree was created
- **THEN** the worktree is left for manual management via `wt` — it may hold an
  untracked scaffold copy — and no best-effort removal runs

#### Scenario: Tier 3 carries nothing
- **WHEN** `openspec new change sidebar-tweak` runs in a tier 3 session
- **THEN** no worktree is created and no scaffold is carried

#### Scenario: A second trigger for the same creation carries nothing
- **WHEN** the same `openspec new change` command fires its end-phase trigger while
  the creation it started is still in flight
- **THEN** no second worktree is created and no second carry, record, toast, or
  session move runs

#### Scenario: Scaffold above the session directory is carried
- **WHEN** a session in a subdirectory of the home checkout runs
  `openspec new change sidebar-tweak` and the CLI writes the scaffold to the
  `openspec/` root above the session directory
- **THEN** the scaffold is carried from that root into the worktree's
  `openspec/changes/sidebar-tweak/` and the home copy is removed

### Requirement: Creation waits for the scaffold and guards the change name and source
Because creation starts before the CLI has written the change, the system SHALL wait
a bounded time for the scaffold's `.openspec.yaml` marker to appear before treating
the source as missing. A change name containing `/`, `\`, or `..` SHALL skip the
carry entirely, without reading, copying, or removing any path. A source that holds
entries beyond `.openspec.yaml` SHALL be left in place.

#### Scenario: Scaffold appears after creation starts
- **WHEN** the scaffold's `.openspec.yaml` marker is absent when the worktree is
  created and appears within the bounded wait
- **THEN** it is carried into the worktree and the home copy is removed

#### Scenario: Existing change is left in place
- **WHEN** the source already holds entries beyond `.openspec.yaml`, as when a
  `new change` command is re-run for a name that exists in the home checkout
- **THEN** nothing is copied or removed, the skip is logged, and creation continues
  unchanged

#### Scenario: Unsafe change name skips the carry
- **WHEN** the change name contains `/`, `\`, or `..`
- **THEN** no path is read, copied, or removed, the skip is logged, and creation
  proceeds unchanged

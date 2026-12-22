# Spec Delta

## ADDED Requirements

### Requirement: Removal resets the TUI to the home screen
When a worktree removal succeeds, the TUI SHALL close the removed session's tab when
session tabs are enabled, then show the home screen — the session-less view a user
first sees when opening the host. The moved-home session SHALL NOT be deleted: it
SHALL remain retrievable from the session list with its history. On a failed or
refused removal, the TUI view SHALL stay unchanged.

#### Scenario: Successful removal lands on home
- **WHEN** the user invokes removal and it succeeds with tabs enabled
- **THEN** the removed session's tab closes and the home screen is shown with no
  session in view (other tabs, if any, stay open)

#### Scenario: Tabs disabled still lands on home
- **WHEN** removal succeeds on a host with session tabs disabled
- **THEN** the home screen is shown; there is no tab to close

#### Scenario: Failed removal keeps the view
- **WHEN** removal fails or is refused (dirty worktree, missing CLI, failed session
  move)
- **THEN** the session view, its tab, and the removal label stay as they were, and the
  existing failure toast reports why

#### Scenario: Removed session keeps its history
- **WHEN** removal succeeds and the session has been moved home
- **THEN** the session is not deleted and remains listed with its history for later
  retrieval

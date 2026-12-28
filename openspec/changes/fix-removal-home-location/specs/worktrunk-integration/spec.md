# Spec Delta
## MODIFIED Requirements
### Requirement: Removal resets the TUI to the home screen
When a worktree removal succeeds and its pull outcome is pulled or skipped, the TUI
SHALL run the closing sequence — the animated closing message with its 1-second read
window — then close the removed session's tab when session tabs are enabled and show
the home screen, opened at the directory the session was moved to. The moved-home
session SHALL NOT be deleted: it SHALL remain retrievable from the session list with
its history. On a failed or refused removal, or a failed or timed-out pull, the TUI
view SHALL stay unchanged and the tab SHALL NOT close on its own.

#### Scenario: Successful removal lands on home
- **WHEN** the user invokes removal and it succeeds with a pulled or skipped outcome
- **THEN** the closing sequence runs, after its read window the removed session's tab
closes, and the home screen is shown with no session in view (other tabs, if any,
stay open)

#### Scenario: Tabs disabled still lands on home
- **WHEN** removal succeeds on a host with session tabs disabled
- **THEN** the home screen is shown after the closing sequence; there is no tab to
close

#### Scenario: Failed removal keeps the view
- **WHEN** removal fails or is refused (dirty worktree, missing CLI, failed session
move)
- **THEN** the session view, its tab, and the removal label stay as they were, and the
existing failure toast reports why

#### Scenario: Failed pull keeps the view
- **WHEN** removal succeeds but the pull fails or times out
- **THEN** the session view and its tab stay open, the error shows in the panel, and
closing the tab is a manual act

#### Scenario: Removed session keeps its history
- **WHEN** removal succeeds and the session has been moved home
- **THEN** the session is not deleted and remains listed with its history for later
retrieval

#### Scenario: Home prompt lands in the home directory
- **WHEN** removal succeeds in a session whose host was started inside the removed
worktree
- **THEN** the home screen's prompt is located in the directory the session was moved
to, not in the removed worktree's directory

#### Scenario: Home prompt follows the default checkout
- **WHEN** removal succeeds and the record's home directory was missing, so the session
moved to the project's default checkout
- **THEN** the home screen is opened at the project's default checkout

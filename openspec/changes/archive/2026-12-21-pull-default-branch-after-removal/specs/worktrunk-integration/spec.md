# worktrunk-integration delta

## ADDED Requirements

### Requirement: Removal pulls the default branch checkout
When a worktree removal succeeds, the system SHALL, in a detached job that does not
delay the removal result, check whether the session's home checkout is on the
origin's default branch by comparing its current branch with
`git symbolic-ref --short refs/remotes/origin/HEAD`. On a match the system SHALL run
`git pull --ff-only` in the project's canonical checkout; otherwise it SHALL skip the
pull silently, logging through the existing warning path.

#### Scenario: Home on the default branch pulls
- **WHEN** removal succeeds and the session's home checkout is on
  `refs/remotes/origin/HEAD`'s target
- **THEN** `git pull --ff-only` runs in the project's canonical checkout

#### Scenario: Home on a feature branch skips
- **WHEN** removal succeeds and the home checkout's current branch differs from the
  origin's default branch
- **THEN** no pull runs

#### Scenario: Undetectable default branch skips silently
- **WHEN** `git symbolic-ref --short refs/remotes/origin/HEAD` fails or names no
  branch (e.g. no origin configured)
- **THEN** no pull runs and the skip is logged through the warning path

#### Scenario: Any tier triggers the gate
- **WHEN** a tier 1 or tier 2 removal succeeds
- **THEN** the detached default-branch gate check runs, as for any removal

#### Scenario: Removal latency unchanged
- **WHEN** the pull job runs
- **THEN** the removal result and its toast are already delivered, the job never
  rejects, and failures are logged

### Requirement: The refresh is announced in session history
When the post-removal pull runs, the system SHALL post "Executing git pull to refresh
upstream changes..." to the session history before the pull. When the pull fails, the
system SHALL post a follow-up session-history message carrying the first line of the
pull's stderr. When the pull succeeds or the pull is skipped, no further message
SHALL be posted.

#### Scenario: Pull is announced
- **WHEN** the gate passes and the pull starts
- **THEN** the session history receives "Executing git pull to refresh upstream
  changes..."

#### Scenario: Failed pull is reported
- **WHEN** the `--ff-only` pull exits non-zero (e.g. the default branch has diverged)
- **THEN** the session history receives a follow-up message with the first stderr
  line and no merge state is created

#### Scenario: Success and skips stay silent
- **WHEN** the pull succeeds, or the gate skips the pull entirely
- **THEN** no session-history message beyond the announcement (if any) is posted

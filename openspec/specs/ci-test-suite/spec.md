# ci-test-suite Specification

## Purpose
Continuous integration for the plugin's test suite: every pull request
against develop and every push to develop runs the suite and typecheck
under the repo-pinned bun and shows a readable report, with per-test
details when anything fails.

## Requirements

### Requirement: CI runs on PRs and develop pushes
The repository's CI SHALL run on every pull request targeting `develop` —
including new commits pushed to an already-open pull request — and on
every push to `develop`.

#### Scenario: Pull request activity
- **WHEN** a pull request targeting `develop` is opened or receives new commits
- **THEN** CI runs

#### Scenario: Commits land on develop
- **WHEN** commits are merged or pushed to `develop`
- **THEN** CI runs

### Requirement: CI runs the test suite and typecheck
CI SHALL execute the plugin's full test suite and a TypeScript typecheck
of the plugin, under the bun version pinned in the repository. The run
SHALL fail when any test fails or the typecheck reports errors.

#### Scenario: All green
- **WHEN** every test passes and the typecheck is clean
- **THEN** the CI run succeeds

#### Scenario: Any failure fails the run
- **WHEN** a test fails or the typecheck reports an error
- **THEN** the CI run fails

### Requirement: CI displays a test report
The CI run SHALL display a report of the test execution in the GitHub
Actions interface: a summary covering all executed tests, and per-test
details for every failure.

#### Scenario: Summary of the suite
- **WHEN** CI finishes
- **THEN** the run shows how many tests ran and how many passed

#### Scenario: Failure details
- **WHEN** one or more tests fail
- **THEN** the failing tests' names and their failure output are visible in the run's report

# nightly-upstream-compat Specification

## Purpose

Provide a scheduled guard that runs the plugin's full test suite against the latest published versions of the OpenCode SDK packages and the OpenSpec CLI, so upstream releases that break plugin compatibility fail a visible build and alert maintainers immediately. This capability complements `ci-test-suite` (pinned-version, PR/push-gated) and never modifies the plugin's committed dependency pins.

## ADDED Requirements

### Requirement: Nightly schedule and manual dispatch

The system SHALL provide a GitHub Actions workflow that runs the compatibility suite on a nightly cron schedule and on manual `workflow_dispatch`, always against the `develop` branch. The job SHALL carry an explicit timeout so a hung step stops within minutes instead of waiting for GitHub's default limit.

#### Scenario: Scheduled nightly run
- **WHEN** the nightly cron time is reached
- **THEN** the workflow runs the compatibility suite against `develop`

#### Scenario: Manual run
- **WHEN** a maintainer triggers `workflow_dispatch`
- **THEN** the workflow runs the same compatibility suite against `develop`

#### Scenario: Hung step stops fast
- **WHEN** a step hangs (for example an upstream CLI prompt that never returns)
- **THEN** the job is stopped by its explicit timeout and the run does not pass

### Requirement: OpenCode SDK latest-version validation

The workflow SHALL install the latest published versions of `@opencode/plugin`, `@opentui/core`, and `@opentui/solid` as ephemeral dev dependencies in the plugin workspace, with `solid-js` at the version range the latest `@opentui/solid` declares as its peer dependency, then run the same gates as the pinned CI: `tsc --noEmit` and `bun test`.

#### Scenario: Latest SDK packages pass
- **WHEN** the latest OpenCode SDK packages are compatible with the plugin
- **THEN** `tsc --noEmit` and `bun test` both pass in the ephemeral install

#### Scenario: Latest SDK packages break the plugin
- **WHEN** an upstream SDK release breaks compilation or tests
- **THEN** the workflow fails and the failure is visible on the workflow run

#### Scenario: Committed pins stay untouched
- **WHEN** the ephemeral latest-version install completes
- **THEN** the repo's committed `package.json` remains on its pinned versions (install is never committed or pushed)

### Requirement: OpenSpec CLI live contract smoke

The workflow SHALL install `@fission-ai/openspec@latest`, scaffold a scratch openspec project containing one change, and exercise the plugin's own `initCli` and `openspecRunner` against it, asserting the CLI reports a supported version and the runner returns `ok` with that change parsed.

#### Scenario: Latest CLI within supported range
- **WHEN** `@fission-ai/openspec@latest` reports a version within the plugin's supported range (>= 1.11.0 < 3)
- **THEN** `initCli` returns `ok` with that version and `openspecRunner` returns `ok` with exactly the scratch project's one change

#### Scenario: Latest CLI breaks contract
- **WHEN** the latest CLI reports an unsupported version, or changes its output contract (for example a renamed proposal field or an unknown task or artifact status) so the plugin's parsing fails
- **THEN** the smoke test fails the workflow

### Requirement: Headless workflow validation and CI isolation

The nightly workflow YAML SHALL be validated by a headless test, and the live smoke test SHALL be skipped unless explicitly enabled, so the pinned regular CI stays green without the OpenSpec CLI installed. The enabling environment variable name SHALL be defined once and shared by the smoke test and the workflow-validation test.

#### Scenario: Workflow YAML covered by headless test
- **WHEN** the nightly workflow file is modified
- **THEN** a headless test asserting its triggers and step structure runs with `bun test`

#### Scenario: Smoke skipped in regular CI
- **WHEN** the smoke test runs without its enabling environment variable (regular CI has no OpenSpec CLI)
- **THEN** the smoke test is skipped without failing the suite

#### Scenario: Smoke enabled in nightly workflow
- **WHEN** the nightly workflow sets the enabling environment variable
- **THEN** the live smoke test runs and its failure fails the workflow

#### Scenario: Env var rename cannot drift silently
- **WHEN** the enabling environment variable is renamed in its shared definition
- **THEN** the workflow-validation test fails until the workflow file uses the new name

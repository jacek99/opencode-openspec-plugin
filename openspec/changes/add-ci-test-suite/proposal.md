# Proposal

## Why

Slice 1 shipped as PR #21 with zero automated checks — the repo's only
verification is a local `mise exec -- bun test` + `bunx tsc --noEmit`.
Slices 2–6 will each land as PRs against `develop`; every one of them (and
every push to `develop`) needs a CI gate that runs the suite and shows a
readable report, so breakage is caught before merge instead of inside a
coding session.

## What Changes

- New GitHub Actions workflow (`.github/workflows/ci.yml`):
  - Triggers: `pull_request` targeting `develop` (opened / reopened / new
    commits pushed to an existing PR / draft marked ready for review) and
    `push` to `develop` (covers merged PRs).
  - One job: check out → provision bun from the repo's `mise.toml` pin
    (settled: via mise, single source of truth for the bun version) →
    `bun install`, `bunx tsc --noEmit`, and `bun test` in
    `.opencode/plugins/openspec` → publish a machine-readable test report
    to the GitHub Actions run. Report format is settled in design; JUnit
    from bun's built-in reporter is the leading candidate.
  - Typecheck is part of the same job (settled: `src/index.ts` is imported
    by no test, so `tsc --noEmit` is the only guard on it).
- No plugin code changes; no new package.json scripts.

## Capabilities

### New Capabilities
- `ci-test-suite`: CI runs the plugin's test suite and typecheck on every
  pull request against `develop` and every push to `develop`, and displays
  a summary of all executed tests with per-test failure details in the
  GitHub Actions interface.

### Modified Capabilities
- None. `proposal-data` (the only existing spec) is untouched: the test
  suite and its injected-exec seam stay exactly as shipped.

## Impact

- New files only: the workflow YAML plus whatever report-publishing step
  the design settles on. No existing file changes.
- CI needs only bun + the plugin's devDependencies: every test injects its
  CLI execs, so the openspec CLI is never installed on the runner.
- Runtime cost: one GitHub-hosted runner for ~1 minute per run. No
  secrets, no deployments, nothing to roll back — deleting the workflow
  restores the status quo.

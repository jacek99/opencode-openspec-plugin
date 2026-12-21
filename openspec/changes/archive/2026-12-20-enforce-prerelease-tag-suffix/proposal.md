# Proposal

## Why

A GitHub Release marked pre-release publishes to npm under the `prerelease` dist-tag
only when its version tag carries a prerelease suffix — and the other mismatch is
worse: a tag like `v0.3.0-rc.1` on a release *not* marked pre-release stamps npm
version `0.3.0-rc.1` and publishes to `latest`, so every bare-name install gets a
prerelease and `latest` cannot be cleanly repaired afterward (npm versions are
immutable). Nothing today checks the agreement between the release's prerelease flag
and its tag before anything reaches npm.

## What Changes

- Add a guard step to `.github/workflows/publish.yml`, running before
  "Stamp the release version", that fails the publish when `release.prerelease`
  and the prerelease-suffix presence of the release tag (with `v` stripped)
  disagree. In both directions the tag is wrong: a suffixless tag on a pre-release
  would immutably burn a stable-looking version under the `prerelease` tag, and a
  suffixed tag on a normal release would publish that prerelease version to
  `latest`.
- The guard's decision logic is a small pure function in
  `.opencode/plugins/openspec/src/` (tag + prerelease flag → ok/violation) with a
  bun test; the workflow step calls it (grilling Q2). No plugin runtime behavior
  changes — the function is release tooling, not part of any user-facing
  capability.
- `publish.yml` only. The `latest`/`prerelease` dist-tag choice in the publish
  step stays as is.

Grilling decisions recorded:
- Q1 (guard direction): cover both directions with one step — fail whenever
  `release.prerelease` and the tag's prerelease suffix disagree (⇔). Rejected:
  guarding only the pre-release-marked case (leaves the worse reverse mismatch
  open).
- Q2 (guard shape): a pure function plus bun test, called by the workflow step —
  satisfies the project testing rule; rejected: inline shell logic in the
  workflow, which `bun test` cannot exercise.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

(none — release-infrastructure guard; no spec-level behavior changes. `.openspec.yaml`
sets `skip_specs: true`.)

## Impact

- Code: `.github/workflows/publish.yml` (one guard step) and a new pure function +
  test in `.opencode/plugins/openspec/src/`. The plugin's runtime
  (`index.ts`, `tui.tsx`, `rpc.ts`, `state.ts`, `worktrunk.ts`) is untouched.
- CI: `bun test` and `tsc --noEmit` gains cover the new function automatically; the
  guard runs only in the Publish workflow on release.
- Risk: minimal — the guard can only fail an inconsistent release earlier than the
  old behavior; a consistent release publishes unchanged.

# Proposal

## Why

The plugin's compatibility surface lives entirely upstream: it compiles against
`@opencode/plugin` (repo pins 2.6.3; npm latest is already 2.6.4) and
`@opentui/solid` (repo pins `^0.8.0`; npm latest is 0.9.19), and at runtime it
shells out to the openspec CLI (supported `>= 1.11.0 < 3`; npm
`@fission-ai/openspec` latest is 2.4.1). Nothing today notices when an upstream
release breaks the plugin — pinned CI stays green while the world moves on.
Tracking issue: [#48](https://github.com/jacek99/opencode-openspec-plugin/issues/48).

## What Changes

- A nightly GitHub Actions workflow with an explicit job timeout runs the
  plugin's entire test suite against the **latest** upstream versions of both
  dependencies, failing (and alerting via GitHub's standard workflow-failure
  email) the moment an upstream change breaks the plugin.
- OpenCode surface: ephemeral `bun add -d @opencode/plugin@latest
  @opentui/core@latest @opentui/solid@latest` in the runner (never
  committed), with `solid-js` at the range that `@opentui/solid` declares as
  its peer dependency, then `tsc --noEmit` + `bun test` — the plugin's full
  OpenCode-facing surface including the `testRender` suite.
- OpenSpec surface: a live contract smoke — install `@fission-ai/openspec@latest`,
  scaffold a scratch openspec project holding one change, and drive the plugin's
  own `initCli` + `openspecRunner` against it, asserting a supported version and
  an `ok` fetch that parses that change. The unit suite is fixture-based and
  never spawns the real CLI, so this smoke is the only real coverage of upstream
  CLI contract drift.
- The workflow YAML is validated by a headless YAML-parsing test, following the
  existing `publish-workflow.test.ts` pattern.

Settled through grilling (recorded per project rules):

- **Q1 — OpenSpec test surface:** live contract smoke (chosen over version-gate
  only or fixture-suite-only; fixtures stub the CLI, so only a live smoke
  detects contract drift).
- **Q2 — OpenCode test surface:** SDK packages only, ephemeral bump. No host
  binary smoke: the plugin never imports the host app, and the SDK typecheck +
  render suite already cover its OpenCode surface.
- **Q5 — solid-js version in the nightly** (raised during apply): follow
  `@opentui/solid`. npm's `latest` solid-js is Solid 2, which the newest
  `@opentui/solid` does not support yet, so `solid-js@latest` would keep the
  nightly red on a break that is not the plugin's. The workflow installs the
  SDK packages at `@latest` and solid-js at the range the newest
  `@opentui/solid` declares as its peer, so the run follows the SDK into
  Solid 2 by itself. Rejected: hard-coding `solid-js@^1.9.12` (a manual
  workflow edit at every Solid major) and keeping `solid-js@latest`
  (failures are not a plugin signal).
- **Q3 — Alerting:** GitHub's automatic workflow-failure email. The workflow does
  NOT auto-create issues; a one-time tracking issue (#48) was filed manually.
- **Q4 — Smoke gating in regular CI:** keep the live smoke env-gated and
  nightly-only; regular CI does not install the CLI. The smoke shows as skipped
  in regular CI but runs automatically every night, and the env var name is one
  shared constant so the gate cannot drift silently. Rejected: installing a
  pinned CLI in regular CI so the smoke always runs (adds a `ci.yml` step and a
  `ci-test-suite` delta for no new nightly signal).

Minor assumptions, accepted as-is alongside Q4 (inferred from the request and
the repo rather than grilled): nightly cron plus manual `workflow_dispatch`
(the request asks for nightly); runs against `develop` (the repo's default
branch, which regular CI also gates).

## Capabilities

### New Capabilities
- `nightly-upstream-compat`: nightly surveillance that the plugin still builds,
  passes its suite, and can read the openspec CLI's JSON contracts when every
  upstream dependency is at its latest published version; failure alerts the
  maintainer to address the upstream change.

### Modified Capabilities
<!-- None: ci-test-suite's purpose is pinned-version PR/push CI; the nightly is
a distinct trigger and a distinct (latest, ephemeral) surface. -->

## Impact

- New `.github/workflows/nightly-upstream.yml` (schedule + dispatch, one job,
  explicit `timeout-minutes`).
- New env-gated live-smoke test in `.opencode/plugins/openspec/src/` reusing
  `initCli`/`openspecRunner`/`spawnCli` unchanged, plus a one-line module
  exporting the smoke env var name that the smoke test and the YAML test share;
  no runtime plugin code edits, no `package.json` changes.
- New YAML-validation test for the workflow file.
- No user-facing plugin behavior changes; CI-time only.

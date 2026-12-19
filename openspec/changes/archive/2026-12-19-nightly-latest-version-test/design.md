# Design: nightly-latest-version-test

## Context

The plugin's regular CI (`ci-test-suite` capability) gates every PR and push to `develop` against **pinned** upstream versions (`@opencode/plugin` 2.6.3, `@opentui/solid` ^0.8.0, TypeScript 7.0.2 via the lockfile). Meanwhile upstream keeps moving: npm latest is `@opencode/plugin` 2.6.4 and `@opentui/solid` 0.9.19, and the OpenSpec CLI (`@fission-ai/openspec`) is at 2.4.1. Nothing in the repo ever exercises the plugin against those latest versions, so an upstream release that breaks the plugin goes unnoticed until a manual pin bump. Tracking issue: #48.

Existing building blocks this change reuses unchanged:

- `src/cli.ts` — `initCli({exec})` probes `openspec --version` and enforces the supported range (>= 1.11.0 < 3); `spawnCli` spawns the CLI pinned to a project cwd.
- `src/runner.ts` — `openspecRunner({exec, cwd})` is the plugin's real contract with the CLI (`list --json` + `status --all --json`).
- `src/publish-workflow.test.ts` — the headless workflow-YAML validation pattern (Bun.YAML.parse + trigger/step-order asserts).
- `.github/workflows/ci.yml` — mise-action + `mise exec -- bun install / bunx tsc --noEmit / bun test` gate sequence.
- `research/openspec-cli-1.17.0-contracts.md` — scratch projects proven via `openspec init --tools none`. `openspec new change <name>` then adds one change that `openspec list --json` reports with task status `no-tasks` (verified against CLI 2.4.1).

## Goals / Non-Goals

**Goals:**

- Nightly scheduled + manually dispatchable workflow, bounded by an explicit job timeout, running the **full plugin test suite** against latest upstream.
- OpenCode surface: ephemeral latest-version install of the SDK packages, then the same `tsc --noEmit` + `bun test` gates as pinned CI.
- OpenSpec surface: live contract smoke driving the plugin's own `initCli` + `openspecRunner` against a scratch project holding one change, with `@fission-ai/openspec@latest`.
- Headless YAML-validation test for the new workflow; regular pinned CI stays green with no CLI installed.
- Failures alert maintainers via GitHub's automatic workflow-failure email; tracked in issue #48.

**Non-Goals:**

- Auto-creating issues on failure (GitHub's failure email + the tracking issue cover alerting).
- Smoke-testing the `opencode-ai` host binary (the plugin only consumes SDK packages; the host adds weight without new signal).
- Changing committed pins, `package.json`, or `ci.yml` — `ci-test-suite` keeps its pinned PR/push purpose.

## Decisions

- **New capability `nightly-upstream-compat`, new workflow `.github/workflows/nightly-upstream.yml`.** Modifying `ci.yml` would blur its pinned-purpose contract; a separate workflow is the smallest change that keeps both concerns clean.
- **OpenCode validation = ephemeral `bun add -d` of latest SDK packages, then the existing gates.** One install step, then reuse the exact `mise exec -- bunx tsc --noEmit` / `bun test` sequence from pinned CI. The workspace mutation is throwaway — never committed. `solid-js` is the one exception to `@latest`: it is installed at the range the newest `@opentui/solid` declares as its peer (`npm view @opentui/solid peerDependencies.solid-js`), because npm's `latest` tag is Solid 2, which the SDK does not support yet (grilled Q5).
- **Explicit job timeout (`timeout-minutes: 15`).** The job executes unvetted latest upstream code; without a bound, a hung step would hold the run for GitHub's 6-hour default and delay the signal. The YAML test asserts the setting.
- **OpenSpec validation = live contract smoke, not fixture replay.** The unit suite is fixture-based and never spawns a real CLI; only a live run detects output-contract drift. The smoke test calls `initCli` + `openspecRunner` unchanged against a scratch project holding one change (created with `openspec new change`), asserting `ok`, a supported version, and exactly that one change. The change matters: an empty project parses zero proposals, so a renamed field or an unknown status would pass the smoke and still break the plugin. Gated by an env var set only in the nightly workflow, via `test.skipIf` — regular CI (no CLI installed) skips it and stays green (grilled Q4). The env var name is one exported constant (`SMOKE_ENV` in a one-line module) read by both the smoke test and the YAML test, so the two cannot drift apart silently.
- **Alerting = GitHub's automatic workflow-failure notification.** Any maintainer watching the repo gets the failure email; issue #48 tracks the capability. No `if: failure()` issue-creation step — one more thing to break, duplicate signal.

## Risks / Trade-offs

- **Nightly red on genuinely broken upstream releases.** That is the intended signal, not noise. Mitigation: `workflow_dispatch` for on-demand re-runs; the tracking issue is the place to triage.
- **Scratch-project scaffold drift** (upstream changes `openspec init --tools none`) fails the smoke — also desired, since the plugin's runner contract depends on that layout. Research doc proves the current shape across CLI 1.17 and 2.x.
- **Silent skip if env gating breaks** — the env var name is a single shared constant and the YAML test asserts the workflow sets it, so a rename on either side fails a test.
- **Ephemeral resolution differences** (lockfile not used for latest versions) — accepted; same bun 1.4.5 via mise as regular CI, and "does it work with latest" is the question being asked.
- **Smoke is skipped in regular CI** (grilled Q4 trade-off) — it runs automatically every night instead, and `workflow_dispatch` gives an on-demand run.

# Tasks

## 1. Nightly workflow

- [x] 1.1 Create `.github/workflows/nightly-upstream.yml`: triggers `schedule` (nightly cron) + `workflow_dispatch`, pinned to the `develop` ref, `permissions: contents: read`, one job with `timeout-minutes: 15` and `working-directory: .opencode/plugins/openspec`, and steps in order — `checkout@v6`, `jdx/mise-action@v5`, `mise exec -- bun install`, global install of `@fission-ai/openspec@latest` (puts `openspec` on PATH), `mise exec -- bun add -d @opencode/plugin@latest @opentui/core@latest @opentui/solid@latest "solid-js@$(npm view @opentui/solid peerDependencies.solid-js)"` (solid-js follows the range `@opentui/solid` declares as its peer), `mise exec -- bunx tsc --noEmit`, `mise exec -- bun test` with env `NIGHTLY_UPSTREAM_SMOKE: "1"`. Verify: the YAML-validation test from task 2.1 parses the file and passes against it.

## 2. Headless workflow validation

- [x] 2.1 Add `src/smoke-env.ts` exporting `SMOKE_ENV = "NIGHTLY_UPSTREAM_SMOKE"` (the single definition of the smoke gate's env var name) and `src/nightly-upstream-workflow.test.ts` mirroring `src/publish-workflow.test.ts` (Bun.YAML.parse the workflow file, no repo state needed): assert nightly `schedule` + `workflow_dispatch` triggers, the `develop` ref, a job `timeout-minutes` of 30 or less, plugin `working-directory`, step order via findIndex on `run:` strings (mise install → ephemeral latest `bun add` → `tsc --noEmit` → `bun test`), that the `bun add` step takes `solid-js` from the peer range `@opentui/solid` declares, and that the test step sets the env var named by `SMOKE_ENV` to `"1"`. Verify: `mise exec -- bun test src/nightly-upstream-workflow.test.ts` passes and fails if the workflow file's triggers, timeout, step order, or smoke env var are removed or renamed.

## 3. OpenSpec live contract smoke

- [x] 3.1 Add `src/openspec-live-smoke.test.ts` gated by `describe.skipIf(!process.env[SMOKE_ENV])` (importing `SMOKE_ENV` from task 2.1; the describe-level gate means a skipped run spawns nothing): in a temp dir, scaffold a scratch openspec project via `openspec init --tools none` and create one change with `openspec new change smoke`; then call the plugin's own `initCli` (assert `{kind:'ok'}` with a version in the supported range >= 1.11.0 < 3) and `openspecRunner` with the scratch project as `cwd` (assert `{kind:'ok'}` with exactly one proposal named `smoke` — the runner only returns `ok` when it recognizes the task and artifact statuses). Verify: with the openspec CLI installed, `NIGHTLY_UPSTREAM_SMOKE=1 mise exec -- bun test src/openspec-live-smoke.test.ts` passes; without the env var the full suite stays green with the smoke skipped.

## 4. Gate verification

- [x] 4.1 Run the full local gates exactly as regular CI does: `mise exec -- bunx tsc --noEmit` and `mise exec -- bun test` in `.opencode/plugins/openspec` (no smoke env var). Verify: both pass with the two new test files included and the live smoke skipped.

## 5. Code review

- [x] 5.1 Review the finished code via the ponytail-review skill (.agents/skills/ponytail-review) and fix every issue found. Verify: the review covers the change's diff and each finding is fixed or explicitly accepted.
- [x] 5.2 Review the finished code via the caveman-review skill (.agents/skills/caveman-review) and fix every issue found. Verify: the review covers the change's diff and each finding is fixed or explicitly accepted.

## Workflow follow-up

- After merge to `develop`, trigger the workflow once via `workflow_dispatch` and confirm the run is green — or file a real upstream break against tracking issue #48.
- Archive the change after the project's review requirements are satisfied.

# Design

## Context

PR #21 merged with zero checks: the repo has no CI at all. The plugin package at `.opencode/plugins/openspec/` already carries a bun test suite (15 tests) and a strict typecheck (`bunx tsc --noEmit`), both currently run by hand via mise-pinned bun (`mise.toml` pins bun 1.4.5). The user asked for CI on PRs against `develop`, on pushes to existing PRs, and on merges to `develop`, with a test report visible in the GitHub Actions interface.

Researched facts that constrain the design (see research answers recorded in this change's grilling):

- bun emits JUnit XML: `bun test --reporter=junit --reporter-outfile=./bun.xml`. Console output still prints, and bun auto-emits GitHub Actions annotations on failure with no configuration.
- GitHub Actions has **no native test-results/JUnit display** (checked Dec 2026); a report panel requires a third-party action.
- `dorny/test-reporter` (v3.3.1, actively maintained) consumes bun's XML via reporter `java-junit`, posts a report to the Actions run summary page, annotates failures, and needs `checks: write`. Its direct-file setup does not run on fork PRs (read-only token).
- `jdx/mise-action` (v5) reads `mise.toml`, runs `mise install`, and exports PATH so later steps can run `mise exec -- bun ...`.

## Goals / Non-Goals

**Goals:**

- One workflow file that runs typecheck + tests on every PR against `develop` (open, push, reopen) and every push to `develop`.
- A report in the Actions interface: summary of all executed tests plus per-test failure details.

**Non-Goals:**

- No matrix builds, no lint job, no coverage, no `node_modules` caching (the whole run is ~1 minute).
- No fork-PR report panel (see Decision 4).
- No changes to plugin code or its package.json — CI invokes the commands that already exist.

## Decisions

1. **One workflow, one job.** `.github/workflows/ci.yml`, job `ci` on `ubuntu-latest`. Triggers: `pull_request` filtered to `branches: [develop]` with `types: [opened, synchronize, reopened, ready_for_review]` (covers new PRs, pushes to existing PRs, and draft PRs marked ready), plus `push` filtered to `branches: [develop]` (covers merges).
   - *Alt:* a second `workflow_run` workflow — rejected; that exists only to report on fork PRs, which do not occur in this repo (PRs are same-repo branches, like PR #21).

2. **Bun comes from `mise.toml` via `jdx/mise-action@v5`** (grilling Q1). The action runs `mise install` and exports PATH; every later step runs `mise exec -- bun ...`, so CI uses exactly the bun the repo pins (1.4.5).
   - *Alt:* `oven-sh/setup-bun` with `bun-version: 1.4.5` — rejected; a second place to keep the bun version in sync with `mise.toml`.

3. **Steps, in order** (job `working-directory: .opencode/plugins/openspec` for the three repo steps; grilling Q2 settled the typecheck step):
   1. `actions/checkout@v6`
   2. `jdx/mise-action@v5`
   3. `mise exec -- bun install`
   4. `mise exec -- bunx tsc --noEmit` — runs first because no test imports `src/index.ts`; typecheck is its only guard.
   5. `mise exec -- bun test --reporter=junit --reporter-outfile=./bun.xml` with `id: tests`
   6. `dorny/test-reporter@v3` with `if: ${{ !cancelled() && steps.tests.outcome != 'skipped' }}`, `name: Bun Tests`, `path: .opencode/plugins/openspec/bun.xml` (repo-root relative: `working-directory` affects only `run` steps, not `uses:` steps), `reporter: java-junit`. The `outcome` guard keeps the reporter from erroring on a missing XML when typecheck failed before tests could run.
   - Top-level permissions: `contents: read`, `actions: read`, `checks: write` (dorny's documented minimum).

4. **Report mechanism: bun JUnit XML + dorny consuming it directly in the same job** (grilling Q4, answer "a"). Bun's console output still prints in the log, bun's automatic failure annotations still fire, and dorny adds a "Bun Tests" report with per-test failure details on the run's summary page — together they satisfy the "report with a summary and failure details" requirement. Verified live on the first run: dorny v3's default `use-actions-summary: true` posts to the Actions run summary page; no separate check run is created.
   - *Alt:* two-workflow fork-safe setup — rejected (Decision 1).
   - *Alt:* no third-party action, console only — rejected; no aggregated summary panel.

5. **No extra caching.** mise-action already caches the bun binary; `bun install` of ~220 packages is seconds. *Alt:* `actions/cache` for `node_modules` — rejected, saves nothing at this run length.

## Risks / Trade-offs

- [dorny's `java-junit` is labeled experimental] → tasks include one real green run and one forced red run to prove both the summary and the failure details render before relying on it.
- [Fork PRs get no report panel] → accepted (read-only token blocks Check Run creation); the log and bun's annotations still show everything. Revisit only if external fork PRs appear.
- [dorny summary is Markdown capped at 65535 bytes, 50 annotations per job] → far above this suite's size; ignore until it matters.
- [mise-action `@v5` tag and mise itself auto-update] → acceptable for a one-job CI; bun itself stays pinned by `mise.toml`.

## Migration Plan

Deploy: commit the workflow file — it is live on the next PR or push to `develop`. Rollback: delete the file. No data, no code coupling.

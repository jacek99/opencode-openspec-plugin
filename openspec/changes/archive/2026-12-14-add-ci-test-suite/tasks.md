# Tasks

## 1. Workflow

- [x] 1.1 Create `.github/workflows/ci.yml` per design Decisions 1-5 (triggers `pull_request` → develop `[opened, synchronize, reopened, ready_for_review]` + `push` → develop; permissions `contents: read`, `actions: read`, `checks: write`; steps checkout → mise-action → bun install → tsc → junit test → dorny) and verify every trigger, permission, and step from the design is present in the file
- [x] 1.2 Confirm the workflow YAML parses before pushing: run `actionlint .github/workflows/ci.yml` if installed on PATH, else `python3 -c 'import yaml; yaml.safe_load(open(".github/workflows/ci.yml"))'`; if neither tool is available, rely on the first live run (2.1), which fails loudly on invalid YAML

## 2. Live verification on GitHub

- [x] 2.1 Green run: get the workflow onto a pushed branch and open a PR against `develop` (git push follows the user's commit flow); verify the run triggers on the `pull_request` event, passes, and the "Bun Tests" report on the run summary page lists all executed tests
- [x] 2.2 Red run: push a scratch commit to that PR that makes one test fail; verify the run fails and the report shows the failing test's name and details (validates dorny's experimental `java-junit` against bun's XML); then revert the scratch commit and verify the run is green again; repeat once with a scratch commit that breaks a type instead (typecheck fails, test step skipped, dorny guard skips with no reporter error, run still fails), then revert
- [x] 2.3 Push trigger: after the PR merges (or via a direct push to `develop`), verify the `push` event also triggers a green run

## 3. Review

- [x] 3.1 Review the finished workflow with the ponytail-review skill and address every finding; verify the review reports no unresolved issues
- [x] 3.2 Review the finished workflow with the caveman-review skill and address every finding; verify the review reports no unresolved issues

## Workflow follow-up

- Verify the implementation matches the artifacts (`openspec verify`).
- Archive the change: `openspec archive --change "add-ci-test-suite"`.

# Tasks

## 1. Guard function

- [ ] 1.1 Create `.opencode/plugins/openspec/src/prerelease-tag.ts`: export `prereleaseTagViolation(tag, prerelease)` returning a violation message string or `null` for a matching pair (prerelease-marked release ⇔ tag carries a prerelease suffix after stripping one leading `v`); add an `import.meta.main` CLI block reading argv[2] = tag, argv[3] = the prerelease flag as GitHub renders it (`"true"`/`"false"`), exiting 1 with the violation message on mismatch and 0 otherwise. Verify: `mise exec -- bun tsc --noEmit` in `.opencode/plugins/openspec` passes.
- [ ] 1.2 Add `prerelease-tag.test.ts`: matching pairs pass (`v0.3.0-beta.1` + `true`; `v0.3.0` + `false`), violations fail in both directions (`v0.3.0` + `true`; `v0.3.0-beta.1` + `false`), the flag is accepted as the rendered strings `"true"`/`"false"`, and a missing or unrecognized flag fails closed. Verify: `mise exec -- bun test` passes.

## 2. Workflow guard step

- [ ] 2.1 Add the guard as the FIRST step of the `publish` job in `.github/workflows/publish.yml`, before "Stamp the release version": `run: mise exec -- bun run src/prerelease-tag.ts "${{ github.event.release.tag_name }}" "${{ github.event.release.prerelease }}"` (the job's working-directory is `.opencode/plugins/openspec`). Verify: running the same command locally exits 0 for a matching pair and 1 for a mismatched pair.

## 3. Full headless gate

- [ ] 3.1 Run the complete suite in `.opencode/plugins/openspec`: `mise exec -- bun install` (fresh worktree guard), `mise exec -- bun test`, `mise exec -- bun tsc --noEmit`. Verify: all green.

## 4. Reviews

- [ ] 4.1 Review the finished code via the ponytail-review skill (`.agents/skills/ponytail-review`); address every finding.
- [ ] 4.2 Review the finished code via the caveman-review skill (`.agents/skills/caveman-review`); address every finding.

## Workflow follow-up

- Apply this change from a normally-prefixed worktree (the branch-naming rule's `bug/` prefix applies to `fix`/`bug`/`hotfix` names; this name has none).
- Archive the change after the reviews pass; verify the archived result.

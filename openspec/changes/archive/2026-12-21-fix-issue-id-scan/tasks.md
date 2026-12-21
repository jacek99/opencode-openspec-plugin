# Tasks

## 1. Setup

- [x] 1.1 Fresh worktree: run `mise exec -- bun install` in `.opencode/plugins/openspec`; verify the baseline `bun test` and `tsc --noEmit` pass on the unmodified tree.
- [x] 1.2 Load the typescript skill (.agents/skills/typescript) and follow it for every line of TypeScript written in this change, implementation and tests alike.

## 2. Original-prompt JIRA scan

- [x] 2.1 In `worktrunk.ts`: narrow `ISSUE_ID` to `/\b[A-Z][A-Z0-9]+-\d+\b(?!\.\d)/g` (delete the `#` alternation, add the decimal-suffix lookahead), add the pure structural `originalPromptTexts(messages)` selector (first `type === "user"` message, its flat `text` string — the installed `SessionMessage.Info` has no parts array — `[]` when none), rename the `sessionMessages` dep to `sessionPromptTexts` in `CreateDeps`/`WorktrunkTriggerDeps`, and update the JSDoc (GLM-5.3 noise now rejected, GitHub-style dropped). In `index.ts`: wire `sessionPromptTexts` through `ctx.session.context` + `originalPromptTexts`. Verify `tsc --noEmit` passes — the selector's structural type must accept the schema's real messages.
- [x] 2.2 In `worktrunk.test.ts`: rename the dep fakes to `sessionPromptTexts`; cover `scanIssueId` with JIRA id in the prompt (used, first match wins), `#8080` (no id), `GLM-5.3` (no id), `A5-1`-style key (id), no id (segment omitted); cover `originalPromptTexts` with first-user-message extraction, assistant/later messages ignored, no user message → `[]`; keep the existing `branchFor` bug/feature typing cases. Verify `bun test` passes.

## 3. Verification and review

- [x] 3.1 Run the full gate (`bun test`, `tsc --noEmit`) in `.opencode/plugins/openspec` and map every delta-spec scenario in `specs/worktrunk-integration/spec.md` to a test that exercises it; add any missing case.
- [x] 3.2 Review the finished code via the ponytail-review skill (.agents/skills/ponytail-review) and address every finding.
- [x] 3.3 Review the finished code via the caveman-review skill (.agents/skills/caveman-review) and address every finding.

## Workflow follow-up

- Archive the change (`openspec archive`) after the review requirements are satisfied, and verify the archived result.
- Close GitHub issue #72 when the fix ships.

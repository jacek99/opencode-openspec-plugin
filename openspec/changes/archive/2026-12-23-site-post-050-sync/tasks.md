# Tasks

## 1. Front-page prose

- [x] 1.1 Rewrite the `Safe removal` card in `site/index.html` (worktrunk section) to describe the removal close flow — home-first session move, worktree removal, default-branch `git pull` refresh, the animated `Removing worktree & pulling upstream...` row, the `Closing session....` read window before the tab closes on the home screen, the kept moved-home session retrievable with its history, and the pull-failure hold with its error row — quoted labels as plain text, no new links; verify the card still renders in one `<p>` under its existing `<h3>` with no structural change
- [x] 1.2 Add the verified-additive clause to the `Never destructive` card in `site/index.html` — creation only moves the session into a directory proven to be a new worktree, never the main checkout or the session's own directory; verify the card keeps its current length (a few sentences)

## 2. Site tests

- [x] 2.1 Install plugin deps in this fresh worktree (`mise exec -- bun install` in `.opencode/plugins/openspec`) and verify the existing suite runs green with `bun test`
- [x] 2.2 Extend `.opencode/plugins/openspec/src/site.test.ts` (existing `site deploy output` / prose-assertion pattern) with `toContain` assertions on the assembled `index.html` for each delta scenario — the close-flow phrases (`Removing worktree & pulling upstream`, `Closing session`, `git pull`), the kept-session statement, the pull-failure hold, and the verified-additive clause — and verify `bun test .opencode/plugins/openspec/src/site.test.ts` passes with the new assertions failing against the pre-edit page (red first, then green)

## 3. Gate

- [x] 3.1 Run the full gate — `bun test` and `tsc --noEmit` in `.opencode/plugins/openspec`, plus `openspec validate 2026-12-23-site-post-050-sync` — and verify all three pass

## 4. Automatic code review

- [x] 4.1 Review the finished change via the ponytail-review skill and address every finding it reports
- [x] 4.2 Review the finished change via the caveman-review skill and address every finding it reports

## Workflow follow-up

- Archive the change after the review tasks pass and the change is verified.
- Pushing to `develop` touches `site/**`, so the Pages workflow republishes automatically — check the deployed page after merge.

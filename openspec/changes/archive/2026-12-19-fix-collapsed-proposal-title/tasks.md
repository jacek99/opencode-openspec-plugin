# Tasks

## 1. Collapsed detail line color

- [x] 1.1 In `.opencode/plugins/openspec/src/tui.tsx`, replace the collapsed branch's single muted text (template string `` `${stateLabel(newest.state)} ${newest.name}` ``) with one text element carrying two spans — the same idiom the expanded rows and footer already use: the state label (with its trailing space) in `theme.text.muted`, then the proposal name in `theme.text.base`. Verify: the collapsed frame still reads `Ready to apply add-ci` on one line.
- [x] 1.2 Update the collapsed assertions in `.opencode/plugins/openspec/src/tui.render.test.tsx` ("every visible text is pinned to a theme token"): the single-span muted check becomes `fg(collapsed, "Ready to apply")` = theme muted and `fg(collapsed, "add-ci")` = theme base. Verify: `bun test` in `.opencode/plugins/openspec` is green — the untouched frame assertions (`Archiving... add-ci`, `Applying... add-ci`, `Ready to apply add-ci`, footer) keep passing since the line's text is unchanged.
- [x] 1.3 Run `tsc --noEmit` in `.opencode/plugins/openspec` and verify it passes (AGENTS.md CI gate alongside `bun test`).

## 2. Final code review

- [x] 2.1 Review the finished code via the ponytail-review skill (.agents/skills/ponytail-review); address any issue found before the change is done.
- [x] 2.2 Review it via the caveman-review skill (.agents/skills/caveman-review); address any issue found before the change is done.

## Workflow follow-up

- Archive the change after the review tasks above are satisfied.

# Tasks

## 1. Skills — new-change promotion

- [x] 1.1 `matchChangeArg` returns `{ name, created }` — `new change <name>` positional sets `created: true`, `--change` stays `false`; update `skills.test.ts` matchChangeArg cases (positional, `--change`, `--change=`, value-taking flags, quoted lookalikes) and verify they pass
- [x] 1.2 `createSessionBinder({ bind, markSkill })` calls `markSkill(sessionID, "proposing")` before `bind` only when `created`; wire `markSkill: poller.markSkill` in `index.ts`; verify binder tests pass: exploring session promotes then binds, applying session promotes to proposing, `--change` binds without promoting, no markSkill call for nameless commands

## 2. State — planning yield

- [x] 2.1 `markedState` exploring/proposing arms yield to any non-`drafting` `durableState(proposal)` (compute once, share with the fall-through); verify `state.test.ts` passes: both planning phases hold a drafting row, both yield at `ready-to-apply` (in-progress tasks and all-artifacts-done), yield at `ready-to-archive`, applying/verifying/archiving rows unchanged

## 3. Poller integration

- [x] 3.1 Verify `poller.test.ts` covers the dogfood sequence end to end: exploring-marked session runs `openspec new change "x"` → mark becomes proposing bound to `x`; a fetch landing all four artifacts flips the row to `ready-to-apply` with the mark still live; `▸` still follows the mark

## 4. Gate

- [x] 4.1 `mise exec -- bun test` and `mise exec -- bun x tsc --noEmit` in `.opencode/plugins/openspec` — both green
- [x] 4.2 `openspec validate planning-marks-yield --strict` — passes

## 5. Reviews (config-mandated order)

- [x] 5.1 Review the finished code via the ponytail-review skill; address findings, gate green after
- [x] 5.2 Review the finished code via the caveman-review skill; address findings, gate green after

## Workflow follow-up

- Verify via the openspec-verify-change flow, then archive via openspec-archive-change.
- Comment the change path on issue #36.

# Tasks

## 1. Skill phase detection (skills.ts)

- [x] 1.1 Replace `.opencode/plugins/openspec/src/apply.ts` with `skills.ts`: `SKILL_PHASES` map (eight activation-driven skills: explore -> exploring, authoring family -> proposing, apply -> applying, verify -> verifying; archive/sync/onboard/router excluded per design D1) and a generalized skill-event handler that marks a session's phase on activation, keeping the existing directory check and error-swallowing; verify `skills.test.ts` covers one activation per phase plus ignored skills.
- [x] 1.2 Add the positional `openspec new change "<name>"` matcher next to `matchChangeArg` in the command walker and verify a unit test binds proposing marks from both `new change` and `--change` forms while rejecting empty/prefixed values.

## 2. Poller session marks

- [x] 2.1 Generalize `applySessions` in `poller.ts` to `sessionMarks` (phase + activatedAt + optional bound name, activation resets, first-bind-per-activation, 10-min activity grace, execution-open liveness, drop-on-vanish reconciliation); verify `poller.test.ts` covers reset-on-new-activation, bind, expiry, and reconciliation.
- [x] 2.2 Resolve same-proposal conflicts by newest activation (archive marks compete by touch time) and verify a unit test drives one proposal through two sessions' marks ending in the newest phase.
- [x] 2.3 Extend the snapshot with `activity` (newest live unbound exploring/proposing mark) and a most-current computed from the newest live bound mark with CLI-order fallback; verify snapshot-shape unit tests cover both fields and the no-root/cli-unavailable envelopes unchanged.

## 3. State ladder

- [x] 3.1 Rework `state.ts`: `CORE_ARTIFACTS` includes design; durable ladder complete -> ready-to-archive, in-progress or 4 docs -> ready-to-apply, else drafting; overlay precedence per design D3 with applying+complete -> ready-for-verification; verify `state.test.ts` covers every ladder rung, overlay upgrade, expiry-to-ladder, and `isSnapshot` accepting the new snapshot shape.

## 4. TUI rendering

- [x] 4.1 Update `tui.tsx`: 9-entry `stateLabel` map, detached activity row above the list, collapsed-header/footer swap only when the proposal list is empty, counter only in ready-to-apply/applying with tasks; verify `tui.render.test.tsx` frame-asserts labels per state, the detached row, empty-list swap, and footer counter rules.

## 5. Integration gate

- [x] 5.1 Wire any changed event subscriptions in `index.ts` (skill router now feeds the generalized mark function), then run `mise exec -- bun install` once in `.opencode/plugins/openspec` if `node_modules/` is missing and verify `bun test` plus `tsc --noEmit` pass clean in that directory.

## 6. Final reviews

- [x] 6.1 Review the finished code with the ponytail-review skill and fix every issue it raises before proceeding.
- [x] 6.2 Review the finished code with the caveman-review skill and fix every issue it raises before the change is considered done.

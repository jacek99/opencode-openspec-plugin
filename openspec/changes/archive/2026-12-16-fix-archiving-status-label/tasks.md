# Tasks

## 1. Compound command detection

- [x] 1.1 Extend quote-aware command segmentation and archive-start matching in `archive.ts`; add unit fixtures for targeted, legacy, ambiguous, piped, and `&&` archive starts plus quoted starts containing `&&` and `;`, and verify them with `bun test src/archive.test.ts`.
- [x] 1.2 Apply segmentation to archive-end matching, including the observed `test ... && mv ...` and `mkdir ... && if ...; else mv ...; fi ...` commands; add quoted-move cases containing `&&` and `;`, no-op, and handler cleanup/refresh assertions and verify them with `bun test src/archive.test.ts`.

## 2. Agent shell tool lifecycle

- [x] 2.1 Add the tool-event adapter and register `execute.before` / `execute.after` in `index.ts`, retaining host-event fallback and updating stale API comments; unit-test shell filtering, call-ID propagation, `workdir` and session-directory resolution, outside-project filtering, and non-blocking lookup failure, then run the targeted tests and `tsc --noEmit`.
- [x] 2.2 Drive the poller end-to-end archive flow through tool before/after events, asserting immediate Archiving state, sticky polling, compound-move refresh, cleanup, dual-source classic start/end scope cleanup, and retained host-event behavior; run `bun test src/poller.test.ts src/tui.render.test.tsx` and verify the existing expanded/collapsed `Archiving...` frame assertions pass.

## 3. Verification and review

- [x] 3.1 Run `bun test` and `tsc --noEmit` from `.opencode/plugins/openspec` and confirm every headless test and the typecheck pass.
- [x] 3.2 Review the finished implementation with the `ponytail-review` skill, address every issue found, and rerun the relevant tests and typecheck.
- [x] 3.3 After ponytail review, review the implementation with the `caveman-review` skill, address every issue found, and rerun the relevant tests and typecheck.

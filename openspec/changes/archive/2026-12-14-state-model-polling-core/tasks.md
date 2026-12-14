# Tasks

## 1. State model

- [x] 1.1 Implement `src/state.ts` (Snapshot/ProposalView types + `deriveState` ladder per design decision 1) and its edge-matrix tests in `src/state.test.ts` — every ladder row, the three MVP edge cases (zero-checkbox tasks.md → propose; tasks checked while specs incomplete → apply; partially-ready artifacts → explore), design artifact ignored, missing status entry → explore, most-current on head only, counts carried verbatim, 1.17.0 + 2.0.0 payload spellings. Verify: `mise exec -- bun test src/state.test.ts` passes.

## 2. Polling core

- [x] 2.1 Implement `src/poller.ts` (`POLL_INTERVAL_MS = 10_000`, injectable fetch + schedule seams, immediate first tick, serialized cycles — next tick scheduled only after the previous one settles, `JSON.stringify` dirty-check, current-truth snapshot cache, `{ stop, ready }` handle with `ready` resolving after the first cycle) and its faked-clock tests in `src/poller.test.ts` — first tick fires without waiting; unchanged fetch → no emit; changed fetch → exactly one emit; ok → cli-unavailable → ok replaces the snapshot and emits per transition; repeated identical error emits once; a slow fetch never overlaps cycles. Verify: `mise exec -- bun test src/poller.test.ts` passes.

## 3. RPC publishing

- [x] 3.1 Define `src/rpc.ts` — the shared contract (`get` method returning the current snapshot, `updated` event carrying one; JSON Schema literals describing the Snapshot from `state.ts`) — plus `src/rpc.test.ts`, a small contract test importing the module and asserting `get`/`updated` are defined, proving `@opencode/schema/rpc` resolves at runtime. Verify: `mise exec -- bun test` passes including `rpc.test.ts`; if the import cannot resolve, declare `@opencode/schema` in `package.json` and note the deviation from "no new dependencies".
- [x] 3.2 Wire the Effect entry `src/index.ts`: register the contract via `ctx.rpc.register`, start the poller with `openspecRunner`, emit `updated` on each snapshot change, serve `get` from the poller cache after awaiting `ready`, stop the poller in a scope finalizer. Verify: `mise exec -- bun test` passes with no regression in the slice-1 suites (`runner.test.ts`, `cli.test.ts`); plus a live smoke in OpenCode 2.5.x — load the plugin, call `get`, observe an `updated` event after a real proposal change, and confirm the poller stops on unload.

## 4. Review

- [x] 4.1 Run the full acceptance check — `mise exec -- bun test` green across all suites, matching the issue #11 acceptance: edge-matrix rows plus the three edge cases, and poller notifying once per actual change. Verify: full suite output shows 0 failures.
- [x] 4.2 Review the finished code via the ponytail-review skill; address every issue it finds before proceeding. Verify: review reports no open issues.
- [x] 4.3 Review the finished code via the caveman-review skill; address every issue it finds. Verify: review reports no open issues.

## Workflow follow-up

- Apply this change (`openspec apply`) once the plan is approved.
- Archive the change after implementation and both reviews are complete.

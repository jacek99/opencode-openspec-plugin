# Tasks

## 1. Setup

- [x] 1.1 Install plugin dependencies in the fresh worktree with `mise exec -- bun install` in `.opencode/plugins/openspec`; verify it exits 0 and `node_modules/@opencode/plugin` exists

## 2. Removal result carries the home directory

- [x] 2.1 With the typescript skill loaded, make `RemovalResult` in `src/worktrunk.ts` a union — `{ ok: false; message: string }` and `{ ok: true; message: string; pull?: PullOutcome; home: string }` — and return `home` (the directory `remove()` already resolved and moved the session to) from the success path only; verify `mise exec -- tsc --noEmit` passes
- [x] 2.2 In `src/worktrunk.test.ts`, assert the success result's `home` is the record's home directory, and the project's default checkout when the record's home is missing; assert refusal and failure results (including the tier 3 refusal with `wtOnPath: () => false`) carry no `home`; verify `mise exec -- bun test src/worktrunk.test.ts` passes
- [x] 2.3 In `src/rpc.ts`, make `removalSchema` reject a result whose `ok` is true without a string `home`, and add `src/rpc.test.ts` cases for accepting a success result with `home` and rejecting one without it; verify `mise exec -- bun test src/rpc.test.ts` passes

## 3. Home navigation lands in the home directory

- [x] 3.1 In `src/tui.tsx`, change `navigateHome` to take the directory and call `router.navigate({ type: "home", location: { directory } })`, cast to `Destination` with the one-line `shortcut:` comment about the published plugin types, and pass `result.home` from the closing sequence; verify `mise exec -- tsc --noEmit` passes
- [x] 3.2 In `src/tui.test.ts` (and the success `RemovalResult` fixtures in `src/tui.render.test.tsx`), assert the closing sequence navigates home with the result's home directory after `closeTab`, and that no navigation happens on a failed removal or a failed pull; verify `mise exec -- bun test src/tui.test.ts src/tui.render.test.tsx` passes

## 4. Final checks

- [x] 4.1 Run the full gate in `.opencode/plugins/openspec` — `mise exec -- bun test` and `mise exec -- tsc --noEmit` — and `openspec validate fix-removal-home-location` from the repo root; verify all pass
- [x] 4.2 Review the finished code via the ponytail-review skill (`.agents/skills/ponytail-review`); verify every finding is fixed or answered before the next task
- [x] 4.3 Review it via the caveman-review skill (`.agents/skills/caveman-review`); verify every finding is fixed or answered before the change is considered done

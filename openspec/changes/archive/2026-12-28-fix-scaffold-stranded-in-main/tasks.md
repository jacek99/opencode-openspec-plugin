# Tasks

## 1. Setup

- [x] 1.1 Fresh worktree gate: run `mise exec -- bun install` in
`.opencode/plugins/openspec` and verify `node_modules/@opencode/plugin` exists

## 2. Server carry logic

- [x] 2.1 Load the typescript skill, then add a `moveDirectory(source, target)` dep
and an optional `scaffoldWaitMs` number (default 2000) to the trigger deps in
`worktrunk.ts`, and insert the carry step in `start()` between
`assertAdditiveCreation` and the record write: skip it with a logWarning when
`changeName` contains `/`, `\`, or `..`; otherwise source
`${sessionDir}/openspec/changes/${changeName}`, target
`${directory}/openspec/changes/${changeName}`, polling `directoryExists(source)`
every 100 ms until the window elapses before treating the source as missing, and
awaited so a thrown fs error rides the existing catch-all; verify with
`mise exec -- tsc --noEmit`
- [x] 2.2 Wire `moveDirectory` in `index.ts` to `cp` + `rm` from `node:fs/promises`
(both `recursive: true, force: true`) and verify with `mise exec -- tsc --noEmit`
- [x] 2.3 Headless tests in `worktrunk.test.ts` covering every spec scenario:
scaffold moved with the expected source/target before record, toast, and move;
scaffold that appears during the wait is carried (`directoryExists` false once,
then true, small `scaffoldWaitMs`); source that never appears proceeds silently
with no carry call; unsafe change name performs no filesystem call and logs the
skip; carry error degrades (no record, no toast, no move, warning logged, orphan
left); tier 3 with `wtOnPath: () => false` carries nothing; verify with
`mise exec -- bun test src/worktrunk.test.ts`

## 3. Full gate and reviews

- [x] 3.1 Full gate from the repo root: `mise exec -- bun test`,
`mise exec -- tsc --noEmit`, and
`openspec validate fix-scaffold-stranded-in-main`
- [x] 3.2 Review the finished code via the ponytail-review skill
(.agents/skills/ponytail-review) and fix every finding before the next task
- [x] 3.3 Review the finished code via the caveman-review skill
(.agents/skills/caveman-review) and fix every finding before the change is
considered done

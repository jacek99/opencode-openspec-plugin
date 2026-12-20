# Implementation Plan — add-worktrunk-integration

Source of truth: `openspec/changes/add-worktrunk-integration/` (proposal, design,
specs delta, tasks). This file is the build order only; decisions and rationale live in
`design.md` (D1–D9), requirements in `specs/worktrunk-integration/spec.md`.

Phase 1–5 paths are relative to `.opencode/plugins/openspec/`. Fresh worktree first:
`mise exec -- bun install` there.

## Phase 0 — Pin the host contract (task 1.1)

Verify against the installed devDep typings and the worktrunk plugin source, then fill
design.md's "Verified host contract" section (currently `_pending task 1.1_`):

- `ctx.worktree.list/create/refresh` exact signatures and result shapes.
- The worktrunk strategy name, and whether `list` entries carry a `strategy` field;
  if not, tier 1 detection falls back to the worktrunk plugin id in `ctx.plugin.list()`.

Everything downstream depends on this. Do not start Phase 1 with guesses.

## Phase 1 — Pure logic (`src/worktrunk.ts`, tasks 2.1–2.2)

- `branchFor(changeName, issueId?)` → `feature/...` default, `bug/...` on fix/bug/hotfix.
- `scanIssueId(messages)` → JIRA `\b[A-Z][A-Z0-9]+-\d+\b`, GitHub `#\d+`.
- `classify(deps)` → tier 1 / 2 / 3, path-lookup and worktree-inventory injected.
- Tests: `src/worktrunk.test.ts` (bun test).

## Phase 2 — Creation pipeline (tasks 3.1–3.3)

- Tier 1: `ctx.worktree.create({ name: branch })`. Tier 2: spawn
  `wt switch --create <branch> --format json -y` (cwd = project dir, stdout parsed even
  on nonzero exit), then `ctx.worktree.refresh()`.
- Trigger flow `createWorktrunkTrigger({...})` exported from `src/worktrunk.ts`:
  toggle check → D6 containment skip → scan issue id → create → `ctx.session.move`;
  failures log via `Effect.logWarning` and mark the project inactive (silent).
- Wire it in `src/index.ts` next to the `createSessionBinder` call, keyed on
  `matchChangeArg(command)?.created === true`.
- Tests: injected fakes for exec/create/move; skip path must include a session in a root
  subdirectory.

## Phase 3 — Snapshot and RPC (tasks 4.1–4.2)

- `Snapshot.worktrunk?: "tier-1" | "tier-2"` on all three variants + `isSnapshot` update;
  stamp via one `withWorktrunk(snapshot)` at both sites (`get`, `onSnapshot`), classified
  at plugin setup and re-checked per stamp through a short cache.
- Toggle: storage key `worktrunk:<directory>` (seeded like marks), RPC
  `toggleWorktrunk` (input `{}`, output passthrough Standard Schema with `enabled`),
  event `worktrunk-toast` carrying `{ folder }`.
- Tests: `state.test.ts` fixtures, stamping test incl. a tier change between stamps,
  toggle round-trip over the mocked-RPC pattern.

## Phase 4 — TUI surface (tasks 5.1–5.3)

- Highlighted `Worktrunk integration active` top row iff the field is present, expanded
  and collapsed (`src/tui.tsx`, `testRender` frame assertions).
- ~3 s toast `Creating worktree <folder>` on a location-matching `worktrunk-toast` event
  via `context.ui.toast.show`.
- Palette command `worktrunk.toggle` in the existing `keymap.layer` call, invoking the
  RPC method; row reacts from the republished snapshot.

## Phase 5 — Gate and reviews (tasks 6.1, 7.1–7.2)

- `mise exec -- bun test` and `mise exec -- tsc --noEmit` both clean.
- ponytail-review, then caveman-review, on the diff; resolve findings.

## Follow-up

- Archive the change (copies the delta into the main `worktrunk-integration` spec).
- Comment and close jacek99/opencode-openspec-plugin#53.

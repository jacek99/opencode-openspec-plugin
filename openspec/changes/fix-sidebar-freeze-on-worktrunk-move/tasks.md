# Tasks

## 1. Live location resolution in the snapshot store

- [ ] 1.1 Update `createSnapshotStore` in `.opencode/plugins/openspec/src/tui.tsx` to take a `getLocation` thunk instead of a captured `location` value, resolving it at each use site (`rpc.get` dispatch, `updated`-event directory compare, toast compare), and pass `() => context.location` at the setup call site. Verify: `mise exec -- bun tsc --noEmit` in `.opencode/plugins/openspec` passes.
- [ ] 1.2 Add store unit tests for the modified "Live snapshot updates" scenarios: a store whose location changes accepts the next stamped event for the new directory and replaces the pre-move snapshot (within one poll cycle), still ignores events from other directories and directory-less events, and dispatches `get` to the current directory after the change; unchanged-directory behavior is identical. Verify: `mise exec -- bun test` passes.
- [ ] 1.3 Add `testRender` frame assertions: after a simulated directory change and a stamped event, the panel re-renders the new snapshot's rows and shows the `(Worktrunk)` marker when the new snapshot carries worktrunk, without a plugin re-setup. Verify: `mise exec -- bun test` passes with the frame assertions included.

## 2. Full headless gate

- [ ] 2.1 Run the complete suite in `.opencode/plugins/openspec`: `mise exec -- bun install` (fresh worktree guard), `mise exec -- bun test`, `mise exec -- bun tsc --noEmit`. Verify: all green.

## 3. Reviews

- [ ] 3.1 Review the finished code via the ponytail-review skill (`.agents/skills/ponytail-review`); address every finding.
- [ ] 3.2 Review the finished code via the caveman-review skill (`.agents/skills/caveman-review`); address every finding.

## Workflow follow-up

- Apply this change from a `bug/`-prefixed worktree per the worktrunk-integration branch-naming rule (the name contains `fix`).
- Archive the change after the reviews pass; verify the archived result.

## Why
With several OpenCode sessions open in different git worktrees (for example managed by `worktrunk`), the sidebar panel intermittently lists the proposals of another worktree instead of its own. The panel's snapshot store adopts every `updated` event it receives, and the host delivers `updated` events from every worktree's plugin instance to every session, so each panel shows whichever worktree published last.

Tracked in https://github.com/jacek99/opencode-openspec-plugin/issues/45.

## What Changes
- The panel applies an `updated` event only when the event and the panel both carry a project directory and the two directories are the same.
- Any other `updated` event is ignored and leaves a pending initial load and its retry untouched.
- Add headless regression coverage for the snapshot store (events from another directory, from the panel's own directory, and without a directory) and a frame test for the panel and footer.

## Capabilities
### New Capabilities
None.

### Modified Capabilities
- `proposal-sidebar`: "Live snapshot updates" applies updates that come only from the panel's own project directory.

## Impact
- Snapshot store in `.opencode/plugins/openspec/src/tui.tsx` (`createSnapshotStore`): one guard in the `updated` handler, and the handler's event type gains the host's `location` field. The server side, polling, and rendering are unchanged.
- `.opencode/plugins/openspec/src/tui.test.ts` and `src/tui.render.test.tsx`: new cases. Existing fakes that emit events without a directory to a store without a directory get a matching directory on both sides.
- A panel without a project directory keeps the snapshot from its initial load and receives no live updates (accepted trade-off; not observed live).

## Design decisions (from grilling)
- Q1 - How should the panel treat `updated` events published for another project directory? **Drop them** (recommended), instead of re-running the panel's own `get` on every event.
- Q2 - What when the two directories cannot be compared, because the event or the panel carries no location? **Drop the event** (chosen over the recommended "apply as today"). The host stamps every plugin RPC event with a location, so this only arises for a panel without a location.
- Q3 - Add a fallback for a panel without a location? **No fallback** (recommended); a manual check with two worktrees confirms the panel has a location at setup.

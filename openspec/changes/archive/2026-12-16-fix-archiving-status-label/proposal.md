## Why

The sidebar remains **Ready to archive** during archiving because OpenCode 2.5.1 executes agent shell commands through the `shell` tool without emitting the `session.shell.started` and `session.shell.ended` events used by the current detector. Compound commands used for recent archive moves also escape the first-token-only end matcher, delaying cleanup and refresh until polling.

## What Changes

- Observe agent `shell` tool execution before and after each call to drive the existing archiving-state lifecycle.
- Retain `session.shell.*` event handling for interactive shells and hosts that emit those events.
- Recognize archive commands in quote-aware compound shell segments, including the observed `&&`, `;`, pipe, and `if/else` forms.
- Preserve project-directory filtering, polling fallback, and timeout behavior.
- Add headless regression coverage for tool-driven status changes and compound commands.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `proposal-state`: archive state detection includes the agent shell tool lifecycle and compound commands.

## Impact

- Shell-event wiring and command parsing in `.opencode/plugins/openspec/src/index.ts` and `.opencode/plugins/openspec/src/archive.ts`.
- Existing polling, state derivation, and sidebar rendering remain the downstream implementation.
- Unit and TUI regression tests cover tool events, directory filtering, compound commands, and unchanged rendering behavior.

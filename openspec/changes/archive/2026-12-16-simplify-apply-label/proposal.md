# Proposal

## Why

`Applying...` is currently inferred from a `completedTasks` heartbeat: it only appears after task counts move between polls, expires after 10 minutes of silence (mid-apply, during one long task), and falls back to `Apply` for every interrupted apply — so a half-done change reads as if apply never started. The session activating the `openspec-apply-change` skill is the direct, truthful signal that an apply workflow is actually running; deriving the label from it removes the guesswork and the timer.

## What Changes

- The `apply` state's label becomes **`Ready to apply`** (renamed from `Apply`). The state value on the wire stays `apply`; only display text changes.
- `Applying...` is shown **only** while a live apply mark exists for the proposal, regardless of task counts:
  - The mark is set when the `openspec-apply-change` skill activates in a session whose project directory matches the plugin's (`session.skill.activated`).
  - Each activation resets the binding; the first `openspec ... --change <name>` command in that session binds the mark to that change (agent shell tool calls — the same path archive detection uses; host-shell commands do not bind).
  - The mark is live while that session has an open execution (`session.execution.started` without an end) or has shown activity within the last 10 minutes; it becomes inactive when neither holds, and a later turn in the same session re-arms it. A 20-minute integration test inside one turn keeps it live throughout.
- **Deleted**: the completed-task heartbeat — delta detection between adjacent polls and its 10-minute TTL. Task counts no longer drive any state. (The X/Y progress bar is untouched.)
- `Ready to archive`, `Explore`, `Propose`, and archive-mark behavior are unchanged.
- docs/MVP.md's state-ladder and Applying-upgrade paragraphs are rewritten to match.

### Settled decisions (from grilling)

1. Mark lifetime: execution-gated activity window — open execution holds the mark indefinitely; 10-minute grace after the session goes quiet; re-armed by any later turn in the same session (the skill does not re-fire on "continue").
2. Mark scope: bound to a change name via the first `--change` openspec command in the marked session, not "all ready rows" — an unrelated half-done change keeps reading `Ready to apply` while another change is applied.
3. Label text stays `Applying...` (with ellipsis), as today.
4. Edge kept as-is: an `in-progress` row whose core artifacts are not done still reads `Ready to apply` (today's lumping).
5. "Current session" means any session in the plugin's project directory — the event's own session, directory-filtered, exactly like archive detection.

## Capabilities

### New Capabilities

(none — the apply mark is a new input to existing state derivation, following the established pattern where archive detection requirements live in `proposal-state`)

### Modified Capabilities

- `proposal-state`: the ladder's `applying` upgrade source changes from a live task heartbeat to a live session apply mark; the `Apply heartbeat detection` and `Apply heartbeat expiry` requirements are replaced by apply-mark detection (skill activation + change-name binding) and apply-mark lifetime (execution-gated activity window) requirements.
- `proposal-sidebar`: the `State labels` vocabulary renames `Apply` to `Ready to apply`; scenarios and examples that reference the `Apply` label (`Collapsed detail line`, `Live snapshot updates`, `Progress bar` wording) follow the rename.

## Impact

- Code (`.opencode/plugins/openspec/src/`): `state.ts` (`stateOf` in-progress branch), `poller.ts` (delete the heartbeat delta block and its baseline logic; replace `applyTicks` with an apply-mark store whose liveness is computed on poll ticks; new `markApply`/re-arm entry points), `archive.ts` or a sibling module (skill-event handler + `--change` token extraction for binding), `index.ts` (subscribe `session.skill.activated`, `session.execution.started/succeeded/failed/interrupted`, wire the new handlers), `tui.tsx` (label map).
- Tests (same change, per repo CI rules — `bun test` + `tsc --noEmit`): `state.test.ts`, `poller.test.ts` (heartbeat tests rewritten as mark tests), `tui.test.ts` and `tui.render.test.tsx` (label assertions), new handler tests (`testRender` frames unaffected beyond labels).
- Docs: `docs/MVP.md` ladder + Applying-upgrade paragraphs.
- Wire/RPC: none — `ProposalState` values unchanged; the snapshot shape is identical.

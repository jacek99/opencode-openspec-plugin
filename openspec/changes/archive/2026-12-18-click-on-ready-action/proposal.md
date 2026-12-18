# Proposal

## Why

The sidebar tells the user exactly what to do next — `Ready to apply`, `Ready to verify`, `Ready to archive` — but acting on it means retyping the command in the composer. Issue #35 tracks making those labels launch the matching lifecycle action: one click starts a turn in the current session, invoking the bundled lifecycle skill, shown in the transcript just as if the user had typed it.

Why now: the earlier research (research/opencode-plugin-api.md, host v2.5.1) concluded the TUI could not start a turn. The installed `@opencode/plugin` 2.6.x TUI context debunks that — `context.client.session.prompt` accepts a skill attachment (`skills: [{ id }]`) and a `delivery` mode, and the `sidebar.content` slot input already carries the current `sessionID`. The launcher is one handler away.

## What Changes

- The three ready status labels in the sidebar (`Ready to apply`, `Ready to verify`, `Ready to archive`) become clickable. A click starts a turn in the current session with the matching bundled skill attached as a mention (`openspec-apply-change` / `openspec-verify-change` / `openspec-archive-change`) and text naming the clicked row's change (e.g. `openspec apply add-ci`), so the action targets the row the user clicked, not the most-current proposal.
- Launcher framing replaces the panel's read-only requirement: the UI still never writes or archives directly — every action is a session turn running a bundled skill. The `openspec/config.yaml` project-context line "The UI is read-only: no write or archive actions from it" is updated to the launcher framing in the same change.
- Affordance: ready labels switch from the muted token to the theme's success base (the same token the progress bar already uses); all other states stay muted and inert.
- Busy session: a click while the session is mid-turn is queued (`delivery: "queue"`) and runs when the turn ends; a click while idle starts immediately unless that pair's launch is still queued. At most one queued instance per (action, change) pair — repeated clicks on the same label while it is queued add nothing, even if the session momentarily reads idle before the queue flushes; a click on a different row is a different invocation and still queues.
- Non-goals: no keyboard path (mouse-only, like the existing title-line toggle), and the `prompt.footer` status-bar fallback stays inert.

Grilling-settled decisions, recorded per the project rule: launcher-not-writer; skill mention + named-change text as the turn payload; queue-when-running; per-(action, change) dedupe; status label (not the whole row) as the click target; success-token recolor as the affordance.

## Capabilities

### New Capabilities

(none — the new behavior belongs to the existing sidebar panel capability)

### Modified Capabilities

- `proposal-sidebar`: the panel's interaction contract changes. The `Read-only panel` requirement is replaced by launcher semantics (the panel never mutates OpenSpec data itself; its only action is launching a session turn), and new requirements cover the ready-label click (turn payload with skill and named change), the ready-label affordance coloring, and busy-session queueing with per-(action, change) dedupe.

## Impact

- Code: `.opencode/plugins/openspec/src/tui.tsx` — the `proposalRow` status label gains the affordance color and an `onMouseDown` handler; `PanelContent`'s signature gains the click handler; a small click-to-prompt module builds the `client.session.prompt` payload (skill id + text from the row's state and name, `delivery` from `data.session.status`) and owns the queued-invocation dedupe set.
- Config: `openspec/config.yaml` context line about the UI being read-only.
- Unchanged: `state.ts` and the poller (rows transition to `Applying...`/`Verifying...`/`Archiving...` through the existing skill-mark machinery when the launched turn runs), `proposal-statusbar` (footer inert), no new dependencies, no CLI contract changes.
- Tests: `tui.render.test.tsx` frame assertions (ready labels clickable and success-colored, other labels inert and muted) and unit tests for the payload builder and queue/dedupe logic; CI's `bun test` + `tsc --noEmit` gate applies.

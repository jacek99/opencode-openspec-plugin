# Proposal

## Why

The sidebar labels a change `Ready to archive` even while the agent is actively archiving it. The 10-second poll only sees end states, so an in-progress archive is invisible and the label looks wrong (or the row simply vanishes) until the next poll. The user asked for the label to read `Archiving...` while an archive is actually running.

## What Changes

- New derived state `archiving`: a proposal whose archive is in progress shows `Archiving...` instead of `Ready to archive`.
- Detection uses OpenCode host shell events (`session.shell.started` / `session.shell.ended`), filtered to the project directory. The CLI's archive lock file was investigated and rejected: it covers only the ~1-second mutation+move window, invisible to a 10-second poll, and the skill flow never creates it.
- Match rule (settled through grilling): the label is SET when a command starts matching `openspec instructions archive --change <name>` (the archive skill's opening command — the flow that actually runs in this repo) or `openspec archive <name>` (classic CLI). The name is parsed from the command; if unparseable, all `ready-to-archive` rows are marked. The label is sticky through the silent spec-sync phase, where no shell commands run.
- The label CLEARS on the end of a mutating archive command (`openspec archive`, or `mv` into `changes/archive/`) followed by an immediate re-fetch; or when the change disappears from the re-fetched list; or after a 5-minute inactivity timeout (the archive skill pauses mid-flow, so a shorter timeout would falsely clear; a permanently stuck `Archiving...` is worse than today's behavior).
- That immediate re-fetch is an event-triggered exception to the 10-second poll cadence; periodic polling is unchanged.
- Bulk archives need no separate rule: the bulk skill loops the same per-change `instructions archive` + `mv` commands (verified: `openspec bulk-archive` is not a real CLI subcommand).

## Capabilities

### New Capabilities

_None — the new behavior extends existing state derivation and labeling._

### Modified Capabilities

- `proposal-state`: the State ladder requirement gains an `archiving` override for proposals with an in-progress archive; a new archive-detection requirement covers the set/sticky/clear/timeout rules; the Poll cadence requirement gains the event-triggered immediate re-fetch as an exception to the 10-second interval.
- `proposal-sidebar`: the State labels requirement gains the `Archiving...` label for the `archiving` state.

## Impact

- Server plugin (`.opencode/plugins/openspec/src/`): `state.ts` (new `archiving` state value and detection bookkeeping), `index.ts` (subscription to shell events), `tui.tsx` (`stateLabel` gains `Archiving...`).
- Tests: state-derivation unit tests and TUI render assertions per the repo's headless test suite.
- No API, CLI-version, or dependency changes; the panel stays read-only.

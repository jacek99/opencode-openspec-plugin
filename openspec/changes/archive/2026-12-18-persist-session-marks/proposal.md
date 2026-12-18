# Proposal

## Why

Issue #38: a plugin reload mid-session (the host reloads `.opencode/plugins/` on file change — a routine event while dogfooding this plugin) wipes the in-memory session-mark table, so a row mid-apply flips from "Applying..." back to "Ready to apply" for the rest of the turn. With the shipped click-to-launch sidebar, that wrong label is clickable and queues a redundant apply turn mid-flight. The mark overlay should survive reloads.

## What Changes

- Persist live session marks (phase, bound change, activation time, last activity) in the host's durable plugin storage, written through on every mark mutation.
- Restore marks at poller start, before the first published snapshot, so the row never shows a wrong post-reload label — even for one poll tick.
- Discard restored marks that were already stale (older than the mark TTL) at restore time, so a host restart after a long absence behaves exactly like today: clean start, durable ladder.
- Archive marks and the open-executions set stay memory-only (archive commands are seconds-long; the last-activity grace window covers liveness).
- Update docs/MVP.md's Applying-upgrade paragraph: memory-only marks were the old settled decision; persistence supersedes it.

No breaking changes. The durable ladder, mark liveness rules, and archive-mark handling are unchanged — persistence only widens which reloads the mark table survives.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `proposal-state`: new requirement for session-mark persistence across plugin reloads — immediate restore before the first post-reload snapshot, a stale-at-restore discard, and unchanged semantics for everything else (quiet-TTL expiry, vanished-change reconciliation, archive marks).

## Impact

- Code: `.opencode/plugins/openspec/src/poller.ts` (persist/restore hooks, restore-time filter, merge guard), `.opencode/plugins/openspec/src/index.ts` (bridge `ctx.storage` into the poller as injected callbacks; directory-prefixed storage key), `.opencode/plugins/openspec/src/poller.test.ts` (restore, write-through, stale-discard, malformed-value coverage).
- No new dependencies: `ctx.storage` is part of the researched `@opencode/plugin` v2.5.x surface.
- Docs: `docs/MVP.md` Applying-upgrade paragraph.
- Design decisions below were settled through the grilling skill; user answers: fix rather than document (Q1); immediate restore, no one-tick grace (Q2); discard stale-at-restore marks so restarts stay clean (Q3).

# Design

## Context

The marker is one span in `PanelContent`'s title box (`.opencode/plugins/openspec/src/tui.tsx`, the `snapshot.worktrunk === undefined ? null : …` branch), keyed off the snapshot's `worktrunk` field. The literal string also appears in the two main specs (updated via this change's deltas) and in `tui.render.test.tsx` assertions. See proposal.md — Why.

## Goals / Non-Goals

**Goals:**
- The suffix states the fact it signals: `(worktrunk detected)`.

**Non-Goals:**
- No styling, placement, or visibility changes; no changes to the `worktrunk` snapshot field, the toggle, the `Remove worktrunk git worktree` label, or archived changes.

## Decisions

1. **Inline string swap, no constant.** Replace `(Worktrunk)` with `(worktrunk detected)` in the single render site. A shared constant would be new abstraction for one use site — rejected (smallest change that fully works).
2. **Rework the requirement's meaning sentence.** Old text says the marker "means worktree creation is wt-managed"; the new label asserts detection, so the sentence becomes "The marker means worktrunk was detected in the session's project — it SHALL NOT imply the worktrunk plugin is installed." Alternative: keep the old sentence verbatim — rejected, it would mismatch the label's new wording.
3. **Update the proposal-sidebar cross-reference via a MODIFIED delta.** `Live snapshot updates` restates in full with only the marker string in its move-into-worktree scenario changed, so the synced main spec keeps no stale literal. Alternative: leave it — rejected, stale spec text.

## Risks / Trade-offs

- [Title 9 characters longer] → the title row already uses `wrapMode="none"` like every sidebar row, so a very narrow sidebar truncates it the same way it would any row; accepted.
- [7 test assertions on the literal string] → a missed one turns the suite red; tasks include a grep sweep for leftover live `(Worktrunk)` occurrences (archives excluded).

## Migration Plan

None — a UI string change; no data, storage, or contract migration.

## Open Questions

None.

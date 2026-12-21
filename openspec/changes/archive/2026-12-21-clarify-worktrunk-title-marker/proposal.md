# Proposal

## Why

The sidebar's `(Worktrunk)` title suffix names the worktrunk tool but does not say what it is or why it appears, so a user who does not know worktrunk sees an unexplained label. The spec itself already feels the ambiguity: the title-marker requirement has to explain that the marker means wt-managed worktree creation and SHALL NOT imply the worktrunk plugin is installed.

## What Changes

- Rename the sidebar title suffix from `(Worktrunk)` to `(worktrunk detected)` so the marker states the fact it signals — worktrunk was detected and the integration is active — instead of only the tool's name.
- Styling, placement, and visibility rule are unchanged: a muted italic suffix right after the bold `OpenSpec` name, on the expanded and collapsed title line alike, absent when the toggle is off or integration is tier 3.
- Update the `Worktrunk title marker` requirement, the `Session moves into a created worktree` scenario's marker reference in `proposal-sidebar`, and the render test assertions on the marker string. Archived changes are historical and are not edited.

Grilling: the request fully specifies the exact string, location, and scope, so it raised no open design questions. Remaining choices (keep the muted italic styling, keep the `Remove worktrunk git worktree` label text, leave archives untouched) follow from the request and the existing specs; none were settled against an open alternative.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `worktrunk-integration`: the `Worktrunk title marker` requirement — the suffix text changes from `(Worktrunk)` to `(worktrunk detected)`; the requirement's meaning sentence is reworked to describe detection.
- `proposal-sidebar`: the `Live snapshot updates` requirement's `Session moves into a created worktree` scenario references the marker by its literal text; the THEN text is updated to the new marker string (cross-reference only, no behavior change beyond the marker rename).

## Impact

- Code: `.opencode/plugins/openspec/src/tui.tsx` (title suffix span) and `.opencode/plugins/openspec/src/tui.render.test.tsx` (marker assertions in the `worktrunk title marker` describe and the move-into-worktree test).
- Specs: delta files under this change for `worktrunk-integration` and `proposal-sidebar`; main specs update at sync/archive.
- No data, RPC, storage, CLI-contract, or dependency changes; the removal label and toggle command are unaffected.

# Proposal

## Why

MVP slice 4 ([issue #9](https://github.com/jacek99/opencode-openspec-plugin/issues/9), [docs/MVP.md](../../../docs/MVP.md)): when the sidebar panel is collapsed or the host's whole sidebar is hidden, the plugin currently leaves no OpenSpec signal anywhere on screen — the user has to bring the sidebar back to see which proposal they are in and how far along it is. The status-bar fallback keeps the most-current proposal visible in the session screen's footer row (`prompt.footer`) exactly when the panel is collapsed or the host sidebar is hidden, so the OpenSpec signal survives both. (Second-revision note: the issue names `home.footer.status`, but host v2.5.1 mounts footer slot claims per route — `home.footer.status` only renders on the home screen, while the sidebar and the Hide sidebar keybind live on the session screen. The user chose the session screen's footer row: the item lives where the sidebar lives. The home row gets no claim. Fourth-revision note: the user's live test found the `.status` sub-slot renders BETWEEN the host's own status items; the claim now appends to the row slot `prompt.footer`, landing after them — quota's lower-right placement. Fifth-revision note: the user dropped the interim `| … |` delimiters and two-letter phase codes as noisy — the item now reads `<name>[ X/Y]` right-aligned, the counter in the sidebar bar's color.)

## What Changes

- Register a second UI slot contribution, `prompt.footer` (append — the session footer row slot, so the item lands after the host's own status items), rendering one right-aligned status item for the most-current proposal.
- The item reads `<name>[ X/Y]`: the proposal's name in the theme's muted color, then — only in the Apply phase (apply or applying) with a nonzero task count — the progress counter, in the same theme color as the sidebar's progress bar. (Fifth revision: replaces the original `openspec ▸ <name> <X/Y>` prefix and the interim two-letter phase codes, which the user found noisy; the phase is carried by the counter's presence alone. Built from the existing snapshot store: no new data path, RPC, or poller.)
- Example: `status-bar-fallback 10/11`. The counter sits after the name; the truncation budget reserves its columns before measuring the name, so it can never be hidden. Every other ladder state shows the name alone.
- Visible while the sidebar panel is collapsed (the existing session-only collapse signal) or while the host's whole sidebar is hidden (observed via the plugin's own sidebar slot render's mount lifecycle — the opencode-quota mechanism); absent while the panel is expanded and the host sidebar is visible.
- An apply-phase proposal with zero total tasks shows no counter (grilling Q1 — consistent with the sidebar's no-bar rule).
- Renders nothing when there are zero active proposals (grilling Q2), and nothing on `no-root` or `cli-unavailable` snapshots (per the MVP error table — the footer is a fallback status line, not an error surface; the sidebar keeps owning errors).
- Truncates to a `FOOTER_MAX_WIDTH = 40` column budget: ellipsis inside the proposal name only, the counter (when present) always intact (grilling Q3; the budget subtracts the counter before the name is measured).
- Right-aligned via opencode-quota's grown-box idiom (`flexDirection: row`, `justifyContent: flex-end`, `flexGrow`), no delimiters — the user asked for the quota status line's lower-right placement.
- Headless test suite per AGENTS.md — unit tests for the footer string logic plus `testRender` frame assertions for every spec scenario — on top of the issue's manual acceptance checklist (grilling Q4: AGENTS.md governs the conflict with the issue's "manual checklist" line).

## Capabilities

### New Capabilities
- `proposal-statusbar`: the collapsed-sidebar status-bar fallback — what the `prompt.footer` contribution shows, when it is visible and hidden, its format, and its truncation.

### Modified Capabilities

None. The sidebar panel's requirements are unchanged: the footer gates on the same session-only collapse signal the sidebar already owns (proposal-sidebar's "Collapse toggle command" requirement), but no sidebar requirement changes.

## Impact

- `.opencode/plugins/openspec/src/tui.tsx` — the only production file touched: a pure `FooterContent` map (snapshot × collapsed → right-aligned footer item) plus a second `context.ui.slot({ append: "prompt.footer" })` registration in `Plugin.setup`, sharing the existing store and collapse signal.
- `.opencode/plugins/openspec/src/tui.render.test.tsx` (or sibling footer test file) — headless `testRender` assertions per the new spec; unit tests for truncation.
- No changes to `runner.ts`, `state.ts`, `poller.ts`, `rpc.ts`, `index.ts` — the footer is a pure view over the existing snapshot.
- Slice 6 (issue #8) later extracts constants; this change already lands `FOOTER_MAX_WIDTH` as a named constant, completing that item for the footer.

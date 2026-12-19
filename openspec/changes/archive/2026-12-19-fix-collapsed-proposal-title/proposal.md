# Proposal

## Why

When the sidebar is collapsed, its detail line renders the state label and the
proposal name as one string in a single muted color, so the proposal name loses
the base color it has on every expanded row and reads as disabled text. The
collapsed line should keep the expanded rows' color hierarchy: name in the
theme's base text color, state label in the muted color it already uses.

## What Changes

- Split the collapsed detail line into two spans: the state label keeps the
  theme's muted color (unchanged, per the bug report the status color is fine and
  must not be touched), and the proposal name renders in the theme's base text
  color — the same token the expanded rows use for the name.
- Color-only change: the line's text, order (label then name), and single-line
  layout stay as they are; expanded rows and the footer fallback are untouched.

## Capabilities

### New Capabilities

- (none)

### Modified Capabilities

- `proposal-sidebar`: the Collapsed detail line requirement gains the color rule —
  the state label renders in the theme's muted color and the proposal name renders
  in the theme's base text color, like the expanded rows' name line.

## Impact

- Code: `.opencode/plugins/openspec/src/tui.tsx` — the collapsed branch of
  `PanelContent`: one text with a template string becomes one text with two spans
  (the same span idiom the expanded rows and footer already use).
- Tests: `.opencode/plugins/openspec/src/tui.render.test.tsx` — the collapsed
  single-span muted assertion splits into label-muted and name-base assertions.
- No data, CLI, or plugin-API changes.

## Grilling

The bug report itself settled every design question — which line changes (the
sidebar's collapsed detail line), which color the name gets (the same color the
expanded rows show it in, `theme.text.base`), and which color stays (the status
label's muted, explicitly untouched). No open design questions remained, so no
grilling rounds were needed.

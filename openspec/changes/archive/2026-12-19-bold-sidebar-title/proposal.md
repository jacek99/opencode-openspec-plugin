# Proposal

## Why

Every other sidebar panel — MCP, Todo, Limit, and OpenCode Quota — renders its title name in bold, while our panel's `OpenSpec` title renders in regular font. The analysis of OpenCode core's sidebar plugins (mcp.tsx, todo.tsx, limit.tsx) shows the bold comes from OpenTUI's `<b>` markup on the name, not from a theme token; the triangle glyph (`▼`/`▶`) stays non-bold and keeps the `theme.text.base` color. Our title reads as second-class next to its peers; matching the host idiom fixes the visual inconsistency.

## What Changes

- The sidebar title line splits into two text nodes: a non-bold triangle (`▼` expanded / `▶` collapsed, `theme.text.base`) and the name `OpenSpec` wrapped in `<b>`, matching OpenCode core's sidebar-title idiom exactly.
- The title keeps its current theme color, click-to-toggle behavior, and all other semantics; nothing else about the title line changes.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `proposal-sidebar`: the title-line rendering requirements ("Sidebar panel lists active proposals" and "Collapsed detail line") now specify the bold name and non-bold triangle.

## Impact

- `.opencode/plugins/openspec/src/tui.tsx` — PanelContent's title render: replace the single `TITLE_EXPANDED`/`TITLE_COLLAPSED` text with the split triangle + `<b>OpenSpec</b>` markup inside a row box carrying the toggle `onMouseDown` (core's mcp.tsx pattern).
- Tests — `.opencode/plugins/openspec/src/tui.render.test.tsx`: existing title assertions continue to hold (same visible text, same colors); add headless assertions that the `OpenSpec` span carries bold text attributes and the triangle span does not (`captureSpans` + `createTextAttributes({bold: true})`).
- No API, dependency, CLI, or data-flow changes.

No open design questions remained for grilling: the user's request already fixes the direction (apply the same title treatment the other panels use), and the host-idiom analysis determined the mechanism.

# Design

## Context

`PanelContent` in `.opencode/plugins/openspec/src/tui.tsx` renders the panel title as one `<text wrapMode="none" selectable={false} fg={theme.text.base} onMouseDown={onToggle}>` carrying `TITLE_EXPANDED` (`"▼ OpenSpec"`) or `TITLE_COLLAPSED` (`"▶ OpenSpec"`). OpenCode core's built-in sidebar panels (packages/tui/src/feature-plugins/sidebar/{mcp,todo,limit}.tsx) render their titles as a non-bold triangle text plus `<text fg={theme.text.base}><b>Name</b></text>`, with the toggle `onMouseDown` on the wrapping `<box flexDirection="row">`. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- `OpenSpec` title name renders bold, exactly like MCP/Todo/Limit; triangle stays non-bold; same `theme.text.base` color.
- Title-line click-to-toggle keeps working.

**Non-Goals:**
- No bold anywhere else (state labels, progress bars, status-bar fallback, overview page).
- No new theme tokens, options, or config.

## Decisions

1. **Split markup, core idiom.** Replace the single title text with `<box flexDirection="row" gap={0} onMouseDown={onToggle}>` containing `<text fg={theme.text.base}>{collapsed ? "▶" : "▼"}</text>` and `<text fg={theme.text.base}><b>OpenSpec</b></text>`. Alternative: wrap the whole `"▼ OpenSpec"` string in `<b>` — rejected: core keeps the triangle non-bold, and the user asked for the same treatment.
2. **Click handler on the wrapping box** (core's mcp.tsx pattern; boxes receive mouse events in OpenTUI, spans do not). Alternative: leave `onMouseDown` on one text node — works but shrinks the click target to that node; the box keeps the whole line clickable.
3. **Delete `TITLE_EXPANDED`/`TITLE_COLLAPSED`** if the title render is their only use (grep first; the collapsed status-bar fallback has its own strings).
4. **Tests via span attributes.** `testRender` exposes `t.captureSpans()` (each span: text, fg, attributes). Assert the `OpenSpec` span's attributes equal `createTextAttributes({bold: true})` and the triangle's do not, in both collapse states; keep the existing color/fg assertions — visible text and colors are unchanged.

## Risks / Trade-offs

- [Existing toggle test clicks the title text node; handler moves to the box] → update that test to dispatch the click on the title row box, asserting the panel still toggles.
- [Bold rendering depends on the terminal font] → cosmetic and identical to core's own panels; nothing to mitigate.
- [Host OpenTUI version drift could change box mouse dispatch] → same mechanism core's sidebar relies on; covered by the toggle test above.

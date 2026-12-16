# Design

## Context

Slice 3 shipped the sidebar panel (`tui.tsx`): a `createSnapshotStore` fed by the `updated` RPC event, a session-only `collapsed` signal in `Plugin.setup`, a `PanelContent(snapshot, collapsed, theme, onToggle)` pure map, and one `context.ui.slot({ append: "sidebar.content" })`. The snapshot union (`state.ts`) already carries everything the footer needs: `kind`, `proposals[0]` (most-current, newest-first CLI order) with its `state`, `completedTasks`, and `totalTasks`. See proposal.md for motivation; the delta spec carries the requirements.

All design questions were settled by grilling before this doc: count omitted at zero tasks, nothing on empty, fixed 40-column budget truncating the name only, headless test suite (recorded in proposal.md — What Changes). One post-grilling revision (user-requested): the item's prefix is now a two-letter phase code (`EX`/`PR`/`AP`/`AR`) instead of `openspec ▸ ` — the old prefix cost ~10 of the footer's very limited columns — and the counter moved before the name; the state-to-code mapping (apply and applying → `AP`, ready-to-archive and archiving → `AR`, counter only on `AP`) was settled with the user during that revision.

A second revision, from manual acceptance (task 3.2): the user's acceptance action was the host's Hide sidebar keybind (Ctrl+X B), not the plugin's own collapse toggle — and the assumption that host-level sidebar visibility was not observable is wrong. opencode-quota (installed and live-verified on the user's host) shows the mechanism: the host unmounts `sidebar.content` slot claims when the whole sidebar hides, so a plugin observes host visibility through its own sidebar slot render's mount lifecycle. The footer now gates on the panel's collapse OR the sidebar's absence.

A third revision, from the second manual acceptance failure: footer slot claims are mounted per route. The host (v2.5.1, `packages/tui/src/plugin/render.tsx`) mounts `home.footer.status` only in the home screen's footer row, while the sidebar — and the user's Hide sidebar test — live on the session screen, whose footer row is `prompt.footer.status`. The first two implementations were correct for the row they claimed; the item was simply on the wrong screen. The user chose the session screen's row (quota parity in effect, minus its extra home claim): the footer slot is `prompt.footer.status`, and no home-row claim exists. Host source also settles the mount semantics: claim renders run inside the mounted slot subtree (via `createComponent` under the `For` of claims) and are disposed with that subtree — cleanups registered in the render body fire on unmount; the mount-count gate below follows opencode-quota's SidebarPanel shape as the live-proven form. A fourth revision, from the placement half of the manual acceptance: within the session footer row, the `.status` sub-slot renders between the host's own status items, so our item appeared mid-row. The claim now appends to the row slot itself, `prompt.footer`, whose appends land after all built-in items — the same lower-right placement the user observes in opencode-quota (its session claim appends to `prompt.footer` too). A fifth revision, from the user's read of that placement: the `| … |` delimiters and the two-letter phase codes read as noise — both dropped. The item now shows `<name>[ X/Y]`, right-aligned inside a grown box (quota's `flexDirection: row` + `justifyContent: flex-end` + `flexGrow` idiom, verified in its dist `status-line.js`), with the counter in the same theme color as the sidebar's progress bar.

## Goals / Non-Goals

**Goals:**
- One `prompt.footer` contribution appended after the host's own status items, right-aligned inside a grown box (quota's idiom), visible while the panel is collapsed or the host sidebar is hidden, showing `<name>[ X/Y]` — name in muted, counter only in the Apply phase with tasks, after the name, in the sidebar bar's color — the message truncated to `FOOTER_MAX_WIDTH = 40`.
- Zero new data path: same store, same collapse signal, same theme source.

**Non-Goals:**
- No dynamic available-width measurement — the slot API exposes none; a heuristic could fight the host's own footer layout.
- No error/placeholder text in the footer (sidebar stays the sole error surface), no footer click behavior, no persistence of collapse state (already spec'd session-only in proposal-sidebar).
- No new files in `runner/state/poller/rpc` — the footer is a pure view.

## Decisions

1. **One production file: extend `tui.tsx`.** The footer is ~30 lines of view logic next to its sibling view. Alternative: a separate `footer.tsx` module — rejected; two files to test and read for one screen's worth of text, and `PanelContent`'s helpers (`stateLabel`, theme types) are right there. `tui.tsx` stays the single TUI surface module.

2. **Pure `FooterContent(snapshot, collapsed, theme)` map, mirroring `PanelContent`.** Everything visible is decided in one exported pure function: `no-root` → null; `cli-unavailable` → null; `ok` + expanded → null; `ok` + collapsed + no proposals → null; else one `<text>` for the most-current proposal. Exported so the headless render tests drive it directly, same as `PanelContent`.

3. **`footerParts(proposal)` parts builder + `truncateName(name, budget)` helper, both exported.** `footerParts` returns `{ name, counter }`: the counter is `${completed}/${total}` only when the state is apply or applying with `totalTasks > 0`, else null — the Apply phase is carried by the counter's presence alone, no phase code. The name is cut to `FOOTER_MAX_WIDTH - (counter ? counter.length + 1 : 0)` code points (`Array.from`, trailing `…`), so the counter's columns are reserved before the name is measured and truncation can never hide it. Alternatives: a single string builder (cannot color the counter separately); template the ellipsis into JSX (string-level is unit-testable without a renderer). The constant is named now, completing slice 6's "extract footer width as named constant" item ahead of time.

4. **Second `context.ui.slot({ append: "prompt.footer" })` in the same `Plugin.setup`, reusing the existing store and `collapsed` signal.** Same `Show when={store.snapshot()}` + plain-children idiom as the sidebar slot (the accessor-vs-value crash is documented there). `removeSlot` for both slots joins the existing cleanup return. One signal, two consumers: toggling re-renders both surfaces with no cross-wiring. Post-acceptance delta: the sidebar slot render also tracks its own mount lifecycle into a `sidebarOnScreen` signal (true while mounted, `onCleanup` false — opencode-quota's mechanism for host visibility), and the footer's gate is `collapsed() || !sidebarOnScreen()`: panel collapsed or host sidebar hidden. Third revision: the append target is the session screen's footer row — `home.footer.status` (the issue's wording) only mounts on the home route, which never shows the sidebar. Fourth revision: within that row, the claim appends to `prompt.footer` itself rather than the `.status` sub-slot, so it lands after the host's own items (quota's lower-right spot) instead of between them. Fifth revision: `FooterContent` wraps the message in a box with `flexDirection: "row"`, `justifyContent: "flex-end"`, `flexGrow: 1000`, `flexShrink: 1`, `minWidth: 0`, `overflow: "hidden"` — opencode-quota's status-line dist idiom, copied verbatim — so the item right-aligns to the row's end with no delimiters.

5. **Colors: name in `theme.text.muted`, counter in `barColor(theme)` — the sidebar progress bar's token.** OpenCode's own status-bar text reads as secondary; the name is ambient status, not a primary label. The counter shares `theme.text.feedback.success.base` with the sidebar's bar so both surfaces tell one story — the user's explicit ask. Both ride one `<text>` as sibling `<span>`s, the same span idiom `proposalRow` uses to color its bar.

6. **Tests colocated: `tui.render.test.tsx` gains `FooterContent` frame assertions (all delta scenarios: collapsed `add-ci 2/7`, right-aligned with left padding and no delimiters, expanded, toggle, taskless name alone, long-name truncation with the counter intact, zero proposals, no-root, cli-unavailable, name muted + counter in the sidebar bar color, live update on snapshot signal flip) and `tui.test.ts` gains unit cases for `footerParts`/`truncateName` (counter gating per ladder state; boundaries: exactly 40, one past, with and without a counter; astral chars).** A `Plugin.setup` unit test with a mocked `context.ui.slot` asserts both append registrations (`sidebar.content`, `prompt.footer`) and both `removeSlot` calls on cleanup — the slot id string is otherwise only checked by the manual checklist. Existing patterns: `testRender` against captured character frames with distinct theme tokens, per AGENTS.md. The issue's manual checklist still runs at acceptance on top.

## Risks / Trade-offs

- [40-column budget collides with the host's own footer items on very narrow terminals] → the host lays out `prompt.footer` contributions itself and clips its row; our budget only caps our own contribution. Accepted; dynamic measurement has no API.
- [Two slots from one plugin could regress the lazy-load race handled in `createSnapshotStore`] → both slots read the same store; the retry/supersede logic is unchanged and already covered by store tests.
- [`…` renders one column in most fonts but is U+2026, not a ASCII dot-dot-dot] → every current OpenCode/Quota pattern already uses triangle/box glyphs; terminal coverage equals the sidebar's own glyphs. Accepted.

## Migration Plan

Local plugin only (`.opencode/plugins/`), no data or API migration. Rollback: remove the second slot registration — the sidebar is untouched.

## Open Questions

None — grilling settled the four open decisions (proposal.md records the answers); the post-grilling format revision is recorded in Context and its mapping settled with the user.

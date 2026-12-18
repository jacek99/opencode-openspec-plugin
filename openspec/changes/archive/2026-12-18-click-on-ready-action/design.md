# Design

## Context

See proposal.md for motivation (issue #35). The surfaces this builds on, all existing:

- `tui.tsx` renders rows via `PanelContent(snapshot, collapsed, theme, onToggle)`; each row's status label is a muted `<span>`, and the panel title already has the mouse precedent (`onMouseDown={onToggle}`).
- The `sidebar.content` slot input carries the current `sessionID`.
- The TUI plugin context provides `client: OpenCodeClient` — `client.session.prompt({ sessionID, text, skills: [{ id }], delivery: "steer" | "queue" })` — and the reactive `data.session.status(sessionID): "idle" | "running"`.
- The theme's success base is already read by `barColor(theme)` for the progress bar.
- When the launched turn runs, the existing skill-mark machinery (proposal-state) overlays `Applying...`/`Verifying...`/`Archiving...` on the row — no new state code.

## Goals / Non-Goals

**Goals:**

- Click a ready status label → one session turn with the right skill and the row's change named.
- Queue-when-busy with click-spam protection.
- Headless-testable: pure payload/dedupe logic + render assertions.

**Non-Goals:**

- Keyboard path, clickable footer, toasts or other click feedback (the turn in the transcript is the feedback), router navigation on click, new state derivation.

## Decisions

**D1 — Handler wiring: a single callback prop, context stays in the slot closure.**
`PanelContent` stays pure: it gains one `onReadyAction(action, changeName)` prop (undefined-safe so existing render tests keep working), passed down to `proposalRow`. The slot render closure — where `client`, `data`, and the slot's `sessionID` already live — constructs it from a small launcher module. Alternative (threading the whole TUI context into `PanelContent`) would break the exported test surface for no gain.

**D2 — Launcher module: pure functions, no subscriptions.**
- `launchAction(state, name)` → `{ verb, skillId }`: `ready-to-apply` → (`apply`, `openspec-apply-change`); `ready-for-verification` → (`verify`, `openspec-verify-change`); `ready-to-archive` → (`archive`, `openspec-archive-change`). Non-ready states → no action (label renders without a handler).
- The click handler reads `data.session.status(sessionID)` at click time and keeps a dedupe set keyed `${verb}:${name}`. `running` → pair already in the set: no-op; otherwise add the key and send with `delivery: "queue"`. `idle` → pair in the set: no-op and delete just that key (an idle reading can precede the host's queue flush, so a keyed pair is treated as still queued; if its launch already ran, the key was stale and the next click sends); pair absent: send `client.session.prompt` without `delivery`. No global clearing and no reactive subscription: every mutation is per-click and per-key, and a stale key never costs more than one click.
- Defensive no-op when the slot's `sessionID` is missing/empty or `session.prompt` is unavailable.
- `skills: [{ id }]` without a `mention` (the type makes it optional); if the transcript renders the mention oddly, set `mention` text in apply — payload shape unchanged.

**D3 — Affordance: reuse the success token.**
Ready labels set `fg` to the same `barColor(theme)` token the bar uses; `barColor` gets renamed to `successBase` since it now has two callers. Non-ready labels keep `muted`. No underline (unverified OpenTUI style prop; recolor is proven in this file).

**D4 — Mouse event: `onMouseDown` on the status-line text element.**
OpenTUI dispatches mouse events to text elements only — `SpanProps` carries no handler property — so the handler sits on the label's `<text>` line (label and bar share the click target); the name line above stays inert. Matches the title-line toggle's existing event; no new interaction pattern introduced.

**D5 — Stale-snapshot clicks are accepted as-is.**
A label rendered ready may be stale by click time; the prompt still names the change, and the skill plus mark machinery reconcile from there. No snapshot freshness check.

## Risks / Trade-offs

- [Host older than the prompt API] → The plugin devDep pins `@opencode/plugin` 2.6.x, which CI tests against; the defensive no-op (D2) covers a host lacking `session.prompt`. Minimum host noted in the README-worthy sense: not separately documented — the devDep is the contract, as for every other API this plugin uses.
- [`delivery: "queue"` flush behavior is host-side and not headless-testable] → Accepted: unit tests stop at "payload carries `delivery: "queue"` while running"; the flush itself is host behavior, spec'd and manually verifiable.
- [Idle reading before the host flushes a queued launch] → D2 treats a still-keyed pair as queued regardless of the idle reading, so no duplicate is sent. The cost: repeating an already-completed pair can lose one click to its stale key, which the next idle click on that pair expires. Accepted — after a launch runs, the lifecycle normally moves the row to a different (action, change) pair.
- [Queue flooding via many different rows] → Bounded by visible rows; each pair queues once. Accepted.
- [Click feedback is only the turn in the session view] → If the user is elsewhere (e.g. home), the turn still starts in the slot's session, matching "current session" semantics. Accepted.

## Migration Plan

Additive: revert the plugin files and the one-line `openspec/config.yaml` context edit to roll back completely. No data, API, or CLI migrations.

# Design

## Context

Slices 1–2 already publish everything this change renders: the server part (`src/index.ts`) registers RPC `openspec` with `get()` returning the current `Snapshot` and an `updated` event pushed on every changed poll. `Snapshot` is `{kind:"ok", proposals: ProposalView[]} | {kind:"no-root"} | {kind:"cli-unavailable"}`; `ProposalView` carries `name`, `state`, `completedTasks`, `totalTasks`, `mostCurrent`. The plugin has no TUI part yet — `package.json` exports only `.` (server). Per the official plugin layout, a TUI part is a `./tui` export loaded by OpenCode's Bun-based plugin host, written as SolidJS-over-OpenTUI TSX with no build step.

Motivation for the panel's content and behavior is in proposal.md; the behavior contract is in `specs/proposal-sidebar/spec.md`.

## Goals / Non-Goals

**Goals:**

- One new TUI part (`src/tui.tsx`) that renders the snapshot in the host sidebar and toggles between expanded and collapsed.
- Materialize the UI-slot store promised by the slice-2 decisions: subscribe to `updated` at setup, then call `get()` — retried until it resolves — without letting a stale result overwrite a newer event.
- Wire `package.json` for TUI discovery: `./tui` export + TUI peer dependencies.

**Non-Goals:**

- Status-bar footer (slice 4), overview page (slice 5), README/screenshot polish (slice 6).
- Keybinds or slash aliases; persisted collapse state; controlling the host sidebar's own visibility (host state, not plugin API — quota-plugin precedent).
- Any write/archive action (read-only plugin).
- Renderer/component test harness: the snapshot store and pure formatting helpers get focused unit tests; the remaining renderer is a thin map over already-tested state covered by the MVP manual checklist.

## Decisions

1. **One new file, additive export; server part untouched except the cwd pin (Decision 8) and the Standard Schema transport (Decision 9).** `src/tui.tsx` + `"./tui": "./src/tui.tsx"` in `package.json` exports + peerDeps `solid-js`, `@opentui/core`, `@opentui/solid` (the official example's set). `cli.ts`, `runner.ts`, `index.ts` change only for the cwd pin (Decision 8); `state.ts` and `rpc.ts` change only for the Standard Schema validators (Decision 9); `poller.ts` is untouched.
   *Alt rejected:* splitting store/rows/components into several files — at this size the official example keeps one TUI module; split when slices 4–5 add real mass.

2. **Store = one SolidJS signal in `tui.tsx`.** `createSignal<Snapshot | null>(null)`; setup subscribes to `updated` first, then calls `context.client.rpc(openspecRpc).get({}, { location: context.location })`, rescheduling it every 2 s while it rejects. The location ref must ride along: RPC dispatch is project-scoped, and without it the daemon resolves the call under its own cwd and the RPC reads as unavailable forever. If an event arrives while a `get()` is pending, the event snapshot is kept and the call's result is discarded; otherwise the result initializes the signal. A rejection is expected on the first request after a daemon start: the host lazily loads project plugins and can dispatch that request before registration lands (`rpc.unavailable`), and a stable snapshot emits no events — so without a retry one rejection would leave the panel empty forever. Cleanup unsubscribes and stops the retry chain. *Alt rejected:* `get()` before subscribing (can miss the only update); one-shot `get()` (a single cold-start rejection is fatal); re-polling from the TUI (would double CLI spawns); omitting the location ref (dispatch resolves to the daemon's cwd — observed live).

3. **Panel via `context.ui.slot({ append: "sidebar.content", render })`.** The render callback maps the snapshot to rows inside a SolidJS `<Show>`; host sidebar visibility stays host-managed.

4. **Collapse = one signal, one command.** `createSignal(false)` (expanded default); `context.keymap.layer` registers `OpenSpec: Toggle Sidebar` (palette, no `bind`, no `slash`) flipping it. Session-only by construction — nothing persists the signal. *Alt rejected:* `context.storage` persistence — the MVP default is session-only.

5. **Rendering is a pure map from `Snapshot` × collapsed to lines.** A quota-style title line leads the panel whenever OpenSpec data shows: `▼ OpenSpec` expanded / `▶ OpenSpec` collapsed, click-to-toggle, matching opencode-quota's sidebar title. Expanded under it: one two-line row per proposal — line 1: `▸ ` marker (most-current only) + full name; line 2: state label, then the colored bar with its `X/Y` count when tasks exist; `No active proposals` row when proposals is empty. Collapsed under it: one `<State> <name>` detail line for the most-current proposal (user's example `Apply sidebar-panel-proposals-list` — no count), title alone when there are none. `cli-unavailable`: title + the MVP error row. `no-root` renders nothing in either state.

6. **Micro-constants** (settled here, vetoable at review; not worth grilling rounds):
   - Title: `▼ OpenSpec` / `▶ OpenSpec` — opencode-quota's exact disclosure triangles (U+25BC/U+25B6), clickable via `onMouseDown`; the palette command remains the keyboard path (user-directed during apply).
   - Rows are two lines: line 1 is the full proposal name (with `▸` on the most-current); line 2 is the state label, then the bar with its `X/Y` count when tasks exist. Full names replace the earlier 14-character truncation budget (user-directed during apply; the host clips overflow).
   - Labels: `explore→Explore`, `propose→Propose`, `apply→Apply`, `ready-to-archive→Ready to archive` (grilled decision #2).
   - Bar: `▕` + up to 10 `█`/`░` cells (filled = `round(completed/total × 10)`) + `▏`, then the `X/Y` count; not rendered when `totalTasks === 0`. Colored with the theme's success base — opencode-quota's regular-status update color (their good-level bar), read from the live theme so it follows theme and light/dark switches; the state label line carries state, the bar color does not (user-directed during apply; supersedes the earlier yellow-Apply/green-Ready literals).

7. **Bar-color verification is settled by coding, not a design risk.** The OpenTUI style-prop spelling used is `<span style={{ fg }}>` (SpanProps types `style` as empty; the reconciler applies `style.fg` to the text node), plus `wrapMode="none"` on texts; verified against the installed `@opentui/solid` types and reconciler during coding.

8. **CLI data spawns are pinned to `ctx.location.directory`.** The OpenCode service daemon runs with cwd `$HOME`; an unpinned `openspec list --json` there returns the no-root envelope and the panel silently renders nothing. `index.ts` wires `fetch: () => openspecRunner({ cwd: ctx.location.directory })`; `openspecRunner` forwards `{cwd}` to both exec calls; `spawnCli` passes it to `Bun.spawn`. The `--version` probe stays unpinned (cwd-independent); the location is read at plugin setup because the RPC handler context carries no directory. *Alt rejected:* relying on the daemon's cwd (wrong by construction); moving the read into the RPC handler (no location available there).

9. **RPC contract = Standard Schema validators (host JSON-schema conversion strips fields).** `rpc.ts` declares `get.output` and `events.updated.schema` as `~standard` validators backed by the shared `isSnapshot` guard exported from `state.ts` (kind ∈ {ok, no-root, cli-unavailable}; ok ⇒ `proposals` is an array; no item-level re-validation — the server is the producer). The host's adapter runs `~standard.validate` directly and passes the value through untouched on both server and client; with JSON-schema literals it converted via its JSON-schema→Effect path and re-serialized — proposals items lost `lastModified`, keys sorted — and the TUI-side union fallback then stripped the payload to `{kind:"ok"}` (crash at `snapshot.proposals.length`). Verified on the wire: marker value and real handler both return the full snapshot with insertion order. The TUI store reuses the same `isSnapshot` as the final net; malformed payloads are dropped (and captured to a diagnostic file while debugging). *Alt rejected:* JSON-schema literals (observed stripping); dropping `lastModified` from required (symptom-only); flattening `anyOf` (doesn't address item-level stripping).

## Risks / Trade-offs

- [Long proposal names exceed narrow sidebars] → full titles render and the host clips; no truncation budget anymore (user-directed during apply). Revisit at slice-6 polish only if clipping looks bad.
- [OpenTUI style-prop spelling differs from research notes] → implementation verifies against installed types (`@opentui/solid` ships its own `.d.ts`); official example is the fallback reference.
- [TUI peerDeps add install weight] → they match the host's own TUI stack; the official plugin example declares exactly these.

## Migration Plan

Additive: new file + export entry + peerDeps, plus the cwd option threaded through the spawn chain and the Standard Schema transport in `rpc.ts`/`state.ts`. Rollback = remove the `./tui` export and `src/tui.tsx`, drop the cwd option, and restore the JSON-literal schemas; `poller.ts` is unaffected. `bunfig.toml` (hoisted install linker, proposal Decision 12) rolls back by deletion. No data or config migrations.

## Open Questions

None. (The slice-4 footer's trigger condition is flagged in proposal.md as that slice's question, not this one's.)

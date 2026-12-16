# Proposal

## Why

MVP slice 3 (issue #13): the plugin can fetch proposals (slice 1) and derive and publish per-proposal state (slice 2), but none of it is visible in OpenCode yet. This change surfaces the snapshot as a persistent sidebar panel — the PRD's core capability: list active proposals with state and progress, mark the most-current one, and let the panel collapse out of the way.

## What Changes

- New TUI part for the plugin: `src/tui.tsx` exported as `./tui` (first TUI surface; consumed via `context.client.rpc` — subscribe to `updated` at setup, then call `get()` carrying the plugin context's `location` ref (Decision 13), retried until it resolves since the host's lazy plugin load can race the first request; an update received meanwhile wins over its result).
- Persistent sidebar panel via `context.ui.slot({ append: "sidebar.content" })`.
- A quota-style title bar tops the panel — `▼ OpenSpec` expanded, `▶ OpenSpec` collapsed, click toggles — superseding the grilled "no panel header row".
- Under the title (expanded): one two-line row per active proposal — line 1: full name with `▸` only on the most-current; line 2: state label `Explore / Propose / Apply / Ready to archive`, then the `X/Y` progress bar when tasks exist, colored with the theme's success base (opencode-quota's regular-status color, live-read so it follows theme switches), hidden when there are no tasks.
- Collapse/expand: palette command `OpenSpec: Toggle Sidebar` plus the clickable title, plugin-owned session-only state, starting expanded. Collapsed renders the title plus one `<State> <name>` detail line for the newest proposal.
- Empty and error surfaces per the MVP table: no proposals → `No active proposals` row; CLI unavailable → `openspec CLI unavailable (requires >= 1.11.0 < 3)` row; no openspec root → the panel renders nothing.
- Read-only UI: rows take no actions; no write or archive from the panel.
- CLI spawn cwd fix (user-approved scope addition during apply): every `openspec` CLI data call is pinned to `ctx.location.directory` — the OpenCode service daemon runs with cwd `$HOME`, so unpinned spawns made the snapshot report `no-root` in the TUI runtime.

## Capabilities

### New Capabilities

- `proposal-sidebar`: the persistent sidebar panel listing active proposals — title bar, row rendering, collapsed detail line, toggle command, and empty/error surfaces.

### Modified Capabilities

None. The panel consumes the existing `proposal-state` snapshot contract unchanged.

## Impact

- Code: new `.opencode/plugins/openspec/src/tui.tsx` (title bar + rows + collapsed detail + snapshot store; both parts carry the plugin id `opencode-openspec`) and package.json gains the `./tui` export. Server-side changes are limited to the CLI cwd pin (Decisions, item 7): `cli.ts` `spawnCli` gains `{cwd}`, `runner.ts` forwards it, `index.ts` passes `ctx.location.directory`; and the RPC transport (item 9): `rpc.ts` schemas become Standard Schema validators, `state.ts` gains the shared `isSnapshot` guard; `poller.ts` is untouched.
- Dependencies: TUI peerDeps added per the official plugin example — `solid-js`, `@opentui/core`, `@opentui/solid`.
- Install constraint: `bunfig.toml` pins Bun's install linker to `hoisted` (item 12) — the host's embedded plugin resolver cannot resolve through the default isolated linker's symlink farm; a local `bun install` must stay hoisted for the plugin to load at all.
- Tests: focused `bun test` coverage for snapshot initialization and pure formatting helpers, plus the MVP manual checklist; state logic is already unit-tested in slice 2.
- Hand-off to slice 4 (status-bar fallback): the collapsed sidebar already shows a title bar plus a newest-proposal detail line, so slice 4's "footer appears when collapsed" trigger must be revisited at its own grilling to avoid double display.

## Decisions (from grilling)

1. **Row layout**: one line per proposal — `▸ <name> <State> <X/Y bar>`; marker only on the most-current; name truncates with `…`; no panel header row. *Alt rejected:* two-line rows (double panel height, proposals fall off-screen sooner).
2. **State labels**: full MVP wording — `Explore / Propose / Apply / Ready to archive`. *Alt rejected:* compact `Ready` or `Done`.
3. **Collapsed rendering**: one summary line. *Alt rejected:* render nothing (an always-visible anchor was wanted).
4. **Summary line content**: the newest proposal — `OpenSpec ▸ <name> <X/Y>`, same shape as the future slice-4 footer; duplication with the footer accepted. Omit the count when the newest proposal has no tasks. Zero active proposals → no line (no newest; mirrors footer semantics). Collapsed + CLI error keeps the error row; collapsed + no-root renders nothing. *Alt rejected:* count-only (`OpenSpec: 3 active`) and count+newest.
5. **Initial state**: expanded at load; collapse signal is session-only. *Alt rejected:* collapsed at load.
6. **Command surface**: palette-only `OpenSpec: Toggle Sidebar`; no keybind, no slash alias. *Alt rejected:* slash alias `/openspec-sidebar` (crowds slice 5's `/openspec` namespace).
7. **Scope addition (user-approved during apply, not a grilling answer)**: pin CLI data spawns to the project directory. The OpenCode service daemon runs with cwd `$HOME`; unpinned `openspec list` there reported `no-root`, so the panel would render nothing in the real TUI runtime. *Alt rejected:* relying on the daemon's cwd (wrong by construction); reading the directory inside the RPC handler (its context carries none).
8. **Scope addition (user-approved during apply, not a grilling answer)**: retry the initial `get()` until it resolves. The host lazily loads project plugins on the first request and can dispatch it before the plugin registers (`rpc.unavailable`); with a stable snapshot emitting no events, a one-shot `get()` left the panel empty forever. *Alt rejected:* one-shot `get()` plus a manual TUI restart (fails on every cold start); TUI-side polling (duplicates CLI spawns).
9. **Scope addition (user-approved during apply, not a grilling answer)**: RPC contract uses Standard Schema validators, not JSON-schema literals. The host's JSON-schema→Effect conversion re-serialized handler results — proposals items lost `lastModified` and keys came out sorted — and the TUI-side union fallback then stripped the payload to `{kind:"ok"}`, crashing the render at `snapshot.proposals.length`. With `~standard` validators the host runs our validate and passes values through untouched on both server and client; verified on the wire (full snapshot, insertion order). *Alt rejected:* keeping JSON-literal schemas (host converter strips fields — observed); dropping `lastModified` from required (symptom-only, slice 5 displays it); flattening `anyOf` (unproven experiment, doesn't address item-level stripping).
10. **User-directed during apply (not a grilling answer)**: two-line rows and quota colors. Each proposal row is two lines — line 1: full proposal name (with `▸` only on the most-current); line 2: state label, then the progress bar with its `X/Y` count when tasks exist — replacing the grilled one-line row and 14-character truncation; the bar is colored with the theme's success base, opencode-quota's regular-status update color, read live so it follows theme switches. *Alt rejected:* one-line row with truncation (superseded by user instruction); three-line rows (superseded by a later user instruction); literal yellow/green colors (not theme-following); warning base while applying (user corrected it to success base).
11. **User-directed during apply (not a grilling answer)**: quota-style title bar. A title line — `▼ OpenSpec` expanded / `▶ OpenSpec` collapsed, click toggles — tops the panel. Collapsed shows one detail line `<State> <name>` (user's example `Apply sidebar-panel-proposals-list`, no count); the earlier `OpenSpec ▸ <name> <X/Y>` collapsed summary is superseded. *Alt rejected:* keeping the collapsed summary line (superseded by this instruction); a title on `no-root` (violates render-nothing); a non-clickable title (opencode-quota's title is the click affordance).
12. **Scope addition during apply (bug fix within the spec'd behavior, applied without a grilling round)**: pin Bun's install linker to `hoisted` via `bunfig.toml`. The host's embedded plugin runtime does not virtualize bare imports for second-level modules (e.g. `src/rpc.ts` importing `@opencode/schema/rpc`), so the plugin needs its local `node_modules` — and the default `isolated` linker's symlink farm is invisible to the embedded resolver (CLI Bun resolves it fine, masking the failure in `bun test`). *Alt rejected:* the isolated linker (host load fails with `Cannot find package '@opencode/schema'`); no local install (second-level bare imports unresolved).
13. **Scope addition during apply (bug fix within the spec'd behavior, applied without a grilling round)**: the TUI store's `get()` carries the plugin context's `location` ref. The host's client library injects nothing per call; RPC dispatch is project-scoped, and without the ref the daemon resolves the call under its own cwd — `rpc.unavailable` forever, an empty panel. *Alt rejected:* relying on client auto-injection (none exists); a request header (the client sends the project as a query param).

Micro-visual constants (bar glyph style and width, color tokens, spacing) are settled in design.md, where they can be vetoed at review.

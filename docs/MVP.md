# OpenCode OpenSpec Plugin — MVP Execution Plan

Status: **draft for acceptance**. Source requirements: [docs/PRD.md](PRD.md).
Wayfinder map: [issue #1](https://github.com/jacek99/opencode-openspec-plugin/issues/1). CLI contract
research: [research/openspec-cli-2.0.0-contracts.md](https://github.com/jacek99/opencode-openspec-plugin/blob/research/verify-openspec-cli/research/openspec-cli-2.0.0-contracts.md)
(branch `research/verify-openspec-cli`) and [research/opencode-plugin-api.md](../research/opencode-plugin-api.md).

## Goal

An OpenCode TUI plugin that surfaces OpenSpec proposals natively:

1. List active (non-archived) proposals in a sidebar panel.
2. Mark the most-current proposal (newest modified).
3. Show each proposal's state: **Explore / Propose / Ready to apply**.
4. Show an X/Y progress bar per proposal — yellow while in progress, green when complete/ready to archive.
5. When the sidebar is collapsed/closed, show the most recent proposal in the status bar (space permitting).
6. The sidebar panel is collapsible (like the OpenCode Quota plugin).

## Settled decisions (from the map)

- **Data source**: shell out to the `openspec` CLI JSON — `openspec list --json` + `openspec status --all --json`, joined per change on `name` ↔ `changeName`. No file parsing.
- **State model**: artifact readiness mirrored onto the PRD states (below). The PRD's "Propose = all 4 files" is dropped: `design.md` is optional in OpenSpec, and the 2.0.0 CLI's `isComplete`/planning signals count it (spec-driven default schema) — so we do **not** use those booleans at all; we derive from `artifacts[].status` + task status.
- **Refresh**: poll every 10 s (single named constant, `POLL_INTERVAL_MS`). OpenCode has no file-content events; polling is the official pattern.
- **Scope**: all 6 capabilities above; local install only (`.opencode/plugins/`); npm publish deferred. Read-only plugin — no write/archive actions from the UI.
- **Stack**: TypeScript, `@opencode/plugin` + `@opencode/plugin/tui` (SolidJS + OpenTUI), targeting OpenCode v2.5.x. Tests: `bun test` over fixture CLI JSON (Bun is the plugin host runtime; install if absent).

## Data & state model

Per active change, joined from the two CLI calls:

| Field | Source |
| --- | --- |
| `name` | `list.changes[].name` |
| `lastModified` | `list.changes[].lastModified` — max file mtime in the change dir (verified); no extra scanning |
| `completedTasks / totalTasks` | `list.changes[].completedTasks / totalTasks` |
| `taskStatus` | `list.changes[].status` ∈ `no-tasks \| in-progress \| complete` |
| `artifacts` | `status.changes[].artifacts[].{id, status}` ∈ `done \| ready \| blocked` (file existence) |

**State ladder** (first match wins; `design` is deliberately ignored):

```
Ready to archive  taskStatus == "complete"
Ready to apply    taskStatus == "in-progress"
Propose           taskStatus == "no-tasks" AND artifacts proposal+specs+tasks all "done"
Explore           anything else
```

- **Applying upgrade**: `Ready to apply` upgrades to **Applying...** while a live apply mark is bound to the change — set when the `openspec-apply-change` skill activates in the project directory, and bound by that session's first openspec command carrying `--change <name>` (only the bound change upgrades, regardless of task counts). The mark is live while its session has an execution open, or within **10 minutes** of its last activity; a later execution in the same session re-arms it. Marks live in durable plugin storage keyed `marks:<directory>`, written through on every mutation, so they survive the host's mid-session plugin reload and reappear in the first post-reload snapshot — a reload no longer flips an in-flight apply back to a clickable `Ready to apply`. Entries already past their 10-minute window at restore are discarded (a restart never re-arms an ancient apply); archive marks and open executions remain memory-only. An interrupted apply rests at `Ready to apply`. When the bound change's tasks complete while the apply mark is still live, the row reads **Ready to verify** — a handoff hint only: once the apply session goes quiet, the row rests at the durable `Ready to archive` (files alone cannot record that verification happened, so the ladder has no resting verify rung).

- **Most-current marker** = first entry of `list --json` (the CLI sorts most-recent-first by `lastModified`). Used for the sidebar marker and the status-bar fallback.
- **Progress bar** = `completedTasks/totalTasks`; yellow when `in-progress`, green when `complete`; hidden when `totalTasks == 0`.
- Edge cases: zero-checkbox `tasks.md` → `no-tasks` + artifact `done` → **Propose**; tasks checked while specs incomplete (out-of-flow edit) → task status wins → **Ready to apply**; partially-ready artifacts → **Explore**.

**Error surface** (verified on 2.0.0):

| Case | Detection | UI behavior |
| --- | --- | --- |
| No `openspec/` root | `list --json` exit 1, JSON envelope `status[].code == "no_openspec_root"` (`status --all --json` never errors — probe with `list`) | render nothing: no sidebar content, no footer |
| CLI missing / crashes / malformed JSON | spawn failure or JSON-parse failure guard | sidebar error row: `openspec CLI unavailable (requires >= 1.11.0 < 3)`; footer hidden |
| No active changes | both calls fine, `changes: []` | sidebar: `No active proposals` |

Minimum supported CLI: **openspec >= 1.11.0, < 3** (1.11.0 added `status --all`; contracts verified at 1.11.0, 1.17.0 and 2.x — see the two research docs).

## Implementation slices

Each slice is one agent session and becomes one GitHub issue linking this document. Linear order 1 → 2 → {3, 4 in any order} → 6. (Slice 5 — overview page — was dropped: [issue #10](https://github.com/jacek99/opencode-openspec-plugin/issues/10) closed as wontdo.)

### 1. Plugin scaffold and openspec CLI data layer

Issue: [#12](https://github.com/jacek99/opencode-openspec-plugin/issues/12).

**Scope**: repo scaffold (package.json, tsconfig, entry via `Plugin.define`), local install under `.opencode/plugins/`; `openspecRunner` that spawns both CLI calls (Bun.spawn), joins on `name` ↔ `changeName`, and normalizes into a typed `Proposal[]` model; error-envelope handling per the table above; `bun test` setup with fixture JSON captured from the research doc.

**Acceptance**: unit tests green over fixtures (multi-change, empty, no-root, malformed); plugin loads in OpenCode at an openspec root without errors; README quickstart (local install + `openspec >= 1.11.0 < 3` requirement).

**Tests**: `bun test` unit over fixture JSON; no UI yet.

### 2. State model and polling core

Issue: [#11](https://github.com/jacek99/opencode-openspec-plugin/issues/11).

**Scope**: `deriveState()` implementing the ladder + most-current index; a 10 s poller (`POLL_INTERVAL_MS`) with a dirty-check (skip notify when CLI output unchanged) feeding a tiny store that UI slots subscribe to.

**Acceptance**: edge-matrix unit tests green (every row of the ladder plus the three edge cases above); poller notifies once per actual change in a faked-clock test.

**Tests**: `bun test` unit matrix.

### 3. Sidebar panel: proposals list

Issue: [#13](https://github.com/jacek99/opencode-openspec-plugin/issues/13).

**Scope**: persistent sidebar via `context.ui.slot({ append: "sidebar.content" })`; rows: most-current marker (`▸`) + name, state label, colored X/Y bar; collapse/expand toggle (command `OpenSpec: Toggle Sidebar`, plugin-owned state, session-only); empty state row.

**Acceptance**: manual checklist — at a scratch openspec root, rows match `openspec list`; marker on newest; colors per ladder; toggle collapses/expands; empty state with no changes.

**Tests**: manual checklist (renderer is thin; state logic already unit-tested).

### 4. Status-bar fallback

Issue: [#9](https://github.com/jacek99/opencode-openspec-plugin/issues/9).

**Scope**: `home.footer.status` slot showing the most-current proposal — `openspec ▸ <name> <X/Y>` — only when the sidebar is collapsed/closed, truncated to available width (~40 cols + ellipsis); hidden for no-root or CLI-error.

**Acceptance**: manual checklist — footer appears exactly when sidebar is collapsed at an openspec root, correct proposal, truncates cleanly on narrow terminals, absent otherwise.

**Tests**: manual checklist.

### 6. Polish, config, and final verification

Issue: [#8](https://github.com/jacek99/opencode-openspec-plugin/issues/8).

**Scope**: extract `POLL_INTERVAL_MS` (and footer width) as named constants; README completed (features, install, requirements, screenshots if cheap); full end-to-end manual pass over all 6 capabilities; edge pass (non-openspec project, CLI unavailable).

**Acceptance**: all 6 capabilities demonstrably work in one session at a scratch openspec root; edge cases render nothing/error row per the table.

**Tests**: full manual checklist.

## Out of scope

npm publish; OpenCode V1 plugin API; openspec CLI < 1.11.0 or >= 3; any write or archive action from the UI (plugin is read-only; `openspec archive` stays on the CLI); file-watchers (polling is the sanctioned pattern); upstream contributions; the overview page (dropped: [issue #10](https://github.com/jacek99/opencode-openspec-plugin/issues/10) closed as wontdo).

## Open details (defaults chosen — confirm at acceptance)

- No-root projects render nothing (no sidebar content, no footer) rather than an "not initialized" row.
- Collapse state is session-only (not persisted across restarts).
- Footer format `openspec ▸ <name> <X/Y>`, truncated at ~40 columns.
- No default keybinds (palette/slash only) to avoid conflicts.

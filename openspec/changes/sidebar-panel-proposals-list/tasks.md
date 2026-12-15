# Tasks

## 1. TUI part wiring

- [x] 1.1 Add the `"./tui": "./src/tui.tsx"` export and TUI peerDependencies (`solid-js`, `@opentui/core`, `@opentui/solid`) to `.opencode/plugins/openspec/package.json`; verify `bun install` resolves and `bun test` stays green.
- [ ] 1.2 Create `src/tui.tsx`: plugin entry with a snapshot signal fed by `context.client.rpc(openspecRpc)` — subscribe to `updated` at setup, then call `get()` once, ignoring its result if an update arrived while pending; unsubscribe on cleanup — and `context.ui.slot({ append: "sidebar.content", render })` drawing from the signal; add a mocked-RPC `bun test` for the pending-get/update race and verify the panel container appears in OpenCode's sidebar at an openspec root with no console errors.
- [ ] 1.3 Register the palette command `OpenSpec: Toggle Sidebar` via `context.keymap.layer` (palette only — no bind, no slash) flipping a collapse signal that defaults to expanded; verify the command shows in the palette and toggling switches the panel.
- [x] 1.4 Pin CLI data spawns to the requesting project: `index.ts` passes `ctx.location.directory` into the poller's fetch → `openspecRunner({ exec, cwd })` → `spawnCli` options (the service daemon runs with cwd `$HOME`, so unpinned spawns reported `no-root`); add a runner unit test asserting both spawns receive the cwd; verify a serve run with cwd `$HOME` + the project directory header returns `kind: "ok"`.
- [x] 1.5 Retry the initial `get()` until it resolves (2 s backoff; an `updated` event or cleanup stops the chain): the daemon can dispatch the first RPC before the lazily-loaded plugin registers (`rpc.unavailable`) and a stable snapshot emits no events, so a one-shot `get()` left the panel empty forever; unit tests cover reject-then-resolve and cleanup stopping the chain.
- [x] 1.6 Replace the RPC JSON-schema literals with Standard Schema validators (`get.output` + `events.updated.schema`, backed by a shared `isSnapshot` exported from `state.ts` and reused by the TUI store): the host's JSON-schema→Effect conversion re-serialized results and dropped `lastModified` (keys sorted), and the TUI-side union fallback stripped the payload to `{kind:"ok"}` — the crash at `snapshot.proposals.length`; add `rpc.test.ts` validator unit tests; verify the daemon wire returns the full snapshot (`lastModified`, insertion order).

## 2. Rendering

- [x] 2.1 Implement the pure formatting helpers — label map (`Explore / Propose / Apply / Ready to archive`), name truncation to 14 characters total with `…`, bar string (`X/Y` count, up to 10 `█`/`░` cells, hidden when `totalTasks === 0`) with its yellow/green color mapping, and the collapsed summary line — with `bun test` unit tests covering truncation at and past the budget, bar fill rounding, and collapsed summaries with and without tasks; verify `bun test` green.
- [ ] 2.2 Render expanded rows from the snapshot: two-line rows — full title on the first line, state label then bar with `X/Y` count on the second when tasks exist — with the `▸` marker only on the most-current row, plus the `No active proposals` empty row and the `openspec CLI unavailable (requires >= 1.11.0 < 3)` error row; verify rows match `openspec list` at a scratch openspec root.
- [ ] 2.3 Render the collapsed `OpenSpec ▸ <name> <X/Y>` summary line (omit the count when the newest proposal has no tasks, render nothing when there are zero active proposals, and keep the error row when CLI-unavailable) and render nothing for `no-root` in both collapse states; verify every snapshot-kind × collapse-state combination against the spec scenarios.

## 3. Manual acceptance (MVP slice-3 checklist)

- [ ] 3.1 Full manual pass at a scratch openspec root covering the MVP checklist — rows match `openspec list`, marker on the newest proposal, yellow/green bars per the ladder, toggle collapses/expands, `No active proposals` empty state — plus the edge passes (non-openspec project renders nothing, CLI-unavailable shows the error row); record the checklist results in the PR description.

## 4. Review gates

- [ ] 4.1 Review the finished code via the ponytail-review skill and fix every issue it raises; verify no findings remain open.
- [ ] 4.2 Review the finished code via the caveman-review skill and fix every issue it raises; verify no findings remain open.

## Workflow follow-up

- Archive the change after both review gates pass and the manual checklist is recorded; verify the archived result.

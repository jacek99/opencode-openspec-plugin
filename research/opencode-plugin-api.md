# Research: OpenCode plugin API + OpenSpec conventions (for OpenSpec status plugin)

Date: 2026-12-13. Host in this repo: `opencode v2.5.1` (verified locally via `opencode --version`).
All OpenCode facts below target **V2 docs** (https://opencode.ai/docs/), per the `opencode` skill's version
policy. V1 (`@opencode-ai/plugin@1.18.35`, tag `53d1eabb61e21162157817bf677da0a4ad3332e3`) is documented
in the local skill `.agents/skills/opencode-plugin-creator/` and noted where it differs.

---

## 1. OpenCode plugin API (V2) — extension points

A plugin is ONE npm package with up to four parts, each an export
(https://opencode.ai/docs/build/plugins):

| Part | Export | Import | Runs in |
|---|---|---|---|
| Server | `.` or `./server` | `@opencode/plugin` | OpenCode server |
| TUI | `./tui` (e.g. `src/tui.tsx`) | `@opencode/plugin/tui` | terminal UI |
| GUI | `./gui-experimental` | `@opencode/plugin/gui` | Desktop app |
| RPC | `./rpc` | `@opencode/plugin/rpc` | typed contract server↔TUI↔clients |

### Server part (https://opencode.ai/docs/build/plugins/server)

```ts
import { Plugin } from "@opencode/plugin"
export default Plugin.define({
  id: "example",
  async setup(ctx) {
    // ctx: app, location, options, storage, client, event, rpc, tool, command, agent, model, provider, session, shell, integration, websearch
    return () => { /* cleanup on unload */ }
  },
})
```

Registrations (all `await ctx.<domain>.transform((editor) => ...)` returning a `Registration` with `.dispose()`):
- **Tools** (model-callable): `ctx.tool.transform((editor) => { editor.namespace({...}); editor.add({ name, description, input /* JSON Schema or Standard Schema */, options: { namespace, codemode }, execute: async (input, context) => ({ content }) }) })`; `ctx.tool.reload()`. Promise executors get `context.signal`.
- **Slash/palette commands** (server-registered, run in a session): `ctx.command.transform((editor) => editor.add({ name, description?, execute: async ({ sessionID, prompt, delivery }) => {...} }))`.
- **Agents**: `ctx.agent.transform((editor) => editor.update("id", (agent) => {...}))`, `editor.default("build")`.
- **Providers/models**: `ctx.provider.transform`, `ctx.model.transform`.
- **Event stream**: `ctx.event.subscribe({ types: ["config.updated"], signal })` — async iterable of typed `OpenCodeEvent`s.
- **RPC**: `ctx.rpc.register(Contract, { method: async (input, context) => ... })` + `registration.events.emit("updated", data)`.
- **Durable storage**: `ctx.storage.set/get/remove/scan`.
- **Runtime hooks**: `ctx.tool.hook("execute.before" | "execute.after", cb)`, `ctx.session.hook("prompt" | "context" | "compaction" | "generate" | "title" | "fork", cb)`, `ctx.shell.hook("create.before", cb)`. Each returns a `Registration`.
- Logging: V2 docs examples use `console.log` (goes to server log); V1 had `client.app.log(...})`. A dedicated V2 logging API: UNKNOWN.

### TUI part (https://opencode.ai/docs/build/plugins/cli) — the UI answer

```tsx
// src/tui.tsx
import { Plugin } from "@opencode/plugin/tui"
export default Plugin.define({
  id: "acme.cli",
  setup(context) {
    // context: options, app, location, client, data, theme, renderer, ui, keymap, markdown, storage, attention
    return () => { /* cleanup */ }
  },
})
```
TSX with **SolidJS** reactivity (`usePlugin()`, `Show`, signals) on **OpenTUI** renderables (`<text>`, `<box>`, `<markdown>`).

**Persistent sidebar panel: YES.** `context.ui.slot({ append: "sidebar.content", render: (props) => <JSX/> })`.
Full slot list (exact names): `app`, `home.footer`, `home.footer.status`, `prompt.footer`, `prompt.footer.status`, `prompt.footer.file`, `session.composer.top`, `sidebar.content`, `sidebar.footer`, `session.panel`.
Placements: `prepend | append | before | after | replace`.

- `sidebar.content` / `sidebar.footer` — plugin JSX inside the built-in sidebar. Best fit for a repo-level OpenSpec panel.
- `session.panel` — host-managed side panel: contributions register via slot with `render: (panel) => <Show when={panel.name === "acme.review"}>`; opened via `context.ui.panel.open("acme.review", { presentation: "fullscreen" })` or a command; panel props are reactive `name, sessionID, width, presentation, focused` + actions `focus/close/toggleFullscreen`. **Opening outside a session returns `false`** (per-session only). Host owns sizing/focus; host keeps narrow terminals full-screen.
- **Status bar item: YES** — `context.ui.slot({ append: "home.footer.status", render: () => <text>SYNCED</text> })`. "Status contributions appear after OpenCode's health indicators and before the version." `replace: "home.footer"` replaces the whole footer row (avoid).
- **Commands (palette/slash/keybind): YES** — `context.keymap.layer(() => ({ mode: "global", priority: 10, commands: [{ id, title, group, bind, palette: true, slash: { name, aliases, arguments }, enabled, run }] }))`. Removed when plugin disabled/reloaded or owning component disposed.
- **Full-page routes: YES** — `context.ui.router.register({ name, render: ({ data }) => <JSX/> })`; open via `context.ui.router.navigate({ type: "plugin", name, data })`.
- Dialogs (`context.ui.dialog.alert/confirm/prompt/select/show`), toasts (`context.ui.toast.show`), markdown code-block/inline-math renderers, `context.storage.store/memory`, `context.attention.notify` (system notification/sound).
- `context.markdown.registerCodeBlockRenderer("lang", cb)` — custom fenced-code rendering inside chat markdown.

### What is NOT possible
- No arbitrary host chrome takeover: "Host renderables are not part of the plugin API. Their structure and styles can change in any release."
- No V1-style chat-message-only UI limitation anymore: sidebar, footer/status, panels, routes, dialogs, toasts all exist. (V1 `@opencode-ai/plugin` had NO TUI plugin API beyond `@opencode-ai/plugin/tui` types at 1.18.35 — see skill `references/hooks.md`; V2 is the target.)

### RPC (server↔TUI communication) (https://opencode.ai/docs/build/plugins/rpc)
`Rpc.define({ id, methods: {...}, events: {...} })` (JSON Schema or Standard Schema: Zod/Valibot/ArkType).
Server implements with `ctx.rpc.register(Contract, handlers)` and emits `registration.events.emit("updated", {...})`.
TUI calls via `context.client.rpc(Contract)`; subscribes `acme.events.on("updated", cb)` / `events.subscribe("updated")`.
This is the sanctioned path for a server-side OpenSpec watcher to push state into the TUI panel.

---

## 2. How the "Quota" panel works

**Not built into OpenCode.** It is third-party plugins using the V2 TUI plugin API:

- **@slkiser/opencode-quota@6.3.1** (npm, MIT; https://github.com/slkiser/opencode-quota). peerDependencies `@opencode/plugin >=2.0.28`. Built with vite-plus + vite-plugin-solid + babel-preset-solid; exports `.`/`./server` → `dist/index.js`, `./tui` → `dist/tui.js`, `./gui-experimental` → `dist/gui-experimental.cjs`. TUI surfaces: "a `/quota` window, a sidebar panel, a status line and toasts." Modes: `sidebar` (Quota panel in the sidebar) and `collapsed` ("Sidebar panel folded to one line per provider"). In TUI the status line hides while the sidebar shows quota unless `statusLine.withSidebar` is on. Commands like `/quota`, `/quota_usage 30d`, `/quota_settings`, `/quota_status`.
- **opencode-usage-monitor@3.1.0** (Mark1708; https://github.com/Mark1708/opencode-usage-monitor). "OpenCode v2 TUI sidebar plugin." Renders inside the TUI sidebar; "Supports two-level collapse/expand behavior: the full panel and per-provider detail views" — click the main usage header to collapse/expand the full panel, click provider rows to toggle details. Config: `ui.panel_initial_state: "expanded"|"collapsed"`, `refresh.mode: "automatic"`, `refresh.interval_ms: 300000` (polls), keybind `<leader>q` for `/usage-refresh`. TUI build: `bun build src/tui.ts --outfile dist/tui.js --target bun --format esm --external @opencode/plugin`.

**Conclusion for the PRD:** "collapsible" is plugin-owned UI state (SolidJS signal + config default), not a host API. The host sidebar itself has its own visibility; `session.panel` additionally offers `toggleFullscreen`.

---

## 3. Plugin loading & dev workflow

(https://opencode.ai/docs/plugins and https://opencode.ai/docs/build/plugins)

- Config field in `opencode.json(c)`: **`plugins`** (V2; V1 used `plugin`):
  ```jsonc
  { "plugins": [
      "opencode-acme-plugin",
      "opencode-acme-plugin@1.2.0",
      "@acme/opencode-plugin",
      "./plugins/local", "../shared/plugin", "/absolute/path/plugin", "file:///home/me/plugins/local",
      { "package": "@acme/opencode-plugin", "options": { "strict": true } }
  ] }
  ```
  Relative paths resolve from the config file; local paths must be directories (single files are skipped). TUI-only packages are configured in `~/.config/opencode/cli.json` under `plugins`.
- Auto-discovery: loose `.ts`/`.js` files and plugin package directories under `.opencode/plugins/` (project) and `~/.config/opencode/plugins/` (global). A local plugin dir without `package.json` exports uses root file names: `server` (else `index`), `tui` (`.ts`/`.tsx`/`.js`), `rpc`, `gui-experimental.cjs`.
- Options tuple/object is passed to `setup` as `ctx.options` (server) / `context.options` (TUI).
- CLI: `opencode plugin add <pkg>[@range]`, `plugin list [--builtin]`, `plugin check`, `plugin update [target]`, `plugin remove`. Auto-update only for ranges/branches (`name@^1.2.0`, `github:acme/plugin#main`, `semver:`).
- Reload: "Changes under watched config directories reload automatically" (config + `.opencode/plugins/`). `/reload` forces full reload; `opencode service restart` only when stuck.
- Dev template: **no official scaffolding repo found** — the official docs ship inline examples (build/plugins overview + cli page). The local skill `.agents/skills/opencode-plugin-creator/assets/template/` is a **V1** template (`@opencode-ai/plugin@1.18.35`, `engines.opencode: "1.18.35"`, `exports["./server"]`) — do not mix its V1 hook names into a V2 plugin.
- Local dev needs NO bundler: OpenCode resolves `@opencode/plugin(/tui)` imports at runtime (server runs on Bun; docs: "OpenCode resolves this import at runtime, so local TUI plugins do not need an absolute path"). Published packages may ship built `dist/` (both quota plugins do) or raw TS (docs examples ship `src/`).

---

## 4. Events / refresh — poll or self-watch

- Server plugins: `ctx.event.subscribe({ types?, signal })` — the server's public event stream. The V2 event catalog (from https://opencode.ai/docs/build/api schemas, read 2026-12-13): `agent.updated`, `artifact.updated`, `command.updated`, `config.updated`, `credential.updated`, `env_secret.updated`, `experimental.job.updated`, `experimental.push.updated`, `experimental.space.updated`, `installation.updated`, `integration.updated`, `model.updated`, `permission.asked`, `permission.replied`, `persistent-pty.updated`, `plugin.updated`, `project.updated`, `provider.updated`, `pty.updated`, `reference.updated`, many `session.*` (`session.created/updated/…`, `session.execution.started/succeeded/failed`, `session.tool.*`, `session.step.*`, `session.usage.recorded`, …), `vcs.branch.updated`, `websearch.updated`, `worktree.resolved`, `worktree.updated`. (Plugins never receive `server.connected`.)
- TUI plugins: `context.data.on("<type>", cb)` / `context.data.listen(cb)`; data domains with `sync()/list()/invalidate()` (incl. `context.data.location.vcs` for branch info).
- **There is NO file-content / filesystem-change event.** A plugin watching `openspec/changes/**` must poll or run its own fs watcher:
  - Documented pattern: `setInterval` inside `setup` + `clearInterval` in cleanup (official provider-refresh example, server docs). Both quota plugins poll (`interval_ms: 300000`).
  - Server part runs inside the OpenCode server process (Bun runtime in V1; V2 docs don't restate it — official examples use plain `setInterval`/`fetch`), so Node/Bun `fs.watch` should also work, but that is my inference, not a documented API: treat self-watching as UNKNOWN-official; polling is documented and precedented.
  - Push to TUI via RPC events (`registration.events.emit`) → `context.client.rpc(Contract).events.on(...)`; or the TUI part itself polls `openspec list --json` via child process… child-process spawning from the TUI part is undocumented (server part is the right place).

---

## 5. OpenSpec conventions (CLI `@fission-ai/openspec@2.4.1`, latest npm 2026-12-13; repo github.com/Fission-AI/OpenSpec, MIT; docs openspec.dev/docs; Node >= 22.20.0)

### Directory layout (https://openspec.dev/docs/setup + /docs/quickstart)
```
openspec/
├── config.yaml          # 2.x project settings/context (1.x legacy: project.md)
├── specs/               # main specs: specs/<capability>/spec.md
└── changes/             # in-motion changes
    └── archive/         # completed changes move here
```

### A change (proposal)
```
openspec/changes/<id>/
├── proposal.md    # why, what changes
├── specs/         # delta specs (ADDED/MODIFIED/REMOVED requirements + scenarios)
├── design.md      # technical decisions — OPTIONAL, "only when the change needs one"
└── tasks.md       # implementation checklist
```
- A change is a directory directly under `openspec/changes/` (no namespace nesting — nested dirs are rejected with "not a change").
- `openspec new change <name>` scaffolds only `openspec/changes/<name>/.openspec.yaml` (`schema: spec-driven`, `created: <date>`); artifacts are written later.
- **PRD caveat:** the PRD's "Propose = all 4 files present" is not reliable because `design.md` is optional; prefer artifact presence from `openspec status` (`proposal`, `specs`, `design`, `tasks` each `done|ready|blocked`).

### Task completion (https://openspec.dev/docs/cli, validate section)
- Markdown checkboxes: `- [ ] 1.1 Description`, checked as `- [x] 1.1 …`. "Progress counts checkboxes and nothing else"; a task file with no checkbox line reads as 0 tasks (validate warns "no line in its tracked task files is a checkbox"). **No front-matter, no hidden state** — quickstart: "Progress lives in the `tasks.md` checkboxes. There is no hidden state."

### CLI commands the plugin can reuse
- `openspec list` — active changes, most recently modified first (skips `archive/`); `--json`:
  ```json
  { "changes": [ { "name": "add-rate-limit", "completedTasks": 0, "totalTasks": 0,
                   "lastModified": "2026-08-11T13:44:40.171Z", "status": "no-tasks|in-progress|complete" } ],
    "root": { "path": "...", "source": "nearest" } }
  ```
  Flags: `--archived`, `--all`, `--specs`, `--sort recent|name`. Exit 1 when no OpenSpec root.
- `openspec status --change <id> [--json]` or `--all` — artifact checklist (`[x]` done, `[ ]` ready, `[-]` blocked) + `Progress: X/4 artifacts complete` + `Next:` suggestion; JSON has `artifacts[{id, outputPath, status, requires, missingDeps}]`, `isComplete`, `nextSteps`.
- `openspec view` — one-screen dashboard of specs and changes (exists! good prior art for the overview command).
- `openspec archive <name> [-y] [--skip-specs] [--json]` — validates, merges delta specs into `openspec/specs/`, moves the change folder whole to `openspec/changes/archive/<YYYY-MM-DD>-<name>/` (today's date prefixed). Incomplete tasks warn but don't block with `-y`. JSON: `{archive: {change, archivedAs, path, specsUpdated, totals}}`.
- `openspec show <change> [--json]`, `openspec validate`, `openspec instructions <artifact> --change <id> --json`.
- Workflow skills (agent-driven, not CLI state): `/openspec-explore`, `/openspec-propose`, `/openspec-apply-change`, `/openspec-archive-change`, router `/openspec`.

---

## 6. Language / runtime constraints

- TypeScript / TSX on Bun. V2 SDK packages: `@opencode/plugin` (server), `@opencode/plugin/tui` (TUI), `@opencode/plugin/rpc`, `@opencode/client`. V1: `@opencode-ai/plugin` + `@opencode-ai/sdk`.
- TUI JSX stack: `solid-js >=1.9.0`, `@opentui/core >=0.8.0`, `@opentui/solid >=0.8.0` as peerDependencies (official package.json example). OpenTUI resources (e.g. `SyntaxStyle`) need `context.renderer.nativeScene` as owner + destroy on cleanup.
- No bundler required for local plugins (raw `.ts`/`.tsx` loaded at runtime). For publishing, both precedented routes work: ship raw `src/` (docs) or built `dist/` (`@slkiser/opencode-quota` uses vite-plus/vite-plugin-solid; `opencode-usage-monitor` uses `bun build src/tui.ts --outfile dist/tui.js --target bun --format esm --external @opencode/plugin`).
- Host range: V1 template used `engines.opencode`; V2 equivalent pinning beyond peerDeps `@opencode/plugin >=2.x`: UNKNOWN (quota uses `>=2.0.28` peerDep).

---

## Sources (all read 2026-12-13)

- https://opencode.ai/docs/build/plugins — plugin overview, package layout, config
- https://opencode.ai/docs/build/plugins/cli — TUI plugin API (slots, commands, routes, panels, dialogs, markdown, storage)
- https://opencode.ai/docs/build/plugins/server — server plugin API (tools, commands, hooks, events, storage)
- https://opencode.ai/docs/build/plugins/rpc — RPC contracts, events, TUI/GUI clients
- https://opencode.ai/docs/plugins — plugin configuration, CLI, discovery, reload
- https://opencode.ai/docs/build/api — event schema catalog (V2EventEncoded members)
- `opencode --version` locally → v2.5.1
- https://github.com/slkiser/opencode-quota + npm registry `@slkiser/opencode-quota@6.3.1` (peer `@opencode/plugin >=2.0.28`)
- https://github.com/Mark1708/opencode-usage-monitor + npm `opencode-usage-monitor@3.1.0` (dev `@opencode/plugin 2.0.32`)
- https://github.com/Fission-AI/OpenSpec (77k stars, MIT, push 2026-12-13)
- https://openspec.dev/docs/setup — `openspec/` layout, init
- https://openspec.dev/docs/quickstart — change folder contents, tasks.md checkboxes, archive flow
- https://openspec.dev/docs/cli — `list`, `status`, `view`, `archive`, `new`, `validate` reference
- npm `@fission-ai/openspec@2.4.1` (latest, 2026-12-13)
- Local: `.agents/skills/opencode-plugin-creator/{SKILL.md, references/hooks.md, references/patterns.md, references/custom-tools.md, references/publishing.md, assets/template/}` — V1 baseline (1.18.35)

## Unknowns / version-sensitive
- V2 server logging API beyond `console.log`: UNKNOWN.
- Whether the OpenCode server process in V2 is still Bun (V1 said Bun; V2 docs silent): likely, unverified.
- Host sidebar visibility toggle keybind (host feature, not plugin API): not researched, not needed for the plugin.
- Exact `@opencode/plugin` version paired to host v2.5.1: UNKNOWN (quota plugins pin 2.0.28–2.0.32 as peers).
- Full `session.*` event list is long; catalog above is from the published `/docs/build/api` schemas and may lag `dev`.

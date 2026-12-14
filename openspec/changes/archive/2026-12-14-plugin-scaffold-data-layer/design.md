# Design

## Context

Greenfield: no code exists. Both CLI majors' JSON contracts are verified
byte-exact in research/openspec-cli-2.0.0-contracts.md and
research/openspec-cli-1.17.0-contracts.md — identical for everything this
slice joins; the plugin API surface (auto-discovery, server-part
`Plugin.define`, no bundler) is captured in research/opencode-plugin-api.md.
See proposal.md for motivation and scope.

Host constraints: OpenCode v2.5.x loads plugins from `.opencode/plugins/`
and resolves `@opencode/plugin` imports at runtime — no bundler, no
opencode.jsonc change needed. Runtime bun is OpenCode's embedded bun;
dev-time bun comes from mise (see Decisions).

## Goals / Non-Goals

**Goals:**
- A server-part plugin package that loads via auto-discovery.
- `openspecRunner`: parallel CLI fetch → join → typed `Proposal[]`, with the
  three normalized outcomes and the session-assumed CLI version.
- `bun test` coverage over the runner using inline payloads from the
  research docs.

**Non-Goals:**
- No TUI part, no polling loop, no state derivation (slices 2–6).
- No npm publish, no bundler, no CI, no opencode.jsonc changes.
- No markdown parsing — CLI JSON only.

## Decisions

All settled through grilling; alternatives recorded.

1. **Package layout**: `.opencode/plugins/openspec/` — `package.json`
   (name `opencode-openspec-plugin`, one `.` export → `src/index.ts`,
   `Plugin.define({ id: "openspec" })`, `peerDependencies`
   `@opencode/plugin >=2` — the settled OpenCode-2.x-only enforcement),
   `tsconfig`, `src/`, `src/*.test.ts`.
   *Alt*: registering the path in opencode.jsonc — rejected: auto-discovery
   already covers package dirs; zero config beats one line of config.

2. **Fetch**: `Promise.all` of `openspec list --json` and `openspec status
   --all --json`, spawned via `Bun.spawn` in the server part; join on
   `name` ↔ `changeName`. *Alt*: sequential — rejected: doubles latency for
   no benefit.

3. **One parse path for both majors**: contracts verified identical
   (join key, vocabularies, error codes, `lastModified` semantics) across
   1.11.0, 1.17.0 and 2.0.0. The version probe gates only version-gated
   extras (`missingDeps[]`, explicit `archived: true` — both 1.x-only, both
   unconsumed in this slice). *Alt*: two adapters — rejected as verified
   unnecessary. Do not rely on the 2.0.0 doc's `"No active changes."`
   message — it does not reproduce on live CLIs; emptiness is `changes: []`.

4. **Normalized outcomes**: discriminated union
   `{kind:"ok", proposals} | {kind:"no-root"} | {kind:"cli-unavailable"}`.
   No-root is detected from the `list` envelope (exit 1 + `status[].code
   no_openspec_root`) — `status --all` never errors outside a root, so
   `list` is the discriminator. Spawn failure or unparseable output →
   cli-unavailable. Empty root → ok with zero proposals.

5. **Version probe**: `openspec --version` (bare semver, exit 0 on both
   majors) once at plugin init; parse `^\d+\.\d+\.\d+$`, branch on major.
   Version in `[1.11.0, 3)` → session usable; outside or probe failure →
   session is cli-unavailable (matches the union; CLI present but
   unsupported is still "unavailable" to the UI). OpenCode re-runs plugin
   init on config/plugin reload, which re-probes — the "once per session"
   semantics come free. The plugin is an Effect plugin
   (`Plugin.define({ id, effect })` from `@opencode/plugin/effect`) so the
   one-line probe result is logged via `Effect.logInfo` into the server log
   (`--print-logs` stderr, `~/.local/share/opencode/log/opencode.log`) —
   the init line and the `/reload` re-probe are observable there. *Alt*:
   behavioral inference from JSON shape — rejected: couples version logic
   to the data path and breaks if either CLI tweaks output. *Alt*:
   Promise-plugin `setup` with `console.log` — rejected: falsified live on
   OpenCode 2.5.1, the host never surfaces Promise-plugin stdout
   (standalone runs pipe the child's stdout to RPC; the background service
   writes stdout to /dev/null).

6. **Proposal model**: per spec — `name`, `lastModified`,
   `completedTasks`, `totalTasks`, `taskStatus`, `artifacts[{id,status}]`
   carried raw; CLI sort kept (most-current = `proposals[0]`, no re-sort);
   `lastModified` taken from the CLI (no mtime scanning). No state
   interpretation.

7. **Test seam**: the runner takes an injected CLI-exec function (default:
   a `Bun.spawn` wrapper returning `{stdout, exitCode}`). Tests pass
   hand-rolled stubs returning inline payload strings quoted from the
   research docs — the ecosystem convention (no `mock.module`, no
   checked-in fixture files; survey: tavily-ai/skills,
   ameshkov/opencode-agent-plugins, OpenCode's own `plugin/test/host.test.ts`).

8. **Dev bun**: `mise.toml` with an exact pin (`mise use bun@1.4.5`) — bun is not on PATH
   anywhere in this environment; mise is already the tool manager. Runtime
   bun stays OpenCode's embedded one, so the pin affects only `bun test`.
   *Alt*: README "install bun yourself" — rejected: unreproducible, and this
   repo could not run its own tests otherwise.

## Risks / Trade-offs

- [Session-assumed version can go stale (user upgrades openspec
  mid-session)] → README documents `/reload` (OpenCode reload re-runs
  plugin init → re-probe); accepted by design decision.
- [Floor 1.11.0 verified only at endpoints (1.11.0, 1.17.0) + changelog,
  intermediate minors untested] → contracts are changelog-stable across
  that range; if a user hits drift, capture their output as a test case.
- [2.0.0 lacks `missingDeps[]`, 1.x has it] → unconsumed in slice 1; slice
  2 must gate state-ladder extras on the session version.
- [Auto-reload triggers on `.opencode/plugins/` and config changes, not on
  PATH changes] → installing the openspec CLI alone won't re-probe;
  README quickstart says "run /reload after installing openspec".
- [Global openspec here is 2.4.1 while contracts doc pins 2.0.0] → the doc
  was captured at 2.0.0 and spot-checked against live 2.4.1; shapes match.

## Migration Plan

Greenfield — nothing to migrate. Deploy: clone/copy into
`.opencode/plugins/`, `bun install` for dev-time types, run `bun test`.
Rollback: delete the directory; OpenCode's plugin auto-reload unloads it.

# Proposal

## Why

The plugin repo is greenfield — planning and CLI-contract research are done
(docs/MVP.md accepted, openspec 2.0.0 JSON contracts verified), but no plugin
code exists. Every later slice (state ladder, poller, sidebar, footer,
overview) builds on one foundation: a plugin package that loads in OpenCode and
a data layer that turns `openspec` CLI output into typed proposal data. This
change is GH issue #12 — slice 1 of 6 in the accepted MVP plan.

## What Changes

- New plugin package at `.opencode/plugins/openspec/` (auto-discovery, no
  bundler): `package.json`, `tsconfig`, server-part entry via `Plugin.define`
  (id `openspec`). Server part only — no TUI export until slice 3.
- `openspecRunner`: spawns `openspec list --json` and `openspec status --all
  --json` in parallel (`Bun.spawn`), joins per change on `name` ↔ `changeName`,
  normalizes into a typed `Proposal[]` (CLI sort kept: most-recent-first, so the
  most-current proposal is `proposals[0]`; `lastModified` taken from the CLI,
  no extra mtime scanning).
- Dual-version CLI support (user-directed deviation from the accepted MVP's
  `openspec >= 2.0.0` floor): supported range `>= 1.11.0 < 3`. The CLI's
  version is detected once at plugin startup — `openspec --version` prints a
  bare semver, exit 0, on both majors — re-detected when OpenCode restarts its
  config, then assumed for the rest of the session. The 2.x and 1.x JSON
  contracts are verified identical for the join
  (research/openspec-cli-2.0.0-contracts.md,
  research/openspec-cli-1.17.0-contracts.md); the version gates small
  differences (1.x carries `missingDeps[]` and explicit `archived: true`,
  2.0.0 lacks both) and informs later slices' degradation.
- Error normalization per the MVP table: `no_openspec_root` detected from the
  `list` JSON envelope (exit 1 + `status[].code`); spawn failure or malformed
  JSON → CLI-unavailable; empty project → ok with zero proposals.
- `bun test` with inline payload strings in the test files (ecosystem
  convention — no checked-in fixture files), quoting verbatim CLI JSON from
  `research/openspec-cli-2.0.0-contracts.md` (multi-change, empty, no-root,
  malformed) and `research/openspec-cli-1.17.0-contracts.md`; fed through the
  injected CLI-exec stub.
- Dev tooling: `mise.toml` pins bun (via `mise use bun@latest`) for dev-time
  `bun test` runs — runtime bun stays whatever OpenCode embeds.
- README quickstart: local install under `.opencode/plugins/` and the
  supported CLI range (openspec >= 1.11.0, < 3).
- Amend all four of docs/MVP.md's CLI-floor mentions to the new range — the
  error-table row, the "Minimum supported CLI" line, the acceptance
  criterion's README requirement, and the "openspec CLI < 2.0.0" clause in
  Out of scope — the accepted MVP predates this decision.

Out of scope: the state ladder (Explore/Propose/Apply), the poller and store,
all UI (sidebar, status bar, overview page) — later slices, issues #11, #13,
#9, #10, #8.

## Capabilities

### New Capabilities
- `proposal-data`: the plugin's data source — version-adaptive fetching of
  openspec CLI data, joining it per change, normalizing into the typed
  proposal model, and exposing the error states (ok / no-root /
  CLI-unavailable) and the session-assumed CLI version that the UI layers
  consume.

### Modified Capabilities

None — the project has no existing specs.

## Impact

- New code only, under `.opencode/plugins/openspec/` (source, tests), plus
  a root `mise.toml`, a README quickstart section, and a docs/MVP.md floor
  amendment. No existing code is touched.
- Runtime dependency: the host OpenCode (v2.5.x, `@opencode/plugin` peer) and
  the `openspec` CLI (>= 1.11.0, < 3) on PATH; both majors' JSON contracts
  are verified in research/. Greenfield: no callers, no migrations,
  no breaking changes.
- Later slices consume the session-assumed CLI version and the joined model;
  slice 2 (#11) must confirm the state ladder degrades gracefully on 1.x.

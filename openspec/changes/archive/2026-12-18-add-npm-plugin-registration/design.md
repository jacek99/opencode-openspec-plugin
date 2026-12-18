# Design

## Context

The plugin already lives as a self-contained package at
`.opencode/plugins/openspec/` with the manifest shape OpenCode's plugin loader
expects: `"type": "module"`, exports `.` → `./src/index.ts` (server, Effect
form) and `./tui` → `./src/tui.tsx` (SolidJS panel). `opencode plugin add
<pkg>` installs an npm package and registers it globally; the host then loads
those two exports. Precedents (`@slkiser/opencode-quota`,
`opencode-usage-monitor`) are published with the same export shape. See
proposal.md for motivation (Issue #41).

Three things block `opencode plugin add opencode-openspec` today:
1. `"private": true` and the working name `opencode-openspec-plugin` — not
   published, and the intended npm name `opencode-openspec` (verified free)
   differs.
2. `effect` is imported at runtime by the server part but sits in
   `peerDependencies`; an npm install must get it from `dependencies`.
3. No publish channel: releases are manual and local-only.

## Goals / Non-Goals

**Goals:**
- `opencode plugin add opencode-openspec` installs a working plugin with zero
  manual steps.
- Publishing is reproducible from CI, triggered only by a published GitHub
  Release, gated on the existing test suite.

**Non-Goals:**
- No repo restructuring, no monorepo tooling, no bundler, no `engines` field
  (host-run TS via Bun; no precedent requires it — revisit only if an install
  fails on an old runtime).
- No hand-maintained version: `package.json`'s `version` field stays `0.1.0`
  in the repo because the release tag is the version source (decision 5). No
  version bump commits.
- APM release notes / `apm.yml` untouched (optional second channel, exists
  today).
- The `openspec plugin add` command from OpenSpec PR #1239 — unmerged, not a
  real command; out of scope.
- Bundled skills / `openspec init` content — still comes from the CLI, not the
  npm package.

## Decisions

1. **Publish the existing subdirectory as-is** (`.opencode/plugins/openspec/`).
   The loader reads the package's own `package.json`; moving code would churn
   imports, CI paths, and AGENTS.md instructions for zero functional gain.
   Alternative rejected: hoisting to a `packages/` workspace — pure restructuring.

2. **Ship raw TS, no build step.** The OpenCode host runs TypeScript natively
   (Bun) and resolves `@opencode/plugin(/tui)` itself; official docs examples
   ship `src/`. Precedents bundle to `dist/`, but adding a bundler means a
   build config, `files:` churn, and a second thing to break — for no runtime
   benefit. Alternative rejected: esbuild/bun build to `dist/`.
   `files: ["src", "README.md"]` keeps the tarball to what the exports point at.

3. **`effect` moves to `dependencies`** (host-provided packages stay peers).
   The server part's `Effect.gen` setup imports `effect` on every load. The
   host demonstrably aliases `@opencode/plugin(/tui)` (both precedents rely on
   it), but no precedent shows it aliasing `effect`, so a published package
   cannot assume host resolution. A regular dependency is the only
   self-sufficient shape.
   Range is `^4.1.0` — the range already verified as the devDependency, whose
   entry is removed (a dependency is installed for development too). Caret
   keeps a future Effect 5 out of fresh installs until this code runs on it.

4. **Manifest keeps `opencode-openspec` plugin id** (already the value in
   `Plugin.define`) — the package name now matches it, so no code change.

5. **Release-triggered publish workflow** (`.github/workflows/publish.yml`):
   `on: release: types: [published]` — a tag push without a Release never
   publishes. The run checks out the release tag's commit, then, in
   `.opencode/plugins/openspec/` (`defaults.run.working-directory`):
   `actions/setup-node` with `registry-url: https://registry.npmjs.org` (writes
   the `.npmrc` entry that makes npm read `NODE_AUTH_TOKEN`; without it publish
   fails `ENEEDAUTH`; it comes first because the stamp step needs `npm` and
   mise pins only bun) → `mise exec -- bun install && bun test && tsc --noEmit`
   (same gate and runner setup as the existing CI) → a stamp step,
   `npm version "${TAG#v}" --no-git-tag-version --allow-same-version` with
   `TAG` = `github.event.release.tag_name` passed through `env` → `npm publish`
   with `NODE_AUTH_TOKEN` from an `NPM_TOKEN` secret, dist-tag `prerelease` when
   the Release is marked as a pre-release and `latest` otherwise. Every step is
   sequential in one job, so a failed gate or stamp blocks the publish.
   Why the tag is the version source: the user creates Releases in the GitHub
   UI. A guard requiring a hand-bumped `package.json` version would fail only
   after the Release is already public, and fixing it means moving the tag.
   Stamping makes the tag the single source of truth and needs no bump commit;
   `npm version` rejects a tag that is not a version (`Invalid version`),
   which replaces the guard. The pre-release dist-tag keeps a `0.2.0-rc.1`
   Release from becoming what a bare `opencode plugin add opencode-openspec`
   installs.
   Alternatives rejected: tag-push trigger (publishes on a bare tag, with no
   Release); guard-equals-`package.json` version (manual bump, late failure).

6. **`package.json` becomes a tested contract.** A small bun test asserts the
   publishable shape (non-private, name `opencode-openspec`, `effect` in
   dependencies, four host peers intact, both exports present) so the
   requirements in the spec delta are enforced by CI, not by memory. The workflow
   file is a tested contract the same way (`src/publish-workflow.test.ts` parses
   `publish.yml` and asserts the trigger, the gate → stamp → publish order, the
   stamp command and the dist-tag), because the workflow itself cannot run
   headless.

7. **The install rehearsal is deferred to a follow-up, before the first
   Release.** `opencode plugin add` accepts Git specs with a `::path:`
   subdirectory selector, so a pushed branch can be installed the way users
   will install the package — before an npm version exists. The manifest test
   (decision 6) proves the manifest fields; only a real install proves the host
   loads raw TS and resolves the peers. The user deferred that check on
   2026-12-18, so it is not a task of this change: it is the first workflow
   follow-up in tasks.md. Until it is done, the first npm publish is also the
   first real install.

## Risks / Trade-offs

- [Raw TS ship: the tarball includes `*.test.ts(x)` under `src/`] → Harmless
  (tests are inert data at runtime); trimming them via `files` patterns would
  fight the `src` export paths for no gain.
- [`effect` is installed outside any lockfile] → `^4.1.0` holds the major;
  moving to Effect 5 is a one-line range change once tested.
- [A checkout keeps the local `.opencode/plugins/openspec` copy while the
  package is installed globally] → The host lists both targets but registers
  one id; the second fails with `plugin ID opencode-openspec is already
  registered` (OpenCode v2.6.4 plugin loader: `plugin ID {} is already
  registered`). No duplicate UI. Only that checkout is affected; the plugin
  README tells developers to keep one copy.
- [First publish of `opencode-openspec` claims the npm name permanently] →
  Name verified free and matches the plugin id; intended claim.
- [Workflow publishes only what CI could see at release time] → Acceptable: the
  gate runs the identical suite at the release tag's commit; a broken release
  fails the job before npm is touched.
- [The publish job is re-run after a successful publish] → npm rejects the
  second publish of the same version; nothing changes on npm.
- [`package.json`'s `version` field in the repo is not the released version] →
  Documented here and in the workflow; nothing reads it (the manifest test does
  not assert it).
- [The first npm publish may also be the first real install, because the install rehearsal is deferred] → Run the follow-up rehearsal in tasks.md before the first Release. npm cannot republish a version, so a broken first version is fixed by publishing a new patch version; `latest` then points at it.

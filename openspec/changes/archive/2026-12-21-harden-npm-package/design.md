# Design

## Context

Publishing already works end-to-end: a GitHub Release triggers `publish.yml`, which runs the `bun test` + `tsc --noEmit` gate and publishes the subdirectory package `.opencode/plugins/openspec/` to npm (spec: plugin-distribution). The manifest test `src/package-manifest.test.ts` already asserts manifest fields, so every hardening check below extends an existing guard rather than adding a new mechanism. The published package is raw TypeScript (no build step) with one regular dependency (`effect`, required by the Effect-form server part) and four host-provided peer dependencies.

## Goals / Non-Goals

**Goals:**

- Close every repo-addressable finding from Socket's analysis: manifest metadata, tarball contents, dependency alerts, provenance, accepted-risk docs.

**Non-Goals:**

- No build/bundle step — entry points stay raw TS.
- No moving tests out of `src/` — project convention keeps `*.test.ts(x)` there and CI runs them from the checkout; they are excluded from the tarball instead.
- No pinning or narrowing of peer dependencies (host-provided, kept as ranges).
- No Socket API integration in CI (needs a token; the tree is re-checked manually at release time).
- No chasing ML-classifier alerts (AI typosquat / anomaly) — not deterministically fixable.

## Decisions

- **Manifest fields land in one place, guarded by the existing test.** `repository` (with `directory: ".opencode/plugins/openspec"`), `bugs`, `homepage`, `keywords` go into `.opencode/plugins/openspec/package.json`; `package-manifest.test.ts` gains assertions. The `directory` sub-field is required for both npm provenance and the release-triggered publish of a monorepo subdirectory.
- **Tarball slimming via `files` negation patterns**, not a restructure: `files` keeps `src`/`README.md` and adds `!src/**/*.test.ts(x)` and fixture exclusions. npm's packlist honors negations. Verified by `npm pack --dry-run` in the manifest test's territory — a static assertion on the `files` array plus a dry-run check task before the first hardened release.
- **Dependency remediation follows the ladder** (in-range update → direct-dep bump → `overrides` entry), because an override forces a combination the parent library never declared support for. Identification of the flagged packages comes from Socket's per-package alert list (Alerts tab or `socket` CLI) matched against `bun.lock`; peers are never touched. An override is documented in the manifest test's comments (package.json cannot hold comments).
- **Provenance is a two-line workflow change**: `permissions: id-token: write` and `npm publish --provenance` in `publish.yml`. It reuses the existing release flow; the repository field from the manifest change is its prerequisite. Gate behavior is untouched — red tests still block publishing.
- **Accepted-risk note reuses the README's existing shell-out explanation**: a short "Security posture" paragraph after the requirements section, stating shell access is by design, age/popularity alerts decay, linking the Socket page. It ships in the tarball (README is already in `files`).

## Risks / Trade-offs

- An override pins an untested combination — mitigated by the ladder's ordering and the release gate; worst case a red gate blocks release until the direct dep ships a fix.
- npm `files` negation has historical quirks — mitigated by the `npm pack --dry-run` check before publishing the first slimmed release.
- Provenance requires npm ≥ 9.5 in CI and the repo staying public — both hold; provenance simply won't attach if OIDC is misconfigured, which the `npm audit signatures` check in tasks catches.
- Recently-published / unpopular alerts decay with time and adoption only — the score improves gradually; nothing in this change can accelerate that, and the README says so.

## Open Questions

- Exactly which packages in the resolved tree carry the 24 high alerts / the High CVE — deferred to implementation identification (Socket Alerts detail matched against `bun.lock`); the ladder and the gate handle any answer, so it does not change this design.

# Design

## Context

See proposal.md — Why. The facts that shape the approach:

- `.github/workflows/publish.yml` stamps the npm version from the release tag
  (`npm version "${TAG#v}"`) and picks the dist-tag with a ternary on
  `release.prerelease` (`prerelease` or `latest`). Both steps already exist; the
  guard only decides whether to fail before them.
- The publish job's `defaults.run.working-directory` is
  `.opencode/plugins/openspec`, so workflow steps resolve paths relative to the
  plugin package.
- The project testing rule gates headless tests in
  `.opencode/plugins/openspec/src/*.test.ts`; `bun test` and `tsc --noEmit` run on
  every PR and push.

## Goals / Non-Goals

**Goals:**

- Fail an inconsistent release (prerelease flag ⇔ tag suffix) before anything
  reaches npm, in both directions.
- The decision logic is unit-tested by the existing CI gates.

**Non-Goals:**

- No validation of version well-formedness — the stamp step already fails a
  non-version tag (`npm version` rejects it); the guard owns only the ⇔ rule.
- No changes to the dist-tag choice, the stamp step, `ci.yml`, or plugin runtime
  code (`index.ts`, `tui.tsx`, `rpc.ts`, `state.ts`, `worktrunk.ts`).
- No npm-side automation (e.g. auto-tagging) — the guard reports, a human fixes
  the tag or flag.

## Decisions

1. **One pure function, dual import/CLI entry.** New module
   `.opencode/plugins/openspec/src/prerelease-tag.ts` exporting
   `prereleaseTagViolation(tag: string, prerelease: boolean): string | null`
   (null = publish may proceed; non-null = the violation message). A
   `import.meta.main` block reads `argv[2]` (tag) and `argv[3]` (`"true"`/`"false"`)
   and exits 1 with the message on violation, 0 otherwise. Alternative rejected: a
   separate script under a repo-level `scripts/` — its tests would live outside the
   gated plugin test dir, violating the project testing rule. Publishing the small
   module inside the npm package is harmless (`files` already ships all of `src`).
2. **Suffix detection = the version string contains `-`.** Strip one leading `v`,
   then check for `-`. This is the semver prerelease boundary (`0.3.0-rc.1`,
   `0.3.0-beta.1+build`); no fuller semver parse is needed for an agreement check.
   Alternative rejected: full semver parsing via `semver` npm package — a new
   dependency for one `includes("-")`.
3. **Guard step placement: first CI step before "Stamp the release version".**
   `run: mise exec -- bun run src/prerelease-tag.ts "${{ github.event.release.tag_name }}" "${{ github.event.release.prerelease }}"`.
   Failing earliest keeps the failure message the only thing the maintainer sees;
   the `npm version` mutation never happens on a blocked release.

## Risks / Trade-offs

- [The rule flags a legitimate future release style, e.g. publishing a prerelease
  version deliberately as `latest`] → that is exactly the hazard the guard exists
  to prevent (`latest` immutable on a prerelease); a maintainer who really wants
  it can re-run with the flag set to match, making the intent explicit.
- [GitHub renders `release.prerelease` as the strings `"true"`/`"false"` in argv]
  → the CLI entry compares against those exact strings; a missing argument fails
  closed with a usage message.

## Migration Plan

None — additive workflow step plus one new module. Rollback is removing the step
and the module.

## Open Questions

None.

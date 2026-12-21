# Tasks

## 1. Manifest trust metadata

- [x] 1.1 Add `repository` (with `directory: ".opencode/plugins/openspec"`), `bugs`, `homepage`, and `keywords` to `.opencode/plugins/openspec/package.json`, pointing at `jacek99/opencode-openspec-plugin`
- [x] 1.2 Extend `src/package-manifest.test.ts`: assert the four fields resolve to the GitHub repo, `keywords` is non-empty, and `repository.directory` points at the subdirectory package

## 2. Lean tarball

- [x] 2.1 Add negation patterns to the manifest `files` array so `src/**/*.test.ts(x)` and test-only fixtures stop shipping (entry points and README stay)
- [x] 2.2 Verify with `npm pack --dry-run` that the tarball lists no test entries and both entry points remain; fix patterns until clean
- [x] 2.3 Guard the patterns in `src/package-manifest.test.ts` (static assertion that the `files` exclusions are present)

## 3. Dependency remediation

- [x] 3.1 Identify the flagged packages: capture Socket's per-package high-alert list (Alerts tab or `socket` CLI) and match each against `bun.lock`
- [x] 3.2 Apply the ladder per flagged package: in-range `bun update` first; direct dependency bump if the fix is out of range; a package.json `overrides` entry only as last resort, documented in the manifest test's comments with the alert it fixes
- [x] 3.3 Run `bun test` + `tsc --noEmit` locally to confirm the tree change is green before anything else lands on top
- [x] 3.4 Assert in `src/package-manifest.test.ts` that the four peer dependencies remain ranged and untouched by remediation

## 4. Provenance

- [x] 4.1 In `.github/workflows/publish.yml`: add `permissions: id-token: write` and `--provenance` to the npm publish step; confirm the CI npm version is ≥ 9.5
- [ ] 4.2 After the next release, verify `npm audit signatures` shows provenance for the published version; if not, fix the OIDC setup before closing the change

## 5. README accepted-risk note

- [x] 5.1 Add a "Security posture" section to the README (after the requirements section): shell access fires by design because the plugin spawns the `openspec` CLI; recently-published and unpopular-package alerts decay with age and adoption; link the Socket analysis page

## 6. Validation and release verification

- [x] 6.1 Run `openspec validate harden-npm-package`, then the full `bun test` + `tsc --noEmit` suite from `.opencode/plugins/openspec`
- [ ] 6.2 Publish the next GitHub Release and re-check the Socket analysis: manifest fields present, tarball clean of tests, provenance attached, high-alert count for dependencies reduced to the unfixable remainder

## 7. Final code reviews

- [x] 7.1 Review the finished code via the ponytail-review skill; address every finding
- [x] 7.2 Review it via the caveman-review skill; address every finding

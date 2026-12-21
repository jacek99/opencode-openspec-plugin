# package-hardening Specification

## Purpose

Supply-chain posture of the published npm package `opencode-openspec`: manifest trust metadata, lean tarball contents, a dependency tree that stays clean of scanner-flagged high alerts, provenance-signed releases, and consumer-facing documentation of alerts that are accepted by design.

## Requirements

### Requirement: npm manifest carries trust metadata

The published package's npm manifest SHALL declare `repository` (GitHub `jacek99/opencode-openspec-plugin`, with `directory` pointing at the published subdirectory package), `bugs` (that repository's issues URL), `homepage`, and a non-empty `keywords` list.

#### Scenario: Manifest fields resolve to the real repo

- **WHEN** the published package's manifest is inspected
- **THEN** `repository`, `bugs`, and `homepage` resolve to the `jacek99/opencode-openspec-plugin` GitHub repository, and `keywords` is non-empty

#### Scenario: Test guards the manifest

- **WHEN** CI runs the package-manifest test against `.opencode/plugins/openspec/package.json`
- **THEN** it fails if `repository`, `bugs`, `homepage`, or `keywords` is missing, empty, or points elsewhere

### Requirement: Published tarball ships product code only

The published package SHALL include the runtime source and README, and SHALL NOT include test files (`*.test.ts`, `*.test.tsx`) or test-only fixtures. Tests remain in the repository checkout and still gate releases.

#### Scenario: No test files in the tarball

- **WHEN** the published tarball's file list is inspected
- **THEN** no `*.test.ts(x)` entries or test-only fixtures appear

#### Scenario: Slimmed package still loads and tests still gate

- **WHEN** the slimmed package is installed via `opencode plugin add opencode-openspec`
- **THEN** both entry points load with no missing-module errors, and the repository's `bun test` suite still runs from the checkout

### Requirement: Dependency tree stays clean of scanner-flagged high alerts

The package's resolved dependency tree SHALL contain no packages carrying Socket high-severity alerts, including the currently flagged High CVE. Remediation SHALL apply the least-invasive fix: an in-range version update first, a direct dependency bump second, a lockfile `overrides` entry only as last resort (recorded with a comment naming the alert it fixes). Peer dependencies SHALL remain version ranges and SHALL NOT be pinned or overridden.

#### Scenario: Remediation uses the least-invasive rung

- **WHEN** a flagged package is identified in the resolved tree
- **THEN** the applied fix is the first rung that removes the alert: in-range update, else direct-dep bump, else override — and an override is documented with the alert it fixes (in the manifest test's comments)

#### Scenario: Peers stay ranges

- **WHEN** the manifest is inspected after remediation
- **THEN** `@opencode/plugin`, `solid-js`, `@opentui/core`, and `@opentui/solid` remain peerDependencies with range specifiers, unmodified by remediation

#### Scenario: Remediation passes the release gate

- **WHEN** a dependency change lands
- **THEN** the existing release gate (`bun test` + `tsc --noEmit`) runs before any publish, blocking a breaking override from shipping

### Requirement: Releases publish with npm provenance

Publishing a GitHub Release SHALL publish the package with npm provenance attestations via GitHub Actions OIDC (`id-token: write`). Pushes and draft releases SHALL NOT publish, unchanged from the existing release-triggered publish flow.

#### Scenario: Published version is attested

- **WHEN** a GitHub Release passes the test and typecheck gate and is published to npm
- **THEN** the published version carries provenance verifiable via `npm audit signatures`

#### Scenario: Provenance does not weaken the gate

- **WHEN** the test suite or typecheck fails on a release
- **THEN** nothing is published, with or without provenance configured

### Requirement: README documents accepted-risk alerts

The published README SHALL contain a security-posture note explaining that the plugin spawns the `openspec` CLI (Socket's shell-access alert fires by design) and that recently-published and unpopular-package alerts decay with age and adoption, linking to the package's Socket page.

#### Scenario: Security posture reaches the consumer

- **WHEN** a consumer reads the published README
- **THEN** a security note names shell access as by-design, states the decay behavior of the age/popularity alerts, and links to the Socket analysis page

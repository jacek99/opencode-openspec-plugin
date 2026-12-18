# plugin-distribution Specification

## Purpose
Distribution of the plugin as a published npm package: a user registers it
with the single OpenCode-native command `opencode plugin add opencode-openspec`,
the installed package works with no manual steps, and releases are published
reproducibly from the repository by publishing a GitHub Release.

## Requirements

### Requirement: One-command registration via opencode plugin add
The plugin SHALL be published to npm as the public, non-private package `opencode-openspec`, with export entry points for both parts (`.` for the server part, `./tui` for the TUI part), so that `opencode plugin add opencode-openspec` installs the package and registers it in OpenCode's global configuration with no cloning, copying, bundling, or config editing.

#### Scenario: Install and load
- **WHEN** a user with OpenCode 2.x runs `opencode plugin add opencode-openspec` and then starts or reloads OpenCode in a project with an OpenSpec root
- **THEN** both plugin parts load and the sidebar shows the project's active proposals

#### Scenario: Project without OpenSpec
- **WHEN** OpenCode runs in a project without an OpenSpec root while the package is globally installed
- **THEN** the plugin renders nothing and reports no error

### Requirement: Self-sufficient installed package
The published package SHALL declare every runtime import the OpenCode host does not provide as an installable dependency, so a fresh install needs no post-install step. `@opencode/plugin`, `solid-js`, `@opentui/core`, and `@opentui/solid` SHALL remain peerDependencies (host-provided); `effect`, imported by the Effect-form server part, SHALL be a regular dependency.

#### Scenario: effect resolves from the installed package
- **WHEN** the installed package's server part imports `effect`
- **THEN** it resolves from the package's own installed dependencies, without relying on host module aliasing

#### Scenario: Clean-environment install
- **WHEN** the package is installed by `opencode plugin add` into an environment with OpenCode but no prior copies of the plugin
- **THEN** both parts load with no missing-module errors and no manual dependency installation

### Requirement: Release-triggered publish gated on the test suite
Publishing a GitHub Release (full release or pre-release) SHALL trigger CI that runs the plugin's test suite and typecheck under the repo-pinned bun and, only when both pass, sets the package version from the release tag (a leading `v` is dropped) and publishes the subdirectory package `.opencode/plugins/openspec/` to npm. Pushes and draft releases SHALL NOT publish. A pre-release SHALL be published under the npm dist-tag `prerelease`, so a plain install keeps getting the latest full release.

#### Scenario: Green gate publishes
- **WHEN** a GitHub Release tagged `v0.2.0` is published and the test suite and typecheck pass
- **THEN** the workflow publishes the package to npm as version 0.2.0

#### Scenario: Red gate blocks publishing
- **WHEN** a GitHub Release is published and the test suite or typecheck fails
- **THEN** the workflow fails without publishing anything to npm

#### Scenario: Release tag is not a version
- **WHEN** a GitHub Release is published whose tag is not a version number once the leading `v` is dropped
- **THEN** the workflow fails without publishing anything to npm

#### Scenario: Pre-release is not the default install
- **WHEN** a GitHub Release tagged `v0.2.0-rc.1` is published and marked as a pre-release
- **THEN** version 0.2.0-rc.1 is published under the `prerelease` dist-tag and `latest` still points at the newest full release

#### Scenario: Ordinary pushes and drafts do not publish
- **WHEN** commits or a tag are pushed, or a release is saved as a draft
- **THEN** no publish job runs

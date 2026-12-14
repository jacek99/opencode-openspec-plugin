# Tasks

## 1. Scaffold

- [x] 1.1 Pin dev-time bun: run `mise use bun@latest` (creates `mise.toml`); verify `mise exec -- bun --version` prints the pinned version.
- [x] 1.2 Create package at `.opencode/plugins/openspec/`: `package.json` (name `opencode-openspec-plugin`, `.` export → `src/index.ts`, `@opencode/plugin` as devDependency and as `peerDependencies` `>=2` (OpenCode-2.x-only enforcement), `bun test` script), `tsconfig.json`, and a minimal `src/index.ts`; verify `bun install` succeeds and `bunx tsc --noEmit` is clean.
- [x] 1.3 Make the server part load: `src/index.ts` exports `Plugin.define({ id: "openspec" })` via `@opencode/plugin`; verify launching OpenCode in this repo starts with no plugin load errors.

## 2. Version probe and runner

- [x] 2.1 Implement the CLI-exec seam (injected exec function, default `Bun.spawn` wrapper returning `{stdout, exitCode}`) and the session version probe: `openspec --version` once at plugin init, parse `^\d+\.\d+\.\d+$`, usable range `[1.11.0, 3)` held as session state exposed to later layers, probe failure or out-of-range → session `cli-unavailable`, probe result logged once at init; verify `bun test` passes with injected stubs for probe-success, probe-failure, and out-of-range cases.
- [x] 2.2 Implement `openspecRunner`: parallel `list --json` + `status --all --json` through the seam, join on `name` ↔ `changeName`, return `{kind:"ok", proposals}` typed per the spec's model, CLI sort kept (most-current first); verify `bun test` multi-change case passes with fields and order asserted.
- [x] 2.3 Implement error normalization: `no-root` from the `list` envelope's `status[].code no_openspec_root` (exit 1), empty root → ok with zero proposals, spawn failure/malformed JSON → `cli-unavailable`; verify `bun test` no-root, empty, and malformed cases pass.

## 3. Cross-major coverage and docs

- [x] 3.1 Add inline payload tests quoting `research/openspec-cli-1.17.0-contracts.md` (including `missingDeps[]`/`archived` extras) and `research/openspec-cli-2.0.0-contracts.md` through the same runner path; verify `bun test` passes for both payload sets unchanged.
- [x] 3.2 Write the README quickstart: clone into `.opencode/plugins/`, `bun install`, `bun test`, the OpenCode 2.x requirement, supported CLI range `>= 1.11.0 < 3`, and the `/reload` note after installing the openspec CLI; verify each documented command runs as written.
- [x] 3.3 Amend all four of docs/MVP.md's CLI-floor mentions to the new supported range — the error-table row, the "Minimum supported CLI" line, the acceptance criterion's README requirement, and the "openspec CLI < 2.0.0" clause in Out of scope; verify no remaining MVP text contradicts `specs/proposal-data/spec.md`.

## 4. Integration and review

- [x] 4.1 End-to-end check: launch OpenCode in this repo and confirm the plugin loads and the init log shows the probed CLI version; run `/reload` and confirm the log shows a fresh probe; verify no unexpected console output.
- [x] 4.2 Review the finished code with the ponytail-review skill and address every finding; verify the review reports no unresolved issues.
- [x] 4.3 Review the finished code with the caveman-review skill and address every finding; verify the review reports no unresolved issues.

## Workflow follow-up

- Implement the tasks in an apply session (`openspec apply` / opsx workflow), not in the explore session.
- After tasks 1–4 pass: run `openspec verify`, then archive via `openspec archive --change "plugin-scaffold-data-layer"`.

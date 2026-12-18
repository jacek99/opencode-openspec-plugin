# Tasks
## 1. Publishable package manifest
- [x] 1.1 Edit `.opencode/plugins/openspec/package.json`: remove `"private": true`, rename package to `opencode-openspec`, move `effect` to dependencies as `^4.1.0` and delete its devDependencies entry, keep the four host peers (`@opencode/plugin`, `solid-js`, `@opentui/core`, `@opentui/solid`) in peerDependencies, and add `files: ["src", "README.md"]` — verify with `mise exec -- bun install && mise exec -- bun test` (install stays green, no resolution errors)
- [x] 1.2 Add a manifest contract test (`.opencode/plugins/openspec/src/package-manifest.test.ts`) asserting package.json: not private, name `opencode-openspec`, `effect` in dependencies, the four host peers present in peerDependencies, exports `.` and `./tui` — verify with `mise exec -- bun test src/package-manifest.test.ts`

## 2. Publish workflow
- [x] 2.1 Create `.github/workflows/publish.yml` triggered on `release: types: [published]` that, in `.opencode/plugins/openspec/`: `actions/setup-node` with `registry-url: https://registry.npmjs.org`, `mise exec -- bun install`, `mise exec -- bun test`, `mise exec -- bun tsc --noEmit`, a stamp step running `npm version "${TAG#v}" --no-git-tag-version --allow-same-version` with `TAG` = `github.event.release.tag_name`, then `npm publish` (dist-tag `prerelease` for a GitHub pre-release, `latest` otherwise) with `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` — verify by reading the workflow: it has no `push` trigger, every gate step precedes the stamp step, and the stamp step precedes publish in the same job
- [x] 2.2 Add a workflow contract test (`.opencode/plugins/openspec/src/publish-workflow.test.ts`) asserting `publish.yml`: it is triggered only by a published GitHub Release, no step is conditional or allowed to fail, the install/test/typecheck gate and the stamp step precede `npm publish` in the same job, the stamp drops the leading `v` from the release tag, and publish uses the `prerelease`/`latest` dist-tag with `NPM_TOKEN` — verify with `mise exec -- bun test src/publish-workflow.test.ts`

## 3. Documentation
- [x] 3.1 Document the install: in `.opencode/plugins/openspec/README.md` make `opencode plugin add opencode-openspec` the primary install (local copy stays as the development path) and note that a checkout keeping the local copy plus a global install has one of them fail with `plugin ID opencode-openspec is already registered`; in the root `README.md` add the same one-liner as an Install line — verify both files show the command exactly as the spec delta names it
- [x] 3.2 Update the three places that still defer publishing: the `docs/MVP.md` scope line ("local install only … npm publish deferred"), the `docs/MVP.md` non-goals list ("npm publish"), and the project context in `openspec/config.yaml` ("npm publish deferred") — verify `grep -n "npm publish" docs/MVP.md openspec/config.yaml` returns no deferred or out-of-scope wording

## 4. Final integration check
- [x] 4.1 Run the full gate as CI will: `mise exec -- bun install && mise exec -- bun test && mise exec -- bun tsc --noEmit` in `.opencode/plugins/openspec/` — verify all pass with zero failures

## 5. Final automatic reviews
- [x] 5.1 Run the ponytail-review skill over the finished diff and address every finding it reports — verify the review reports no unresolved issues
- [x] 5.2 Run the caveman-review skill over the finished diff and address every finding it reports — verify the review reports no unresolved issues

## Workflow follow-up
- Before the first Release, rehearse the install from a pushed branch (deferred from this change's tasks on 2026-12-18): run `opencode plugin add 'github:<owner>/<repo>#<branch>::path:.opencode/plugins/openspec'`, start OpenCode in a project with an OpenSpec root that has no local copy of the plugin, confirm the sidebar lists proposals and the server log shows no missing-module errors, then run `opencode plugin remove` on it.
- Add the `NPM_TOKEN` secret to the GitHub repo before the first GitHub Release: a granular access token with publish rights that bypasses two-factor authentication, because CI cannot answer an npm OTP prompt.
- Name each Release tag `v<version>` (for example `v0.2.0`): the tag is the npm version, and a tag that is not a version fails the publish job.
- Archive the change after the reviews pass, then verify the archived result.

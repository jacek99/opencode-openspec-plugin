# Proposal

## Why

A whole-project audit found five reproducible mismatches between the plugin and its durable contracts despite a green test suite: disabled worktrunk integration still creates worktrees, CLI compatibility failures are not enforced, failed queued launches swallow a retry, malformed CLI fields pass as valid data, and an absent-proposal mark can remove the only most-current marker.

The user confirmed one combined change for these five runtime findings. The release-tag build-metadata edge case and README drift are excluded as separate follow-ups.

## What Changes

- Make the worktrunk disable toggle suppress creation and session moves for both in-memory and persisted-off states.
- Enforce the session-assumed CLI startup probe so unsupported versions and failed probes produce `cli-unavailable` instead of polling proposal data.
- Clear a queued launch when its prompt is rejected so the first idle click retries it; preserve dedupe for successfully queued launches.
- Reject malformed CLI envelope and proposal field shapes as `cli-unavailable` rather than relying on TypeScript casts.
- Ignore live marks whose names are absent from the fetched proposal list when selecting most-current; use the newest remaining matching mark or the first proposal.
- Add focused headless regression tests for every repaired path and run the full test and typecheck gates.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `proposal-sidebar`: a rejected queued launch is no longer considered still queued, so the next eligible click retries it immediately.
- `proposal-state`: most-current selection ignores marks for proposals absent from the current fetch, preserving exactly one marker whenever proposals exist.

## Impact

- `.opencode/plugins/openspec/src/worktrunk.ts` and `worktrunk.test.ts`
- `.opencode/plugins/openspec/src/index.ts` and the poller/CLI wiring tests
- `.opencode/plugins/openspec/src/runner.ts` and `runner.test.ts`
- `.opencode/plugins/openspec/src/launcher.ts` and `launcher.test.ts`
- `.opencode/plugins/openspec/src/state.ts` and `state.test.ts`
- Existing `worktrunk-integration` and `proposal-data` requirements already cover their repairs and need no requirement changes.
- No public API, dependency, distribution, release-tag, or README changes.

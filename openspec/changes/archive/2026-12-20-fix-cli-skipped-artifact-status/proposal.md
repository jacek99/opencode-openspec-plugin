# Proposal

## Why

The plugin's runner validates CLI-reported artifact statuses against a fixed
allowlist — `done | ready | blocked` (`runner.ts`) — and answers
`cli-unavailable` for anything else. The openspec CLI legitimately reports
`skipped` for a change whose `.openspec.yaml` sets `skip_specs: true` (verified
live: `status --all --json` shows that change's specs artifact as `skipped`).
One such change makes every poll fail validation, so the whole sidebar shows
the "OpenSpec CLI unavailable" error row while the CLI is installed and
healthy — observed 2026-12-20, and every future `skip_specs` change would
brick the panel the same way.

## What Changes

- The runner accepts `skipped` as a known artifact status and carries it as
  reported (its own "Proposal model" contract already mandates that — the
  current rejection violates it). Genuinely unknown statuses keep failing
  closed: that drift detector stays.
- State derivation treats a `skipped` artifact as satisfied — it counts like
  `done` for the planning-artifacts readiness rule, so a `skip_specs` change
  shows `ready-to-apply` once its other planning artifacts are done, instead
  of staying `drafting` forever. Task-completion paths are unchanged.
- Grilling decision recorded:
  - Q1 (semantics): `skipped` = a satisfied artifact (counts like `done` for
    readiness); the fail-closed contract for unknown statuses stays.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `proposal-state`: the "Skill-driven state ladder" requirement is extended —
  a `skipped` planning artifact counts as satisfied, so the
  "all four planning artifacts are done" rule reads "done or skipped".

`proposal-data` needs no delta: its existing "Proposal model" requirement
already mandates artifacts "carried as reported, without state interpretation" —
the runner rejecting a reported status is the violation; this change brings the
code into compliance with the existing requirement.

## Impact

- Code: `runner.ts` (status type + allowlist) and `state.ts` (readiness
  predicate). Rendering, RPC, worktrunk, and the poller are untouched.
- Tests: `runner.test.ts` and `state.test.ts` updates — `skipped` parses and
  counts as satisfied; an unknown status still yields `cli-unavailable`
  (project testing rule: headless, no TTY).
- Risk: minimal — one new CLI-contract value and one satisfied-status case;
  the fail-closed behavior that catches CLI contract drift is unchanged.

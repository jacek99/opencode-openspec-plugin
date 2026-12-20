# Design

## Context

The runner validates artifact statuses against a fixed allowlist
(`done | ready | blocked`, `runner.ts`) and turns any other value into a
`cli-unavailable` fetch outcome — the documented fail-closed drift detector.
The openspec CLI legitimately reports `skipped` for a `skip_specs` change, so
that value must join the known set, and the state ladder's
"all four planning artifacts are done" readiness rule must treat it as
satisfied. Grilling Q1 settled both: `skipped` = satisfied; unknown statuses
still fail closed.

## Goals / Non-Goals

**Goals:**

- A `skip_specs` change parses like any other change and reaches
  `ready-to-apply` once its other planning artifacts are done.
- Unknown artifact statuses keep failing closed to `cli-unavailable`.

**Non-Goals:**

- No schema/wire changes, no rendering changes, no poller changes.
- No new capability for `skipped` tasks or proposal-level fields — the CLI
  contract for artifacts is fixed; only statuses vary.

## Decisions

1. **Accept `skipped` in the runner.** Add it to the artifact-status type and
   the allowlist; the value is carried as reported (proposal-data's
   "Proposal model" contract already mandates that). No interpretation at
   this layer.
2. **Treat `skipped` as satisfied in `state.ts`.** The readiness predicate
   ("every core artifact is done") becomes "done or skipped"; tasks remain
   the `ready-to-archive` driver exactly as today. Rationale: `skipped` is
   the CLI's way of saying "this artifact is intentionally absent" — a
   satisfied state, not an error.
3. **No separate skip handling for task statuses.** Task statuses have their
   own contract (`complete`/`in-progress`/…); the CLI does not emit
   `skipped` there. If it ever does, the runner's fail-closed behavior
   surfaces it deliberately (grilling Q1).

## Risks / Trade-offs

- [A future CLI renames `skipped`] → the fail-closed allowlist still catches
  it: the panel degrades loudly, which is the drift detector working as
  designed.
- [Treat-satisfied could mask a real missing artifact] → `skipped` is set
  explicitly by the change author in `.openspec.yaml`; the CLI reports it,
  the plugin trusts the CLI's report like every other status.

## Migration Plan

None — no data, no protocol, no config. Rollback is reverting two files.

## Open Questions

None.

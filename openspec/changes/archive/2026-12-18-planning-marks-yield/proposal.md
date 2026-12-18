# Proposal

## Why

Issue #36: a change captured through the CLI — exactly what the bundled `openspec-explore` skill's Create rules prescribe (`openspec new change`, then writing artifacts) — pins its sidebar row at `Exploring...` for its whole life. No proposing signal exists without a proposing skill selection, and a live planning mark overrides the durable ladder unconditionally, so `Ready to apply` never surfaces even after planning completes. Dogfooded live on 2026-12-17/18: the row for `click-on-ready-action` sat at `Exploring...` while `openspec list --json` reported `status: "in-progress"` — the durable ladder has said `ready-to-apply` since the four artifacts landed, and the pinned mark hid it.

## What Changes

- **New-change bind promotes the mark to proposing.** A `new change "<name>"` shell bind sets the session mark's phase to `proposing` — creating a change is proposing; a `--change` command still binds without promoting. Covers defect A (never `Proposing...` during CLI capture).
- **Planning marks yield at the durable gate.** A live `exploring`/`proposing` mark wins only over a `drafting` row; when the durable ladder reads `ready-to-apply` or `ready-to-archive`, the durable state wins — the row flips within one poll tick (~10 s) of the last artifact landing, even while the session stays live. Covers defect B (`Ready to apply` never surfaces).
- Grilling answers (per config rule): the diagnosis round presented both defects with this two-fix sketch and a recommended capture path; the user accepted it in one question (issue #36 + this change, "Issue + new change"). No open design questions remained — promotion scope (any phase, newest intent wins) and yield scope (any non-drafting durable state) were both stated in the accepted sketch.
- Non-goals: no UI/rendering changes (`tui.tsx` untouched); `applying`/`verifying`/`archiving` overrides unchanged; skill detection unchanged; unbound activity unchanged; the sidebar launcher lives in the parallel change `click-on-ready-action`.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `proposal-state`: `Skill mark binding` gains the new-change promotion (two added scenarios, existing ones kept); `Skill-driven state ladder` planning marks yield at the durable gate — the two "overlays the ladder" scenarios are scoped to drafting rows and a yield-at-gate scenario is added.

## Impact

- Code: `src/skills.ts` (`matchChangeArg` exposes whether the bind created the change; `createSessionBinder` promotes before binding), `src/state.ts` (`markedState` planning phases yield to any non-drafting durable state). `poller.ts`, `index.ts`, `tui.tsx` unchanged — promotion reuses the existing `markSkill` + `bindSession` pair.
- Tests: `state.test.ts`, `skills.test.ts`, `poller.test.ts`.
- Parallel active change `click-on-ready-action` (`tui.tsx`, `openspec/config.yaml`) — no file overlap.
- Tracking: issue #36.

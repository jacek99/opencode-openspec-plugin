# Design

## Context

Today only Apply is session-aware: `apply.ts` subscribes to `session.skill.activated`
for `openspec-apply-change`, and `poller.ts` keeps per-session apply marks
(`applySessions`: first `--change` bind, 10-min activity grace, execution-open
liveness). All other states come from a file-derived ladder in `state.ts`
(`CORE_ARTIFACTS = [proposal, specs, tasks]`, design excluded). Archive already
has its own command-driven marks in `archive.ts` (`matchArchiveStart/End`).
Live verification revealed those subscriptions were dead: `session.skill.activated`,
`session.execution.*`, and `session.shell.*` never existed in the OpenCode v2
API (unknown event names are silently ignored), so marks never fired in any
build. The v2 signals are the prompt-admission hook (`ctx.session.hook("prompt")`,
carrying the prompt's selected `skills`) and the tool hooks
(`ctx.tool.hook("execute.before"/"execute.after")`).
See proposal.md - Why for the motivation; the specs carry the full behavior
contracts.

The redesign generalizes the apply mark model to every lifecycle phase. The
grilling decisions are recorded in proposal.md - Decisions from grilling (Q1-Q9).

## Goals / Non-Goals

**Goals:**

- One phase mark per session, set by the newest lifecycle skill selection,
  replacing the previous mark (proposal.md Q3, Q9).
- A durable file-derived ladder that every overlay expires into (Model A).
- Reuse of the existing machinery: command walker, TTL model, archive marks,
  poller reconciliation, tool hooks.

**Non-Goals:**

- No durable on-disk state written by the plugin (Model A explicitly rejected
  a marker file; marks stay in memory, Q1).
- No change to `runner.ts` (list/status join), RPC shape beyond one added
  field, poll cadence, footer width logic, or archive completion detection.
- No parsing of the prompt `text` field for binding (Q3).

## Decisions

**1. `apply.ts` becomes `skills.ts` with a phase map.**
Replace the `APPLY_SKILL_NAME` constant with `SKILL_PHASES: Record<string,
Phase>` containing the eight lifecycle skills: explore -> `exploring`; the five
authoring-family skills -> `proposing`; apply -> `applying`; verify ->
`verifying`. The invocation signal is the prompt-admission hook:
`ctx.session.hook("prompt")` hands `createPromptHandler` the prompt's selected
`skills` ids; the last lifecycle id in the array wins, and unmapped ids are
ignored. Admission hooks are location-scoped, so the old directory check and
session routing are gone. The two archive skills are excluded because archive
marks stay command-driven — they run `openspec instructions archive --change`
as their entry point, which `matchArchiveStart` already detects, Q3. The sync,
onboard, and router skills are also excluded and ignored.
Alternative: session event subscriptions — rejected, `session.skill.activated`
and friends never existed in the v2 API (silently ignored, verified live).

**2. `poller.ts` generalizes `applySessions` to `sessionMarks:
Map<sessionID, {phase, activatedAt, bound?, lastActive}>`.**
Applying and verifying activations inherit the previous entry's binding (an
activation never drops the row to the durable ladder); exploring and proposing
reset it unbound. Binding is bind-or-rebind: a name-bearing command binds an
unbound mark and rebinds when the name differs; the only new parser
is positional `openspec new change "<name>"` (a few lines next to `matchChangeArg`
in the same command walker). Liveness keeps its shape: the mark is live while
its session has an open tool call (an `execute.before` whose `execute.after`
has not arrived) or activity within `MARK_TTL_MS` (10 min). A verifying mark
also rests when its session fires `experimental.idle` (verify ends with its
turn, item (h); typed in `@opencode/plugin` 2.6.3, and the 10-min TTL
backstops interrupted or failed turns, which idle skips). Archive marks stay
name-keyed with their touch time and join the same latest-wins comparison
(Q7). Every mark is still dropped when its proposal vanishes from the fetch,
so a recreated change never inherits marks.
Alternative: per-phase TTLs — rejected, one grace model is less code and
the specs require no phase-specific expiry.

**3. `state.ts` derives: durable ladder first, overlay after.**
Ladder (first match): tasks complete -> `ready-to-archive`; tasks in progress ->
`ready-to-apply`; no tasks + all 4 artifacts done (`CORE_ARTIFACTS` grows to
include `design`, Q5) -> `ready-to-apply`; otherwise -> `drafting`.
Overlay: for each proposal take the live bound mark with the newest
`activatedAt` (archive marks compete by touch time); `applying` + tasks complete
-> `ready-for-verification` (Q1 Model A: that state is session-transient).
Unbound exploring/proposing marks never touch proposals; the snapshot gains
`activity?: {phase: "exploring" | "proposing"}`, carrying the newest live
unbound mark, and the TUI renders it as the detached row.
Alternative: priority ladder between conflicting phases — rejected (Q7 chose
newest-activation-wins).

**4. `tui.tsx` renders the new contract with the existing components.**
`stateLabel` map grows to the 9 settled strings (`Drafting` through
`Exploring...`, Q-settled labels). The detached activity row reuses
`proposalRow`'s text composition without a bar or marker. Most-current flag
moves into the snapshot: newest live bound mark wins, CLI order (newest
`lastModified`) as fallback (Q8). Footer/counter rules follow the
proposal-statusbar spec; no new components.

**5. Tests extend the existing per-module files.**
Same layout as today (`apply.test.ts` -> `skills.test.ts`, plus state, poller,
tui.render): fixture prompt events per phase, bind/reset scenarios, ladder and
conflict derivations, expiry-to-ladder, render assertions for labels, detached
row, most-current. No new harness.

## Risks / Trade-offs

- [Skill names are matched by string; renames in OpenSpec skills break marks
  silently] -> Mitigation: marks expire to the durable ladder in 10 min, the
  UI self-corrects; `SKILL_PHASES` is one table to update.
- [Only real user prompts run the admission hook; synthetic, shell, and
  compaction messages never mark] -> acceptable: lifecycle skills are invoked
  by user prompts.
- [Bare-command shortcut: `npx openspec ...` / full-path invocations never
  bind, same as today] -> Mitigation: documented `shortcut:` comment; the 10 s
  poll still reflects file progress, only the live overlay is missed.
- [Same-proposal multi-session conflicts resolved by timestamps] -> rare in
  practice; behavior is specified (latest wins) and tested, not guessed.
- [Completed-but-never-verified changes rest at `Ready to archive` after a
  restart] -> accepted explicitly in Q1 (Model A trade-off).
- [Detached `Proposing...` row lives only seconds before binding] -> cost of
  Q9's uniform rule; it renders identically to `Exploring...`, no extra code.

## Migration Plan

Pure in-memory + rendering change: no data, config, or CLI migration. Deploy
is a plugin reload; rollback is reverting the commit. Specs sync at archive
time replace the three modified capabilities in one pass.

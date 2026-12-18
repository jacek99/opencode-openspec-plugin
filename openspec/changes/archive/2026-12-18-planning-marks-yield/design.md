# Design

## Context

See proposal.md for the motivation (issue #36). The surfaces the fix rides on, verified in source this session:

- `skills.ts`: `createPromptHandler` maps selected skill ids to phases at prompt admission (`SKILL_PHASES`) and calls `poller.markSkill`. `matchChangeArg(command)` extracts the first change name from `new change <name>` (positional) or `--change <name>`; `createSessionBinder({ bind })` invokes `bind(sessionID, name)` for agent shell tool calls, wired in `index.ts` through `createToolEventHandler`'s `onShellCommand`.
- `poller.ts`: `markSkill` sets the session mark — applying/verifying inherit `prev.bound`, exploring/proposing start unbound; `bindSession` binds an unbound mark and rebinds on a differing name.
- `state.ts`: `deriveState` prefers the newest live bound mark per row via `markedState`; the file-only ladder lives in `durableState` (in-progress tasks or all four artifacts done → `ready-to-apply`).

The dogfood failure: explore-mode capture (the bundled `openspec-explore` skill's Create rules) runs `openspec new change` with no proposing skill ever selected, so the exploring mark binds but never advances; and `markedState` lets planning marks beat the durable ladder unconditionally, so `ready-to-apply` never surfaces while the session's tool-call heartbeats keep the mark live.

## Goals / Non-Goals

**Goals:**
- A CLI-captured change reads `proposing` during planning and `ready-to-apply` within one poll tick of the last artifact landing, with the session still live.
- No new state, no subscriptions, no UI changes — the mark machinery's existing inputs (skill activations, shell commands, poll ticks) already carry everything needed.

**Non-Goals:**
- No change to skill detection, unbound activity, mark liveness/TTL, archive marks, or the most-current `▸` rule.
- No rendering changes (`tui.tsx` untouched); the sidebar launcher is the parallel change `click-on-ready-action`.

## Decisions

- **D1 — promotion reuses the activation path.** `matchChangeArg` returns `{ name, created }` instead of a bare name (`newChangeNameTokens` already knows which shape matched; `--change` → `created: false`). `createSessionBinder` gains an optional `markSkill` callback: when `created`, it calls `markSkill(sessionID, "proposing")` BEFORE `bind(sessionID, name)`; `index.ts` passes `poller.markSkill`. Zero poller changes — `markSkill` already implements "proposing starts unbound, then the name-bearing command binds", so the promotion is behaviorally identical to a real proposing activation, and it inherits that path's tested semantics for free. Promotion applies whatever the previous phase was (newest intent): a session that creates a change is proposing now.
  - Alternative rejected: a `bindSession(sessionID, name, created?)` flag mutating the mark inside the poller — one fewer callback but a new conditional in poller state handling, and it would model creation as a bind side effect rather than as the activation it semantically is.
- **D2 — planning marks yield inside `markedState`.** Compute `durableState(proposal)` once; the `exploring`/`proposing` arms return the mark's phase only when the durable state is `drafting`, otherwise the durable state. Applying/verifying/archiving arms untouched — those phases reflect in-flight mutating work, not planning.
  - Alternative rejected: clearing planning marks when the fetch shows artifacts done — needs mark-state knowledge of fetch results (new coupling) and still misses the mid-apply reading case.
- **D3 — tests extend the three existing suites** (`skills.test.ts`, `state.test.ts`, `poller.test.ts`); no new fixture files. The end-to-end poller test reproduces the dogfood sequence: exploring-marked session → `new change` → proposing row; fetch lands all four artifacts → `ready-to-apply` with the mark still live.

## Risks / Trade-offs

- The two "overlays the ladder" scenarios are re-scoped to drafting rows (the unconditional overlay is reversed) and a yield-at-gate scenario is added → the delta documents it and archive-sync updates the main spec; nothing else claims the old behavior.
- `▸` (most-current) still follows a planning mark whose state yielded → most-current marks where attention is, not what the row says; deliberate, unchanged.
- An exploring session reading a mid-apply change via `--change` now shows that change's durable `ready-to-apply` instead of `exploring` → the row tells the actionable truth; the session's detached activity still reads exploring when unbound.
- Two emits per new-change command (`markSkill` then `bind`) → `publish` dedupes by snapshot key; no visible cost.

## Migration Plan

Additive and revert-safe: revert the two source edits (`skills.ts`, `state.ts`) and the machinery returns to pre-change behavior; no data or config to migrate.

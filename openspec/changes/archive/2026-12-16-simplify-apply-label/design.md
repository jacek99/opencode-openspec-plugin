# Design

## Context

`state.ts` already derives `applying` from a boolean per name (`applyMarks.has(name)`); the heartbeat machinery that *feeds* that set lives entirely in `poller.ts` (completed-task deltas between adjacent ok fetches, 10-min TTL sweep). Archive detection already established the event-driven pattern this change reuses: host/agent events → name-keyed marks → `deriveState` re-run over the cached fetch (`emitCurrent`), drop-on-vanish on poll ticks.

Host facts (verified in the installed `@opencode/schema`): `session.skill.activated` carries `{sessionID, id, name, text}` + optional `location.directory`; `session.execution.started/succeeded/failed/interrupted` exist; there is no skill-deactivated event and `Session.Info` exposes no active skills, so event-driven marks are the only path. Agent shell tool calls are seen via `ctx.tool.hook("execute.before"/"after")` with `sessionID` (verified on OpenCode 2.5.1); host shell events are the fallback.

## Goals / Non-Goals

**Goals:**
- `Applying...` reflects a live `openspec-apply-change` skill mark bound to a change name; `Ready to apply` is the resting label for every other `in-progress` row.
- Delete the heartbeat; keep the snapshot wire shape and `ProposalState` enum untouched.

**Non-Goals:**
- No new states, no footer/statusbar changes (they key off enum values and counts, not label text).
- No session-content parsing beyond `--change` token extraction (no message sniffing, no skill-text parsing).
- No MVP.md changes beyond the ladder/Applying paragraphs.

## Decisions

1. **`state.ts` stays as-is.** `stateOf`'s in-progress branch (`applying ? "applying" : "apply"`) never read task counts; only the flag's source changes. Update its stale comment. `tui.tsx` changes one label-map entry: `apply: "Ready to apply"`.
2. **Poller owns per-session apply state**, replacing the heartbeat block: `applySessions: Map<sessionID, {bound?: string}>` (set on skill activation, binding reset per activation) plus `openExecutions: Set<sessionID>` and a per-marked-session `lastActive` timestamp. Liveness is *computed*, never swept on a timer: a session's bound name is applying iff `openExecutions.has(id) || now - lastActive < 10 min`. The old `APPLY_TTL_MS` heartbeat sweep loop and its baseline bookkeeping are deleted; the only tick-time cleanup is drop-on-vanish (a session whose bound name is absent from a successful fetch is dropped, mirroring archive marks).
3. **Execution events alone gate liveness** — no `session.step.*` subscription needed. An open execution holds the mark through arbitrarily long single tasks; `execution.succeeded/failed/interrupted` starts the 10-min grace; any later `execution.started` in a marked session re-arms it (skills don't re-fire on "continue", so the session entry is sticky). This was the grilling-settled Q1 model.
4. **Binding reuses the tool-event path** (grilling-settled Q2). The existing agent shell tool handler already sees every command with `sessionID` and already tokenizes (`tokens`/`commandSegments` in `archive.ts`); extend it: when a shell call's first token is `openspec` and it carries a parseable `--change <name>` value and the session is apply-marked and unbound, bind. First bind per activation only — a later propose-phase `--change` in the same session cannot steal the binding. Host-shell commands don't bind (shortcut: hosts without tool events fall back to poll-only; the label then rests at `Ready to apply`, never a false positive).
5. **Skill-event handling lives in a new small `apply.ts`** (sibling of `archive.ts`, same shape: a factory returning a handler + unit tests): filter `data.name === "openspec-apply-change"`, directory via `location?.directory` falling back to the existing `sessionDirectory` lookup, then call `poller.markApply(sessionID)`. Execution events route straight into `poller` touch/open/close entry points — no parsing, so they stay in `index.ts` wiring.
6. **`index.ts`** extends its `ctx.event.subscribe` types with `session.skill.activated` + the four execution events (still inside the existing `ctx.event !== undefined` guard). All new poller entry points re-derive and publish via the existing `emitCurrent`.

## Risks / Trade-offs

- [`session.skill.activated` emission/name not runtime-verified on 2.5.x] → Mitigation: task 2.1 verifies it against the running host before apply-mark core work starts; worst case degrades to a permanent `Ready to apply` (no false `Applying...`).
- [Hosts without `ctx.event`] → no `Applying...` ever; accepted (same degradation class the archive fallback already documents).
- [Abandoned apply in a long-lived session re-arms on unrelated turns] → only the bound change flips; accepted residual from Q1.
- [Seconds of `Ready to apply` between activation and the first `--change` command] → accepted; the apply skill's first turn runs `openspec status --change`.
- [Plugin-reload wipes marks] → same as archive marks today; in-memory only.

## Migration Plan

None: plugin-internal behavior, wire-compatible snapshot, no data or config to move. Rollback = revert the commit; the deleted heartbeat tests return with it.

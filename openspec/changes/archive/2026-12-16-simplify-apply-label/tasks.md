# Tasks

## 1. Label rename

- [x] 1.1 In `.opencode/plugins/openspec/src/tui.tsx` change the stateLabel entry `apply: "Apply"` to `apply: "Ready to apply"`, and in `.opencode/plugins/openspec/src/state.ts` update the apply-state comment to say the label comes from the session skill mark; update the stateLabel expectations in `.opencode/plugins/openspec/src/tui.test.ts` to "Ready to apply"; verify with `bun test .opencode/plugins/openspec/src/tui.test.ts`
- [x] 1.2 Update `.opencode/plugins/openspec/src/tui.render.test.tsx` rendered frames (expanded and collapsed modes) to assert "Ready to apply" for apply-state fixtures; verify with `bun test .opencode/plugins/openspec/src/tui.render.test.tsx`

## 2. Runtime signal verification

- [x] 2.1 Before implementing the apply-mark core, use temporary event logging in a live OpenCode session to activate the openspec-apply-change skill and verify that the host emits `session.skill.activated` with `data.name === "openspec-apply-change"`; record the observed `sessionID` and directory payload for the handler fixtures, and stop to revise the design if the event or name differs

## 3. Apply-mark core

- [x] 3.1 Create `.opencode/plugins/openspec/src/apply.ts` with the skill-event handler factory: accept `session.skill.activated` events whose `data.name` is `openspec-apply-change`, match directory via `location?.directory` with fallback to `sessionDirectory(sessionID)`, and bind the session's mark to the change named by the first `--change` in an `openspec ... --change <name>` command, reusing `tokens`/`commandSegments` from `archive.ts`; unit-test bind, reactivation rebind, non-matching skill name, other directory, and no-binding cases in `.opencode/plugins/openspec/src/apply.test.ts`; verify with `bun test .opencode/plugins/openspec/src/apply.test.ts`
- [x] 3.2 In `.opencode/plugins/openspec/src/poller.ts` replace the heartbeat block (applyTicks map + TTL sweep at ~lines 114–123) with `applySessions: Map<sessionID, {bound?}>`, `openExecutions: Set<sessionID>`, and per-session `lastActive`, with liveness computed as `openExecutions.has(id) || now - lastActive < 10 min` (no timer sweep) and the only tick cleanup being drop-on-vanish of the bound change name; rewrite the heartbeat tests (~lines 430–553) in `.opencode/plugins/openspec/src/poller.test.ts` as mark-driven tests covering zero-completed-with-live-mark, interrupted-apply, quiet-window expiry, re-arm on later activity, and vanished-change-drops; verify with `bun test .opencode/plugins/openspec/src/poller.test.ts`
- [x] 3.3 Add execution-event liveness tests in `.opencode/plugins/openspec/src/poller.test.ts`: a started execution holds the mark past the 10-minute window, and succeeded/failed/interrupted start the grace period; verify with `bun test .opencode/plugins/openspec/src/poller.test.ts`

## 4. Host wiring

- [x] 4.1 In `.opencode/plugins/openspec/src/index.ts` extend the existing `ctx.event.subscribe` call with `session.skill.activated` and `session.execution.started/succeeded/failed/interrupted` (inside the current `ctx.event !== undefined` guard), wiring skill events to the new `apply.ts` factory and execution events to poller open-execution tracking; extend the existing `ctx.tool.hook` agent-shell path to pass marked sessions' first `--change` command to the apply binder; add a headless wiring test that sends a marked session's shell command through the tool hook and asserts the bound change reads applying; verify with `tsc --noEmit` and the full `bun test` run in `.opencode/plugins/openspec`

## 5. Docs

- [x] 5.1 Rewrite the state-ladder and Applying paragraphs in `docs/MVP.md` (~lines 41–52) to the mark-based rules (Ready to apply = in-progress with no live mark; Applying... = live mark on the bound change, held by open executions with 10-min grace); verify the wording matches the deltas in `openspec/changes/simplify-apply-label/specs/`

## 6. Runtime UI verification

- [x] 6.1 In a live OpenCode session with the finished plugin loaded, activate the openspec-apply-change skill and confirm the sidebar shows "Applying..." on the bound change while an execution is open or active, and "Ready to apply" otherwise

## 7. Final code review

- [x] 7.1 Run the ponytail-review skill over the finished diff and address every finding; verify a re-run reports no open issues
- [x] 7.2 Run the caveman-review skill over the finished diff and address every finding; verify a re-run reports no open issues

## Workflow follow-up

- Archive the change via the openspec archive workflow once review requirements are satisfied (syncs the deltas into `openspec/specs/`)

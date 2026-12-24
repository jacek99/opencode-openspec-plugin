# Proposal

## Why

Clicking a ready label (`Ready to apply` / `Ready to verify` / `Ready to archive`) starts the lifecycle turn, but that turn runs on the model of the **previous** turn instead of the model currently selected in the prompt. OpenCode resolves a turn's model from session state (`session.model ?? agent.info.model`, `packages/core/src/session/context.ts:224`), and only the TUI's own submit path commits the composer's selection to that state (`commitModel()` → `session.switchModel`, `packages/tui/src/component/prompt/index.tsx:1477-1481`). The plugin's click path calls `session.prompt` directly and skips the commit, so a user who switched to a cheaper model before clicking still pays for the previous, often more expensive one — and no "Switched to ..." notice appears, so the mismatch is invisible. (Upstream file:line citations verified against `anomalyco/opencode` dev @156ec7b.)

Why now: the fix is a small addition to the existing launcher, and the two host APIs it needs (`context.ui.model.current()`, `client.session.switchModel`) are already in the plugin's pinned `@opencode/plugin` / `@opencode/client` 2.6.x.

## What Changes

- A ready-label click commits the model currently selected in the prompt to the target session **before** the turn starts, so the launched apply/verify/archive turn runs on the model the user picked.
- The commit happens at click time for queued launches too (session mid-turn), so a queued turn runs on the selected model when it starts.
- A host that can start a turn but cannot carry the selection — no `ui.model.current()` or no `session.switchModel` — starts no turn and tells the user to run `/update` (a host older than the launcher contract, without `session.prompt`, keeps today's silent inert panel); a failing commit also starts no turn and surfaces the error. A turn never silently runs on a model the user did not pick.
- A prompt with no model selected launches as before (there is nothing to commit).
- No panel change: the ready labels look and behave exactly as they do today.
- README: one sentence stating that a click runs the turn on the model selected in the prompt.

Grilling-settled decisions, recorded per the project rule: commit-the-selection-before-prompt (the only mechanism the host API allows — the prompt payload has no model field); refuse-and-point-at-`/update` on a host without the APIs; refuse-and-toast on a failing commit; commit at click time for queued launches; launch-without-commit when the prompt has no selection; no panel surface; spec delta + README only.

## Capabilities

### New Capabilities

(none — the new behavior belongs to the existing sidebar panel capability)

### Modified Capabilities

- `proposal-sidebar`: the ready-label click contract gains the model selection — the launched turn runs on the model selected in the prompt, and a click that cannot carry that selection starts no turn.

## Impact

- Code: `.opencode/plugins/openspec/src/launcher.ts` — the launcher deps gain the prompt's model selection, the session model commit and a notify sink; the commit runs before the prompt and gates it. `.opencode/plugins/openspec/src/tui.tsx` — the slot closure wires those deps (the plugin already has a toast sink for the worktrunk toast).
- Host API: `context.ui.model.current()` (`{providerID, modelID, variant?}`) and `client.session.switchModel({sessionID, model: {id, providerID, variant?}})` — both present in the pinned 2.6.x SDKs; no new dependencies.
- Unchanged: the server half of the plugin (`index.ts`) never starts a turn; the footer fallback stays inert; panel rendering is untouched.
- Tests: `.opencode/plugins/openspec/src/launcher.test.ts` — spy-driven cases for the commit, both refusals and the no-selection fallback; CI's `bun test` + `tsc --noEmit` gate applies.

# Design

## Context

See proposal.md — Why for the motivation. The pieces this touches, all existing:

- `launcher.ts` owns the click: `createReadyActionLauncher(deps)` returns the click handler; `deps` carries `sessionID`, `prompt` (`client.session.prompt`), and `status` (`data.session.status`). It sends `text` + `skills` and owns the `(verb, change)` queue-dedupe map.
- `tui.tsx` builds that handler in the `sidebar.content` slot closure, where `context.client`, `context.data` and the slot's `sessionID` already live. The plugin already has a toast sink there (`context.ui.toast.show`) for the worktrunk toast.
- Host API (pinned `@opencode/plugin` / `@opencode/client` 2.6.3): `context.ui.model.current()` → `{providerID, modelID, variant?}` (the prompt's selection) and `client.session.switchModel({sessionID, model: {id, providerID, variant?}})`.
- Host behavior that makes the commit necessary: a turn's model is session state (`session.model ?? agent.info.model`, `packages/core/src/session/context.ts:224`), and only the TUI's own submit path writes that state (`commitModel()` → `session.switchModel`, `packages/tui/src/component/prompt/index.tsx:1477-1481`). The prompt payload has no model field, so the commit is the only lever (upstream file:line cites verified against `anomalyco/opencode` dev @156ec7b).

## Goals / Non-Goals

**Goals:**

- The launched apply/verify/archive turn runs on the model selected in the prompt.
- The click never starts a turn on a model the user did not pick: an uncarrable or failing commit stops the launch and says why.
- One code path for immediate and queued launches; the existing dedupe semantics unchanged.

**Non-Goals:**

- Surfacing the model in the panel, a new toast style, or any other rendering change.
- The composer's *agent* selection: the plugin API exposes no agent selection accessor (`ui.agent.current()` does not exist in `@opencode/plugin` 2.6.3), so that gap stays.
- Any change to the server half of the plugin, the footer fallback, the state ladder, or the CLI contract.

## Decisions

**D1 — Mechanism: commit the composer's selection to the session, then prompt.**
Before `session.prompt`, call `client.session.switchModel({sessionID, model: {id: modelID, providerID, variant}})` with `context.ui.model.current()`. This is the same write the TUI performs on a manual submit, so the server resolves the turn's model from the session exactly as it does for a typed message. Alternatives rejected: a model field in the prompt payload (the host's `Prompt` schema and `SessionPromptInput` have no model field — the server would ignore it), and a per-prompt model override (no such API exists).

**D2 — Sequencing: the commit is awaited before the prompt.**
The server reads the session's model when the turn starts, so a commit racing the prompt could lose. The click therefore awaits the commit and only then sends the prompt — one extra round trip before the turn appears.

**D3 — Queue dedupe: the key is registered synchronously, over the whole chain.**
The launcher's map is keyed `${verb}:${change}` and guards double-queueing. With an async commit in front of the prompt, the key is set at click time to the whole commit+prompt chain, so a second click on the same pair still adds nothing while the first is in flight. A chain that rejects (commit or prompt) releases the key, so the next click retries — the existing "rejected queued launches are retryable" behavior, now covering the commit step too.

**D4 — Capability detection: refuse the launch on a host that cannot carry the selection.**
The new deps are guarded at wiring time in the slot closure — the same construction-time guard `tui.tsx` already uses for `session.prompt` (`typeof x === "function" ? x : undefined`) — and the launcher refuses the click when either is missing: no turn starts and a toast tells the user to run `/update`. Guard order: the launcher's existing `sessionID`/`prompt` guard stays first, so a host older than the whole launcher contract (no `session.prompt`) keeps today's silent inert panel; the refusal toast applies only to a host that can start a turn but lacks the model APIs. The alternative — silently falling back to the previous model — would keep the token waste this change exists to remove, and the refusal is recoverable by the user in one command.

**D5 — A failing commit refuses the launch and surfaces the error.**
The commit is a precondition for "runs on the model the user picked"; when it fails, the click starts no turn and a toast carries the error. The next click retries (D3).

**D6 — Queued launches commit at click time.**
One path for both cases: the commit happens when the user clicks, so the queued turn runs on the selected model when it starts. If the user changes the selection between click and execution, the queued turn runs on the newer one (the server reads session state at turn start) — accepted.

**D7 — No selection means no commit.**
If the host API exists but the prompt has no model selected (`current()` returns `undefined`), there is nothing to commit; the click launches as before. Treating this like an out-of-date host would block the action while the model catalog loads.

**D8 — Shape: three new launcher deps, no new module.**
`LauncherDeps` gains optional `model()` and `switchModel(input)` deps plus a required `notify(message)` (the toast). The two `undefined` cases stay distinct: a dep that is `undefined` means the host lacks that API (refusal, D4), while a `model` dep that is present and returns `undefined` means the prompt has no selection (launch without a commit, D7). `tui.tsx` wires them from `context.ui.model`, `context.client.session` and `context.ui.toast` behind the D4 wiring-time guards; `launcher.ts` keeps its dependency-injected, host-free shape so the logic stays unit-testable. The launcher stays a pure function of its deps — no new state, no subscriptions.

**D9 — Toast wording.**
One short message each: for a host that cannot carry the selection, a message naming `/update`; for a failing commit, the error's own message.

## Risks / Trade-offs

- [The commit adds a network round trip before the turn starts] → Tens of milliseconds against a turn that runs minutes; the turn still starts, and the model is guaranteed correct.
- [The commit mutates session state, so the session's model becomes the composer's selection] → This is exactly what the TUI's next manual submit would write, so the user sees no divergence; the commit is idempotent server-side (`switchModel` returns early when the model is unchanged).
- [A queued launch runs on whatever the session's model is when it starts] → Accepted (D6); the user can re-select before it runs.
- [An out-of-date host loses the click action entirely] → Mitigated by the `/update` hint (D4); the plugin's devDep pins the host contract and `nightly-upstream-compat` covers the latest SDKs.
- [The selection belongs to the prompt of the session the sidebar renders] → The sidebar slot renders for the session route's session, so the selection and the clicked row's session are the same one.
- [Refusing a launch on a commit failure can block apply/verify/archive on a flaky connection] → Accepted (D5): the error is surfaced and the next click retries; a silent wrong-model run is worse.

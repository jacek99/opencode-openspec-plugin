# Task 1.1 notes: `session.synthetic` API shape and visibility semantics

Verified against the shipped sources of the running host version
(`@opencode/plugin`, `@opencode/protocol`, `@opencode/schema`, `@opencode/client`
in `.opencode/plugins/openspec/node_modules`).

## Exact API shape
- Plugin-side: `SessionDomain` includes `synthetic`
  (`@opencode/plugin/dist/promise/session.d.ts:235`).
- Input (`@opencode/client/dist/effect/api/api.d.ts:274`):
  `{ sessionID, id?, text, description?, metadata?, delivery?: "steer"|"queue", resume? }`
  → returns `SessionInbox.Synthetic`.
- HTTP route: `POST /api/session/:sessionID/synthetic`
  (`@opencode/protocol/dist/groups/session.js:337`).

## Semantics (from the protocol's own endpoint docs)
- Endpoint description: "Add a message the model reads as user input but the user
  didn't type, such as a notification. **Starts the agent unless resume is false** or
  the session has a staged revert." → our calls MUST pass `resume: false`; otherwise
  every pull notice would wake the agent and spend tokens.
- `description`: "Short label shown in the transcript instead of the full text."
  Without it, history messages are hidden from transcripts
  (`@opencode/plugin/dist/promise/session.d.ts:206-207`). With `resume: false` the
  item waits in the inbox for the next wake; it never wakes the Session and does not
  count as a prompt; the model reads the full `text` at the next wake.
- Transcript visibility: the shipped client inserts `session.synthetic` events into
  the session message list and materializes pending inbox synthetic items the same
  way (`@opencode/client/dist/chunks/service-version-fv48412q.js`:
  `case "session.synthetic"` / `materializeInboxMessage`) — so the notice (labelled by
  `description`) is visible immediately, before delivery.

## Live post
Attempted against the running host (127.0.0.1:4747): `/api/*` requires bearer
auth behind the pairing flow, so no scratch-session post was possible. Visibility
is therefore confirmed from the host's own protocol and client sources, which are
the contract the running host implements. D1's fallback (emitToast event) stays in
the plan and triggers only if the runtime host rejects the call or hides the label.

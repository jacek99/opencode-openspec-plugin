# Design

## Context

Removal today is client-initiated: the sidebar/footer action calls the
`removeWorktrunk` RPC, the server moves the session home, removes the worktree, and
returns `{ ok, message }`; the TUI shows the result as a toast (`onRemoveWorktrunk`
in `tui.tsx`). The user then sits in the moved session with the whole worktree
conversation still in context. See proposal.md — Why, and the spec delta for the
required behavior.

## Goals / Non-Goals

**Goals:**

- Land the user on the home screen after a successful removal, closing the removed
  session's tab first when tabs are enabled.
- Keep the change entirely in the TUI handler — server flow, RPC schema, and
  `worktrunk.ts` untouched.

**Non-Goals:**

- No `/new`-style session creation (rejected in the issue discussion: creates an
  orphan session and needs built-in command-ID reachability).
- No new toggle or configuration — removal is already explicit and deliberate.
- No reset on failed removals; no touching other flows (archive, toggle).

## Decisions

1. **Reset in the existing `onRemoveWorktrunk` `.then()`, gated on `result.ok`.**
   The RPC is the only production caller of removal, and its result already carries
   the success/failure split the reset needs. The server cannot navigate a client
   view, so a server-side reset would need a new event anyway — not worth it.
2. **Order: toast → close tab → navigate home.** The toast is global chrome and
   survives navigation, so the removal result stays visible on the home screen.
   `context.ui.tabs.close(props.sessionID)` targets the removed session even if the
   user switches tabs while the RPC is pending. It returns `false` when no tab
   matched — single-tab mode — and we navigate home regardless of that return value.
3. **`context.ui.router.navigate({ type: "home" })`** is the documented route for the
   session-less view (the `Route` union includes `{ type: "home" }`), so no command
   dispatch or session trickery is needed.

## Risks / Trade-offs

- [Navigate-to-home may not clear the active session on tabs-disabled hosts] →
  Verify first in implementation with a `testRender` frame assertion (fake router
  stub records the destination); the route type is documented, so this is a
  confirmation, not a fork.
- [Tab close might be more than client-local (deleting the session)] → The API docs
  describe tab operations as view management; confirm the moved session still
  appears in the session list after the reset. If it did delete, the spec's
  "history stays retrievable" scenario fails and we revisit.
- [RPC resolves after the server already moved the session home] → Safe by
  construction: `worktrunk.remove()` awaits the session move before returning
  `ok: true`, so the tab we close is already homed; nothing references the removed
  worktree directory afterwards.

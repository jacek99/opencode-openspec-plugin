# Proposal

## Why

After a worktrunk worktree is removed, the session is moved back to the home checkout
but keeps the entire worktree conversation in context — the user lands home carrying a
finished change's history instead of a clean slate. Tracked in
[jacek99/opencode-openspec-plugin#78](https://github.com/jacek99/opencode-openspec-plugin/issues/78).

## What Changes

- After a **successful** worktree removal (the `removeWorktrunk` RPC resolving
  `ok: true`), the TUI closes the removed session's tab (tabs-enabled hosts only) and
  navigates to the router's `home` route — the clean, session-less screen a user sees
  when opening OpenCode for the first time.
- Failed or refused removals change nothing: the session, its tab, and the removal
  label stay as they are and the existing failure toast reports why.
- The moved-home session is never deleted — its history stays available in the
  session list; the user is simply placed on the home screen.
- Design settled in the issue discussion: automatic (no new toggle — removal is
  already an explicit, deliberate action), and the close-tab-plus-home variant was
  chosen over `/new` (no session creation, no built-in command-ID reachability
  question, no tabs-disabled fallback needed).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `worktrunk-integration`: adds one requirement — a successful removal resets the
  TUI to the home screen, closing the removed session's tab first when tabs are
  enabled.

## Impact

- `.opencode/plugins/openspec/src/tui.tsx` — the `onRemoveWorktrunk` handler gains
  the post-success reset (`context.ui.tabs.close(props.sessionID)`,
  `context.ui.router.navigate({ type: "home" })`).
- `.opencode/plugins/openspec/src/tui.test.ts` — ordered call-log assertions for the
  reset and no-reset-on-failure cases.
- `.opencode/plugins/openspec/src/tui.render.test.tsx` — a wired click assertion that
  tab close receives the removed session ID before home navigation.
- No server-side changes: `worktrunk.ts`, the RPC schema, and the removal flow are
  untouched — the reset is purely client-local, after the RPC result arrives.
- No dependency changes: `ui.tabs.close` and `ui.router.navigate` already exist in the
  installed `@opencode/plugin` TUI API.

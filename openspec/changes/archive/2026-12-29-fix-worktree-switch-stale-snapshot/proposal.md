# Proposal

## Why

After a session switches to a new worktree, the sidebar shows a snapshot fetched by a *different* location's server instance (typically `$HOME` or the main checkout) — e.g. `No active proposals` for ~30s — until the new location's instance activates and its first `updated` event lands. Root cause: the TUI store filters `updated` events by project directory, but adopts any successful `get` result without checking which directory that snapshot came from, and stops retrying once a get succeeds. The user sees wrong data for the host's lazy location-activation window; `openspec list` in the worktree is correct the whole time.

## What Changes

- Every snapshot (all three kinds: `ok`, `no-root`, `cli-unavailable`) gains a `directory` field holding the project directory of the server instance that produced it, set where snapshots are built, so every exit (the `get` return, the worktrunk toggle/remove republishes, and the poller's own publish) carries it.
- The TUI snapshot store drops a `get` result whose `directory` is known and differs from the panel's current project directory — never displayed — and keeps retrying on the existing retry schedule until an applicable snapshot (get or event) arrives. When either directory is unknown, the result applies as before.
- The runtime snapshot guard (the RPC validators delegate to it) rejects a non-string `directory`; a snapshot without one stays valid, because a panel that cannot verify provenance must not go permanently empty.
- No render changes: until the first matching snapshot arrives the panel stays hidden (existing pre-first-snapshot behavior), then shows correct data. The footer item benefits automatically through the shared store.

Grilling answers driving this change:
- **Approach** (Q1): stamp the directory into the snapshot server-side and guard adoption in the TUI store (option 1), rather than filing a host bug only or adding a loading row. The plugin-side adoption bug is fixed regardless of which host dispatch path delivered the wrong snapshot.
- **Mismatch behavior** (Q2, settled by Q1): hide the panel and keep the existing 2s retry; never display wrong data marked "stale".
- **Field shape** (Q3): `directory` is required on all three snapshot kinds. Client and server ship in the same npm package, so no mixed-version window exists; a required field makes the guard reject malformed snapshots — the exact bug class being fixed. Review follow-up: strict rejection reversed — an old server process, or a panel without `context.location`, would leave the panel empty forever; see design.md Decisions 1 and 4.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `proposal-data`: new requirement — every snapshot carries the project directory of the server instance that produced it; the runtime guard rejects a non-string directory, and a snapshot without one stays valid with unknown provenance.
- `proposal-sidebar`: two new requirements — a fetched snapshot from another directory is discarded (unverifiable provenance applies as before), and discarding does not end the fetch cycle: the panel keeps fetching until an applicable snapshot arrives. The existing "Live snapshot updates" requirement is unchanged.

## Impact

- Code: `.opencode/plugins/openspec/src/state.ts` (Snapshot type, `isSnapshot`, `deriveState` builds the directory), `poller.ts` (threads the directory option), `index.ts` (passes `ctx.location.directory` to the poller), `tui.tsx` (store adoption guard + retry continuation). `rpc.ts` is unchanged — its validators delegate to `isSnapshot`.
- Tests: `state.test.ts` (all three kinds carry `directory`; the guard rejects a non-string one and accepts its absence), `poller.test.ts` (published snapshots carry the directory), `tui.test.ts` (store: mismatch rejected + retried; matching get adopted; mismatched get followed by matching `updated` event wins; unknown provenance adopted). No TUI render changes expected.
- Protocol/deployment: client and server ship in one package (`opencode-openspec`), so no version tolerance is needed; a pre-stamp server's snapshot stays valid and is applied as before.
- Known limit (out of scope): the host's lazy location activation still delays the *first* correct snapshot; the panel is hidden rather than wrong during that window.

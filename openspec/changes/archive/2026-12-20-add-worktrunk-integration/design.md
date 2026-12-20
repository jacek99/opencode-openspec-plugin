# Design: add-worktrunk-integration

## Context

The plugin is one server Effect module (`.opencode/plugins/openspec/src/index.ts`,
`Plugin.define`, id `opencode-openspec`) plus a TUI module (`src/tui.tsx`, SolidJS +
OpenTUI). Established pieces this design reuses:

- **Trigger:** `createSessionBinder` (`src/skills.ts:82`) already parses every shell tool
  call and returns `{ name, created }` for `openspec new change <name>` (`matchChangeArg`,
  `created: true` only for the positional new-change form). It is wired in
  `src/index.ts:79` via `ctx.tool.hook("execute.before")`.
- **Snapshot pipeline:** the poller (`src/poller.ts`) builds a `Snapshot`
  (`src/state.ts`: `ok | no-root | cli-unavailable`), published over RPC
  (`src/rpc.ts`: `openspecRpc`, event `updated`), consumed location-scoped by the TUI
  store (`createSnapshotStore`, `src/tui.tsx:30`). `get` (`src/index.ts:30`) and
  `onSnapshot` (`src/index.ts:61`) are the two stamping sites.
- **Palette command precedent:** `context.keymap.layer` with a `palette: true` command
  (`openspec.toggle-sidebar`, `src/tui.tsx:331`).
- **Persistence precedent:** directory-scoped storage blobs via
  `ctx.storage.get/set` (`marks:<directory>`, `src/index.ts:41`).
- **Process precedent:** `spawnCli` (`src/cli.ts`) — `Bun.spawn` with piped stdout; the
  plugin runs under Bun, so wt spawning follows the same pattern.
- **Server ctx hosts the worktree domain:** `ctx.worktree` (`@opencode/plugin` effect
  `plugin.d.ts:66`) extends the host Worktree API (`list`, `create`, `refresh`) — tier 1
  needs no new dependency; the worktrunk OpenCode plugin registers its strategy there.

All design questions were settled through grilling and are recorded in
`proposal.md` (tiered detection, in-worktree skip, palette-command toggle, tier 3 = off).

### Verified host contract

Verified against the installed devDep typings (`@opencode/plugin/dist/effect/*`,
`@opencode/client/dist/effect/api/api.d.ts`, `@opencode/schema/dist/*`) and the worktrunk
plugin source/docs (task 1.1):

- `ctx.worktree.list({ projectID })` → Effect of `Worktree.List` =
  `Array<{ directory: AbsolutePath; strategy?: string }>` — the `strategy` field exists
  on API list output (the plugin-side `WorktreeEntry`'s `type: "root" | "worktree"` is
  NOT part of it). The list reads the host's saved inventory only.
- `ctx.worktree.create({ projectID, from?, branch?, directory?, name? })` → Effect of
  `Worktree.Info` = `{ directory: AbsolutePath }`. The worktrunk strategy maps `<name>`
  to a new branch, picks the directory from its worktree-path template, and returns that
  path (it may differ from the suggested one). Without `from`/`branch`, the new branch
  starts from the default branch.
- `ctx.worktree.refresh({ projectID })` → Effect<void>: discovers worktrees across known
  checkout roots using all registered strategies — required after a tier-2 out-of-band wt
  spawn so the inventory records it.
- The strategy id is exactly `worktrunk`, registered by worktrunk's own OpenCode plugin;
  its strategy create runs `wt switch -y --create --no-cd --format json <name>`.
- `projectID` comes from `ctx.location.project.id`; `ctx.location.project.canonical` is
  the project's canonical main checkout (D6's skip test uses it).
- Tier-1 fallback route (kept): a fresh worktrunk-plugin install with no wt-created
  worktrees yet has no strategy-tagged inventory entry, so tier 1 also matches the
  worktrunk plugin id in `ctx.plugin.list()`.

## Goals / Non-Goals

**Goals:**

- Create a wt-managed worktree per new change and move the triggering session into it.
- One inline title marker + one toast as the user-visible surface; one palette toggle.

**Non-Goals:**

- No auto-install or config mutation of worktrunk (global side effects).
- No worktree removal, no cleanup of failed branches, no per-proposal config UI.
- No changes to `proposal-data` / `proposal-sidebar` spec behavior.

## Decisions

**D1 — Trigger by composition, not by editing the binder.** A new exported factory in
`src/worktrunk.ts`, `createWorktrunkTrigger({...})`, returns the integration service
`{ trigger, stamp, toggle, prime }` whose `trigger` is `(sessionID, command) => void`;
`src/index.ts` calls the factory once and wires `worktrunk.trigger` next to the existing
`createSessionBinder` call with the already-exported `matchChangeArg`: when
`created === true`, it hands `(sessionID, name)` to the creation flow. `--change <name>`
on an existing change (`created: false`) does not create worktrees. *Why:* `skills.ts`
stays untouched; the factory is unit-testable without a host. *Alternative rejected:*
adding an optional dependency to `createSessionBinder` — churn in a shared, tested
function for the same result.

**D2 — New server module `worktrunk.ts`, poller-free.** Detection, naming, and creation
live in one new module; it holds tier state in memory (like marks) and exposes:
`classify()` (tier 1: a `worktrunk` strategy visible in the host worktree inventory, or —
when no inventory entry carries the strategy yet, e.g. a fresh worktrunk-plugin install —
the worktrunk plugin id in
`ctx.plugin.list()`; tier 2: `wt` on PATH via `Bun.which`; tier 3 otherwise),
`branchFor(name, issueId)`, `createTier1/createTier2`, and the toggle read/write.
Classification runs at plugin setup (`prime()`) and again at every snapshot stamp
(`stamp()` re-checks through a short in-memory cache, so an already-running poll cycle
refreshes the tier without any worktrunk-specific timer — the spec's "at session start
and whenever worktree information updates"). The poller is not involved; `index.ts`
stamps worktrunk state onto every snapshot at both truth sites (`get` and `onSnapshot`) —
one `stamp(snapshot)` call each. *Why:* the poller's state ladder is about
proposals; worktrunk is a parallel concern, and location-scoped snapshot stamping is the
established pattern. *Alternative rejected:* a worktrunk field inside `deriveState` —
would thread wt state through proposal derivation it does not belong to.

**D3 — Snapshot shape: optional `worktrunk?: "tier-1" | "tier-2"` on all three Snapshot
variants, omitted when tier 3 or toggle-off.** The server-side toggle (storage key
`worktrunk:<directory>`, default enabled) removes the field when off, so the TUI stays
dumb: the marker renders iff the field is present. `isSnapshot` (`src/state.ts:45`) learns the
new optional field (Standard Schema validators pass it through untouched). The TUI never
needs to tell tier 3 from toggle-off: the marker is hidden in both cases, and the toggle
command flips server-side (D8) instead of negating a client-held state.

**D4 — Tier 1 creation via `ctx.worktree.create`, tier 2 via direct wt spawn.**
- Tier 1: `ctx.worktree.create({ name: branch })` routes through the registered
  worktrunk strategy; no wt invocation of our own.
- Tier 2: reuse the `spawnCli` shape as a tiny `wtRunner`: `Bun.spawn`
  `wt switch --create --no-cd -y --format json <branch>` with cwd pinned to
  `ctx.location.directory`, parse stdout JSON even on a nonzero exit, then
  `ctx.worktree.refresh()` so the host inventory knows the out-of-band worktree.
  (`--no-cd` keeps wt from changing our process's directory.)
- Both tiers then `ctx.session.move({ sessionID, directory })` — the host applies it at
  the next safe boundary; nothing to await. The returned/created directory feeds the
  toast and the move.
*Alternative rejected:* tier 2 via `worktree.create` with a locally registered strategy —
registration cannot cleanly target another plugin's strategy and duplicates wt logic the
host would own.

**D5 — Branch naming as pure functions.** `branchFor(name, issueId)`:
`bug/` prefix when the change name matches fix/bug/hotfix keywords, else `feature/`;
`<type>/<issue>-<name>` with the issue id, `<type>/<name>` without. The issue id is
scanned from the session's messages (fetched once at trigger time) with a JIRA pattern
(`\b[A-Z][A-Z0-9]+-\d+\b`) and a GitHub pattern (`#\d+`). Worktree folder name = branch
name (wt's rule: worktree path derives from the branch). *Why:* pure functions are the
test-heavy surface; everything around them is thin I/O.

**D6 — In-worktree skip via the canonical root.** At trigger time, read the session's
directory (`ctx.session.get` → `session.location.directory`): skip — no creation, no
move, marker stays — when it is NOT at or under `ctx.location.project.canonical` (the
project's canonical main checkout); create when it is (covers the root and its
subdirectories of the main checkout). *Why:* the API list output carries no `type`
discriminator, so a root-vs-worktree containment test against inventory entries is
impossible; the canonical path decides in one comparison. *Alternative rejected:*
comparing against `ctx.worktree.list()` entries — the root entry cannot be identified.

**D7 — Toast as a new RPC event; marker as snapshot state.** `openspecRpc.events` gains
`worktrunk-toast` carrying `{ folder: string }`; the TUI store already filters events by
location, and on receipt calls `context.ui.toast.show({ message: 'Creating worktree ' +
folder, duration ~3000 })`. The marker is snapshot state (D3), not an event — it must
survive re-renders. *Alternative rejected:* toasting via the `updated` event payload —
couples a transient signal to a state diff.

**D8 — Disable toggle: server state + TUI command.** `openspecRpc.methods` gains
`toggleWorktrunk`: input `{}` (no parameters — the server flips its persisted state),
output a passthrough Standard Schema validator carrying the new `enabled` boolean (same
validator style as `rpc.ts`). The TUI palette command (`worktrunk.toggle`, registered in
the existing `keymap.layer` call) invokes it; the server persists to
`worktrunk:<directory>` and republishes the stamped snapshot, so the marker reacts live and
creation stops immediately. Persistence survives reloads like marks do. *Why:* palette
command was the grilled choice; options plumbing for an auto-discovered local plugin is
uncertain and static anyway. *Why no input:* the client cannot know the current toggle
state (the snapshot omits the field when off — D3), so a flip is the only unambiguous
call.

**D9 — Failure degrades for the project.** Creation is wrapped in catch-and-log
(`Effect.logWarning`, the established pattern); on failure the module marks itself
inactive in memory, so subsequent snapshots omit the field (marker hidden for every
session of that project — the marker is project-scoped state), the session stays put, and
nothing surfaces to the user. Redetection happens next session/plugin
reload. *Why:* matches the grilled silent-degradation contract; retry loops would turn a
silent feature into a noisy one.

## Risks / Trade-offs

- [wt JSON output shape drifts] → tier 2 parses defensively (read stdout, tolerate
  missing fields, derive directory from output else abandon); fixture tests pin the
  contract we rely on.
- [`ctx.worktree` API surface differs slightly from the verified client typings] →
  verify exact `list/create/refresh` signatures against the devDep typings as the first
  task before writing code.
- [Session move timing] → the host applies `session.move` at the next safe boundary; the
  plugin performs no follow-up, so worst case the session continues in the old directory
  for a few tool calls. Accepted.
- [Toast location-scoping shows the toast in every panel of the same project] →
  acceptable: creation is project-wide visible anyway; single-session targeting would
  need session-scoped event stamping the snapshot store does not do today.
- [Strategy name may not be exactly `worktrunk`] → confirmed against the worktrunk
  plugin source as the first implementation step; detection compares case-insensitively
  as a hedge.
- [Issue-id scan false positives] → the D5 patterns match non-issue text (e.g. `GLM-5.3`
  yields `GLM-5`; a `#53` mention of the tracking issue reads as an issue id); anchor
  scans to issue-tracker mentions or document the accepted noise — pinned by fixture
  tests in task 2.1.

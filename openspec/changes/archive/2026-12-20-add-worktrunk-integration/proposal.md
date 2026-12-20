# Proposal: add-worktrunk-integration

## Why

Sessions running OpenSpec explore/propose work directly on the main checkout: proposal
files and branches interleave with everything else, and the user must remember to create
a worktree by hand. worktrunk (`wt`, worktrunk.dev) is the user's worktree manager; when
it is present, the plugin should detect it and move each proposal's session into a
wt-created worktree at the moment a proposal name enters context — zero manual steps.

## What Changes

- **Trigger (reuse):** the existing session binder (`createSessionBinder`, fires on every
  tool call carrying `openspec new change <name>`) is the proposal-name-in-context moment
  that kicks off worktree creation. No new trigger.
- **Tiered worktrunk detection:**
  1. worktrunk's OpenCode plugin installed (worktrunk registered with the host as a
     worktree strategy) → create via host `worktree.create` (routes through the wt
     strategy);
  2. `wt` CLI on PATH, plugin absent → spawn `wt switch --create <branch> --format json -y`
     (note: `wt create --switch` does not exist), then refresh the host worktree model and
     move the session;
  3. neither → feature fully inactive: no worktree, no title marker, silent no-op
     (recorded as the default after grilling).
- **Branch naming:** `<type>/<issue>-<change-name>` (e.g. `feature/JIRA-12345-sidebar-tweak`).
  Type is `bug/` when the change name carries fix/bug/hotfix keywords, `feature/` otherwise;
  issue id is scanned from session messages (JIRA-style `ABC-123`, GitHub-style `#123`) and
  omitted when absent.
- **Skip rule (grilled):** a session already inside a linked worktree is skipped — no second
  worktree, no session move; the title marker stays visible, only creation is suppressed.
- **Session move:** after creation the session moves to the new worktree directory
  (`session.move`, applied at the next safe boundary; no restart).
- **Title marker:** an inline muted-italic `(Worktrunk)` suffix right after the panel
  title's `OpenSpec` name, on the expanded and collapsed title line alike, while wt
  integration is active (either tier); hidden when inactive. Row semantics: creation is
  wt-managed — not "worktrunk plugin installed".
- **Toast:** on creation, a ~3 s toast `Creating worktree <folder name>`.
- **Disable switch (grilled):** a palette command toggle persisted in plugin storage; it
  reacts live — hides the marker and suppresses creation — and works with the plugin's
  auto-discovery (no opencode.json options plumbing).
- **Failure degrades silently:** no wt, existing branch, or occupied path → no worktree,
  session stays put, marker hidden. No auto-install and no global-config mutation.

## Capabilities

### New Capabilities

- `worktrunk-integration`: wt-managed worktree creation for OpenSpec proposals — worktrunk
  detection tiers, trigger moment, branch naming, in-worktree skip rule, session move,
  creation toast, inline title marker, and the disable toggle. Owns the marker and
  toast as surfaces of this behavior (the proposal-listing sidebar requirements are
  unchanged).

### Modified Capabilities

- none

## Impact

- **Code:** new server-side module in `.opencode/plugins/openspec/src/` (detection, branch
  naming, creation, toggle storage); hook wiring in `src/index.ts`; title marker + palette
  command in `src/tui.tsx`; toast delivered over a new `worktrunk-toast` RPC event; tests in
  `.opencode/plugins/openspec/src/*.test.ts(x)` (bun test + tsc gate).
- **APIs:** @opencode/plugin host `worktree.create/list/refresh`, `session.move/get/context`;
  worktrunk CLI (`wt switch --create`, `--format json`, `-y`). No new dependencies.
- **Systems:** no changes to `proposal-data` or `proposal-sidebar` requirements; no OpenSpec
  CLI contract changes.
- **Tracking:** GitHub issue jacek99/opencode-openspec-plugin#53.

# Proposal

## Why

OpenCode's prompt-admission hook (`session.hook("prompt")`) tells us which
OpenSpec skills the user selected on each prompt. The plugin already modeled
the Apply phase on skill detection, but the rest of the lifecycle status is
inferred from file state alone, so the sidebar reports stale guesses
("Explore"/"Propose") while the user is demonstrably proposing, verifying, or
archiving — and it cannot say anything about an explore session that has no
proposal yet. Generalizing the skill-detection model to the whole proposal
lifecycle makes the status message reflect the work actually happening now.

## What Changes

- **Skill-driven phases.** The newest OpenSpec skill invoked in a session
drives that session's phase and the status message of the proposal it works
on. Phase map: `openspec-explore` → exploring; the authoring family
(`openspec-propose`, `openspec-new-change`, `openspec-ff-change`,
`openspec-continue-change`, `openspec-update-change`) → proposing;
`openspec-apply-change` → applying; `openspec-verify-change` → verifying;
`openspec-archive-change` and `openspec-bulk-archive-change` → archiving
(via the existing archive command marks). `openspec-sync-specs`,
`openspec-onboard`, and the `openspec` router are ignored.
- **Binding.** Exploring and proposing activations start unbound; applying and
verifying activations inherit the session's previous binding. Every phase,
exploring included, binds (or rebinds) on the first name-bearing openspec
command in that session: positional `openspec new change "<name>"` or
`--change "<name>"`. The skill prompt text is not used for binding.
- **New state ladder (durable, file-derived).** `Drafting` when the change has
no tasks and its four artifacts (proposal, design, specs, tasks) are not all
done; `Ready to apply` when all four are done or tasks are in progress;
`Ready to archive` when tasks are complete. Counting design reverses the
MVP decision to ignore it — a never-authored design.md pins the change at
`Drafting`.
- **Live overlays.** `Exploring...`, `Proposing...`, `Applying...`,
`Verifying...`, `Archiving...` (today's archive marks), plus
`Ready to verify` while an apply mark is live and the change's
tasks are complete. Overlays attach to the bound proposal's row, and the
phase stays activation-driven: an explore session whose capture rules run
`new change` still reads `Exploring...` on that row until the next skill
activates.
- **Expiry model.** Every overlay uses the apply mark's liveness rule (live
while the session has a tool call open or activity within 10 minutes);
expiry settles the proposal to its durable ladder state. This makes the
restart rules automatic: no skill active → `Ready to apply` (from applying),
`Ready to archive` (from verifying/archiving). The plugin writes no state to
disk.
- **Conflict rule.** Sessions are unioned; when several live marks point at
the same proposal, the latest activation wins (archive command marks join by
touch time).
- **Most-current marker.** `▸`, the collapsed detail line, and the footer
follow the newest live bound mark, falling back to fetch order (newest
`lastModified`) when no marks are live.
- **Detached activity row only pre-name.** While a mark is not yet bound, a
synthetic `Exploring...`/`Proposing...` row rides on top of the expanded
sidebar; the collapsed detail line and the footer show it only when the
proposal list is empty. Once the mark binds, the message moves onto the
proposal's row.
- **Labels.** `Drafting`, `Ready to apply`, `Proposing...`, `Applying...`,
`Ready to verify`, `Verifying...`, `Ready to archive`, `Archiving...`,
`Exploring...`. The old durable `Explore`/`Propose` labels disappear.
- Unchanged: progress bar rendering and colors, footer counter only while
tasks are in progress, 10 s poll, archive completion removing the proposal
from the list, read-only UI, CLI data layer.

## Capabilities

### New Capabilities

(none — the skill-detection layer generalizes requirements that already live
in `proposal-state`)

### Modified Capabilities

- `proposal-state`: ladder rewritten (Drafting / Ready to apply / Ready to
verify / Verifying / Ready to archive; design artifact now counted);
apply mark detection generalized to phase-mapped skill marks with uniform
`new change`/`--change` binding, exploring included; mark lifetime reused
for proposing and verifying; latest-activation-wins for same-proposal
marks; most-current follows the newest live bound mark; snapshot carries
unbound session activity only before a mark binds.
- `proposal-sidebar`: state labels renamed and extended; detached activity
row above the proposal list only while a mark is unbound; bound overlays
render on the proposal's row; collapsed detail line shows the activity only
when the list is empty.
- `proposal-statusbar`: counter states re-scoped (Ready to apply /
Applying); footer shows the detached activity label when the list is empty,
replacing the hidden/no-item behavior.

## Impact

- `.opencode/plugins/openspec/src/state.ts` — new ladder, four core artifacts,
overlay precedence, most-current rule, snapshot activity field.
- `.opencode/plugins/openspec/src/skills.ts` (renamed from `apply.ts`) —
phase-mapped skill marks read from the prompt-admission hook
(`createPromptHandler`); `new change` positional + `--change` bind-or-rebind
binding; new positional-name parse in the shared command walker.
- `.opencode/plugins/openspec/src/poller.ts` — per-session phase marks with
activation timestamps, latest-wins resolution, reused TTL machinery.
- `.opencode/plugins/openspec/src/archive.ts` — reused unchanged (archiving
marks, `mv` completion detection).
- `.opencode/plugins/openspec/src/tui.tsx` — labels, detached row, bound
overlays on rows, ▸ rule, collapsed/footer fallbacks.
- `.opencode/plugins/openspec/src/index.ts` — prompt-hook wiring for the
phase map; tool before/after feed mark liveness.
- Tests per module (`src/*.test.ts(x)`), per repo CI policy.
- No API, dependency, or data-layer changes; the UI stays read-only.

## Decisions from grilling (explore phase)

1. Durable resting state for completed tasks is `Ready to archive`;
`Ready to verify` is a session-lifetime transient (Model A). No
plugin-written disk state.
2. Phase-mapped skill set (authoring family counts as proposing;
sync/onboard/router ignored).
3. Binding via `new change` positional or first `--change`, uniform for every
phase including exploring; skill prompt text unused. Activation resets the
phase; applying and verifying activations inherit the previous binding
(added after the live verify-flash bug: a verify activation must not drop a
bound row to the durable state before any command runs), and a differing
name-bearing command rebinds.
4. Detached activity row only while a mark is unbound (synthetic row in the
expanded sidebar; collapsed/footer only when the list is empty); once
bound the overlay attaches to the proposal's row.
5. All four artifacts required for `Ready to apply` (design counted).
6. `Drafting` replaces durable `Explore`/`Propose`.
7. Same-proposal cross-session conflicts: latest activation wins.
8. Most-current `▸` follows the newest live bound mark, fetch order as
fallback.
9. Phases are activation-driven, never command-driven: `new change` run by an
explore session keeps the row at `Exploring...` until the next skill
activates; binding only attaches a name.

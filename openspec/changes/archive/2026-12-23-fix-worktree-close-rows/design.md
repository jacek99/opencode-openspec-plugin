# Design

## Context

The removal close flow renders through two places in
`.opencode/plugins/openspec/src/tui.tsx`: `removalActivityRow` builds the single
`<text>` element for every activity phase (in-flight spinner label, closing dots,
failed-pull error), and `PanelContent` gates the `Remove worktrunk git worktree`
label on the snapshot's `worktrunkRemove` flag alone. The row renders with
`wrapMode="none"`, so the host clips it at the sidebar edge; and the label keeps
rendering during the activity because the flag stays true in the last snapshot.
See proposal.md — Why, and the change's spec delta for the required behavior.

## Goals / Non-Goals

**Goals:**

- The removal activity row wraps at the available sidebar width (word boundaries,
  no clipping) for every phase, including the unbounded failed-pull error line.
- The removal label is hidden whenever the session has a removal activity, from the
  click until the action ends; refusal/failure-before-removal brings it back.

**Non-Goals:**

- No label-text changes: `Removing worktree & pulling upstream...` is quoted verbatim
  in two specs and on the live site.
- The blocked hint (`commit & push` / `before worktree removal`) keeps its two
  hard-coded short lines — it already fits and is unreachable during an activity.
- Proposal-name clipping stays as specced in `proposal-sidebar` ("The host clips
  overflow") — only the removal rows change.
- No server, snapshot, RPC, footer, or website changes.

## Decisions

1. **Wrap via OpenTUI's own `wrapMode="word"` — one attribute on the row's `<text>`.**
   Probed headlessly at 30 columns: the 41-column row wraps cleanly on word
   boundaries (`⠋ Removing worktree & pulling ` / `upstream...`), no mid-word cuts,
   and an arbitrary-length error line wraps the same way. Alternatives rejected in
   grilling: hard-coded two-line split (cannot handle the dynamic error line),
   rewording (breaks verbatim labels quoted in specs and on the site). One renderer
   covers all three phases and both expanded and collapsed panels.

2. **Gate the label on the local activity signal, not on the snapshot.**
   `PanelContent` renders the label only when `worktrunkRemove === true` AND the
   session's removal activity is `undefined`. The activity signal is the earliest
   truth: `createWorktrunkRemoval` sets it synchronously on click, clears it on
   refusal/failure-before-removal (label returns — existing retry scenarios, no
   extra code), and leaves it set on a failed pull (worktree already removed — label
   stays hidden). Waiting for the snapshot instead would leave the label visible
   through the whole animation, which is the reported bug.

## Risks / Trade-offs

- [The host sidebar must constrain the row's width for wrapping to engage] → The
  blocked-hint design already observed clipping at the sidebar edge, proving the box
  renders into a bounded width; `wrapMode="word"` makes that same bound wrap instead
  of clip. The headless render tests pin the behavior at a narrow explicit width.
- [A wrapped row occupies two lines mid-panel, shifting rows below] → Acceptable:
  the row shows during removal only, when the list below is transient anyway; the
  alternative (clipping) loses the message entirely.

## Migration Plan

Pure TUI presentation change; deploy and rollback are a revert of the two `tui.tsx`
edits plus their tests. No data, config, or API surface touched.

## Open Questions

None — the one open question (wrap vs split vs reword) was settled by the user in
grilling; everything else followed from existing spec scenarios.

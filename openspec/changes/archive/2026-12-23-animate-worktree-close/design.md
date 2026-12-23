# Design: animate-worktree-close

## Context

See proposal.md — Why. Today `worktrunk.remove()` fires `refreshUpstream` detached
(`void ... .catch(deps.logWarning)`) and returns before the pull runs; the TUI
closes the tab immediately, so the pull is invisible. The click handler
(`createWorktrunkRemoval` in `tui.tsx`) only knows the final
`RemovalResult = { ok, message }`.

Constraint that shapes the whole design: RPC events are location-tagged and the
snapshot store filters by current directory, so the moved-home tab **cannot**
receive progress events emitted under the worktree location. Progress state must
live in the TUI's click lifecycle, not in server events — hence one static
in-flight label, not per-step updates.

## Goals / Non-Goals

Goals: pull outcome observable in the RPC result; animated in-flight and closing
rows in the sidebar panel; pull failure holds the view; pull bounded to 30 s.

Non-Goals: no footer/overlay animation surface (panel only), no per-step pull
progress (single in-flight label), no session deletion (`session.remove` never
called — `closeTab` + `navigateHome` only), no changes to removal gating, tier
routing, toasts, or transcript notices.

## Decisions

### D1 — Server: await the pull, return its outcome

`refreshUpstream` returns `PullOutcome = { status: "pulled" | "skipped" | "failed"; error?: string }`
(`error` is a display-ready line set only on `failed`). `remove()` awaits it and
attaches it to the result:
`RemovalResult = { ok: boolean; message: string; pull?: PullOutcome }` — `pull`
present whenever `ok: true` from the new server; optional for failed removals and
legacy servers.

- skip: branch mismatch or undetectable default branch (logged via `logWarning`,
  as today); no announcement, no pull.
- failed: nonzero exit or a pull execution error →
  `error: git pull failed: ${firstLine(stderr || stdout || errorText)}` (existing
  helper and wording); both synthetic notices stay as-is, with the failure notice
  using the same error line. Gate-check errors become logged skips; refresh errors
  never reject an otherwise successful removal.
- The RPC handler in `index.ts` needs no code change — it already returns the
  result object; extra fields flow through the passthrough `removalSchema`
  (extend its validator to accept only `pulled | skipped | failed` for
  `pull.status`, plus an optional string `pull.error`).

Alternative rejected: a second RPC for pull state — extra round-trip, and
events can't cross the location boundary anyway.

### D2 — 30 s timeout via the shared spawn helper

Extend `Exec` options in `cli.ts` with optional `timeoutMs`. `spawnPiped` starts
the timer before reading either pipe and races the whole collect-and-exit
operation, not just `proc.exited`; on expiry it `proc.kill()`s and resolves with
`{ exitCode: -1, stdout: "", stderr: "timed out" }`-style sentinel. Late pipe
rejections are handled, and the timer is cleared on every settlement. Export
`spawnPiped` so its test can use a generic long-sleeping command. Only the pull
call passes `timeoutMs: PULL_TIMEOUT_MS = 30000` (`worktrunk.ts` constant);
`refreshUpstream` maps that to
`{ status: "failed", error: "git pull timed out after 30s" }`.

Why here: one place, testable without real git; every other caller is
untouched (options are optional). Alternative rejected: `AbortSignal` plumbing
through `Exec` — more surface for a single 30 s cap.

### D3 — TUI: plugin-level activity signal drives the rows

`setup()` already keeps cross-mount state in plugin-level signals (`collapsed`).
Add `const [removalActivities, setRemovalActivities] = createSignal<Record<string, RemovalActivity>>({})`
where `RemovalActivity = { phase: "in-flight" | "closing" | "failed"; error?: string }`.
The plugin-level per-session record survives the `SidebarSlot` re-mount after
the move home without letting concurrent sessions overwrite each other; the
re-mounted slot passes its own `sessionID`'s activity into `PanelContent`.

`createWorktrunkRemoval` deps gain `sessionID`, `getActivity`, `setActivity`,
`closeDelayMs = 1000` (injectable for tests). The setter updates or clears only
its own session's entry:

```
click → return if getActivity(sessionID) exists  // blocks repeat clicks
      → setActivity(sessionID, in-flight) → removeWorktrunk()
  → toast(result.message)                         // unchanged, both paths
  → !ok          : clearActivity(sessionID)       // refusal: toast only
  → pull failed  : setActivity(sessionID, failed, error) // manual close
  → pulled|skipped|missing pull (legacy):
                     setActivity(sessionID, closing) → setTimeout(closeDelayMs)
                     → closeTab() + navigateHome() + clearActivity(sessionID)
  → catch        : clearActivity(sessionID) + toast (existing wording)
```

### D4 — PanelContent stays pure: activity + frame as trailing params

`PanelContent(snapshot, collapsed, theme, onToggle, onReadyAction?, onRemoveWorktrunk?, activity?, frame = 0)`
— same optional-trailing-params pattern it already uses. Rows (base color
unless noted):

- in-flight: `${spinnerChar(frame)} Removing worktree & pulling upstream...`
- closing: `Closing session${".".repeat(1 + frame % 4)}`
- failed: `activity.error` in `theme.text.feedback.error.base`

`spinnerChar(frame)` indexes `SPINNER_FRAMES` (⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏) with
`frame % SPINNER_FRAMES.length`; both it and the closing label are exported pure
helpers (direct unit tests, matching the existing pattern). A `<Show>`-gated
ticking wrapper inside the slot tree owns
`onAnimationTick(10, ...)` incrementing a frame signal and passing it in;
headless render tests pass `frame` explicitly, so no clock is needed under
`testRender`.

## Risks / Trade-offs

- [Removal RPC now takes up to ~30 s+ (pull included)] → TUI already shows the
  in-flight row for the whole window; 30 s timeout caps the worst case; host has
  no known RPC deadline.
- [Slot re-mounts mid-flight could drop the row] → activity lives in a
  plugin-level signal, keyed by `sessionID`, read by the new mount; covered by
  a render test with activity pre-set.
- [`onAnimationTick` may not tick under `testRender`] → PanelContent is
  clock-free (explicit `frame`); only the thin wrapper depends on the clock —
  verify during implementation, fall back to a plain interval + fake timers.
- [Timeout kill may leave git state mid-merge] → pull is `--ff-only`, so a
  killed ff-only pull leaves the tree untouched; retrying is safe.

## Migration Plan

Single-plugin change, no stored data affected; ship in one release. Rollback =
revert the commit. A new TUI with a legacy server treats a missing `pull` on an
otherwise successful result as legacy success and runs the closing sequence; a
legacy TUI ignores the new field through the passthrough schema.

## Open Questions

- Exact `testRender` control for animation ticks (only affects how the wrapper
  is tested, not the shipped code; fallback above is settled).

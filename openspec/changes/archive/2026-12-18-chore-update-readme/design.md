# Design

## Context

README.md opens with "Currently in planning — see docs/PRD.md … docs/MVP.md"; the plugin is shipped (npm package, `opencode plugin add opencode-openspec`). See proposal.md — Why. The change is docs + binary assets only; no plugin code.

The capture protocol leans on the plugin's own durable state ladder (`.opencode/plugins/openspec/src/state.ts`):

- A drafting change bound to this session's propose skill renders as `Proposing...` (live mark overlay).
- The row flips to `Ready to apply` once `tasks.md` exists with unchecked tasks — `openspec list` then reports `in-progress`, which beats the no-tasks branch of the ladder.
- During apply, checked tasks render the `▕█░░▏ X/Y` bar next to `Applying...`.

## Goals / Non-Goals

**Goals:**

- README states ready to use/install; `## Screenshots` embeds the numbered `docs/images/` files in lifecycle order with one-line captions.
- A capture protocol with session pauses keyed to those ladder transitions, so the shots are of a real proposal (`chore-update-readme` itself).

**Non-Goals:**

- No README changes beyond the intro status sentence and the new Screenshots section (dev-env and bundled-skills sections untouched).
- No fix for the runner/skipped-status bug — future change.
- No image processing pipeline (crop/resize) — raw captures.

## Decisions

1. **Status line swap** — replace only the "Currently in planning — see ..." sentence with ready-to-use wording; PRD/MVP links stay, reframed as design background. Alternative: rewrite the whole intro — rejected, smallest diff (grilling decision 2).
2. **Screenshots section** — `## Screenshots` between the intro and `## Install`; embeds `![caption](docs/images/NN-*.png)` with relative paths (GitHub renders repo-relative images).
3. **Numbering** — two-digit prefixes (`01-` … `04-`) encode lifecycle order and sort lexically (user decision): 01/02 `Proposing...` (user-captured during propose), 03 `Ready to apply`, 04 `Applying...` with the X/Y bar.
4. **Real `readme` capability, not `skip_specs`** — verified against CLI 2.4.1: a skipped specs artifact reports status `skipped`, which `runner.ts:30` rejects (`done|ready|blocked` only); one unknown status fails the whole fetch and the panel shows CLI-unavailable. skip_specs would break the very lifecycle this change showcases (grilling decision 3).
5. **Capture protocol** — the user captures at pauses, the session announces them: 01/02 already taken during propose (Proposing...); 03 when planning completes (tasks.md written → row flips to Ready to apply); 04 mid-apply once at least one task is checked and the yellow bar is visible.

## Risks / Trade-offs

- [Shots 01–03 not yet in `docs/images/`] → the apply task that edits README verifies every referenced image exists on disk before finishing.
- [02's content unknown until the file lands] → caption written at apply time by inspecting the file; if it duplicates 01, embed 01 only.
- [Live-terminal captures may include unrelated content] → keep the frame on the sidebar; captions name only the row state.
- [runner `skipped` bug stays latent] → out of scope here; recorded in the proposal for a future change.

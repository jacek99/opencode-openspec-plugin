# Design

## Context

README.md has a `## Screenshots` section embedding shots 01–06 with one-line captions, introduced by the archived `chore-update-readme` change. Three more shots exist on disk: `07-ready-to-archive.png`, `08-archiving.png`, `09-done.png`. The sidebar's label ladder and click behavior are fixed in the plugin source (`tui.tsx` label map, `launcher.ts` click-to-prompt). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Screenshots section shows all 9 numbered images in lifecycle order, proposing → done.
- An `Actionable Labels` subsection documents the click-to-skill behavior, matching the plugin's actual launcher semantics.

**Non-Goals:**
- No changes outside README.md's Screenshots section (intro line excepted); no code, no new images to capture.

## Decisions

- **Subsection placement**: `### Actionable Labels` nested at the end of `## Screenshots` — the user asked for "a subsection", and it explains affordances visible in the shots themselves. Alternative (own `##` section) rejected: it would split one story across two top-level sections.
- **Captions from verified facts, not invention**: 07 = `Ready to archive` with a full bar, 08 = `Archiving...`, 09 = the empty `No active proposals` state after the change leaves the active list (verified via OCR; the model cannot view images). Captions for 07 avoid hard-coding the bar count (the task set grew from 8 to 9 during the previous change's verify phase, so a number would read inconsistently against shot 05's `8/8`).
- **Queue nuance included**: the user's wording covers the idle case ("will immediately invoke"); `launcher.ts` also queues a click made while a turn is running. One clause documents it — the subsection should not overpromise immediacy.
- **Intro line updated**: "as it moves from planning to apply" becomes full-lifecycle wording; leaving it would contradict the 9-shot story.
- **Grilling frontier empty**: the request settled scope and acceptance; remaining details are presentation-level and recorded here.

## Risks / Trade-offs

- [09 shows the *empty* sidebar, not a "Done" row] → Caption frames it as the lifecycle's end: the change is archived and its row leaves the active list. Accurate to what a visitor sees.
- [OCR cannot read the progress-bar glyphs reliably] → Captions name the label text (OCR-verified) and describe the bar qualitatively ("full bar"), not numerically.

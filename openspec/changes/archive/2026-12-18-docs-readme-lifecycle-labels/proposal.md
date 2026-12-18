# Proposal

## Why

The Screenshots section stops mid-lifecycle: it embeds 01–06 (proposing through verifying) and says nothing about the states that follow — or that the sidebar's ready labels are clickable, which is the plugin's core launcher behavior. Three further screenshots exist (07 ready-to-archive, 08 archiving, 09 the post-archive empty state), so the README can now document the complete lifecycle from proposing to done.

## What Changes

- Extend the Screenshots section from 6 to all 9 numbered images in lifecycle order (01–09), covering `Proposing...` → `Ready to apply` → `Applying...` → `Ready to verify` → `Verifying...` → `Ready to archive` → `Archiving...` → the post-archive state where the row leaves the active list.
- Update the Screenshots intro line to describe the full proposal-to-archive lifecycle instead of "from planning to apply".
- Add an `### Actionable Labels` subsection under `## Screenshots` stating that clicking the success-colored `Ready to apply` / `Ready to verify` / `Ready to archive` labels immediately starts a session turn running the corresponding bundled OpenSpec skill (`openspec-apply-change`, `openspec-verify-change`, `openspec-archive-change`); a click while a turn is already running is queued.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `readme`: the "README embeds numbered sidebar lifecycle screenshots" requirement is extended from "at least Proposing..., Ready to apply, Applying... with an X/Y bar" to the complete row-state ladder through archiving and the post-archive empty state; a new requirement covers the Actionable Labels subsection.

## Impact

- README.md only (Screenshots section): 3 new embedded images, a revised intro line, a new subsection. No code, no dependencies.
- `docs/images/07-ready-to-archive.png`, `08-archiving.png`, `09-done.png` are already on disk (verified).
- Grilling record: the design frontier was empty — the request fully specified scope and acceptance. Facts were looked up, not asked: the label ladder from `.opencode/plugins/openspec/src/tui.tsx`, the click-to-prompt launcher behavior from `launcher.ts`, and the new shots' contents via OCR. Minor presentation details (subsection placed under `## Screenshots`, one-line caption wording, intro-line phrasing) were assumed per the propose workflow and are recorded in design.md.

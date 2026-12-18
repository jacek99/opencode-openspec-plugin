# Tasks

## 1. README update

- [x] 1.1 Extend the Screenshots section to embed all 9 numbered images in lifecycle order (append `07-ready-to-archive.png`, `08-archiving.png`, `09-done.png` after 06 with one-line captions); verify each embedded `docs/images/` path exists on disk
- [x] 1.2 Update the Screenshots intro line to describe the full proposal-to-archive lifecycle; verify the old wording is gone via `grep -ci "planning to apply" README.md` returning 0
- [x] 1.3 Add an `### Actionable Labels` subsection under `## Screenshots` stating that clicking `Ready to apply` / `Ready to verify` / `Ready to archive` immediately invokes the corresponding OpenSpec skill, with a click during a running turn queued; verify `grep -c "openspec-apply-change\|openspec-verify-change\|openspec-archive-change" README.md` returns 3
- [x] 1.4 Verify the README renders as specified: 9 numbered images in lifecycle order from `Proposing...` to the post-archive empty state, captions matching the visible row states, repo-relative paths

## 2. Final reviews

- [x] 2.1 Review the finished change via the ponytail-review skill (.agents/skills/ponytail-review) and address every issue it finds
- [x] 2.2 Review the finished change via the caveman-review skill (.agents/skills/caveman-review) and address every issue it finds

## Workflow follow-up

- Archive the change after the reviews pass.

# Tasks

## 1. Image assets in docs/images/

- [x] 1.1 Verify the user-captured proposing shots are stored as numbered files (`01-sidebar-proposing.png`, `02-*`) in `docs/images/`; inspect 02 and reference it only if it is not a near-duplicate of 01 — verify every referenced file exists on disk
- [x] 1.2 Verify `03-sidebar-ready-to-apply.png` exists (captured at the planning-complete pause showing the `Ready to apply` row); if missing, capture it before the apply skill starts — that row state disappears once Applying begins
- [x] 1.3 Capture `04-sidebar-applying-progress.png` at the announced mid-apply pause (row shows `Applying...` with the yellow X/Y bar) and verify the file exists

## 2. README update

- [x] 2.1 Replace the "Currently in planning — see ..." sentence in the README intro with a ready-to-use statement keeping the docs/PRD.md and docs/MVP.md links as design background; verify with `grep -ci "currently in planning" README.md` returning 0
- [x] 2.2 Add a `## Screenshots` section between the intro and `## Install` embedding the numbered `docs/images/*.png` files in lifecycle order with one-line captions; verify every embedded path exists on disk and all image links are repo-relative
- [x] 2.3 Verify the README renders as specified: numbered images in lifecycle order, captions matching the visible row states, relative paths GitHub-compatible
- [x] 2.4 Embed the user-captured verify-phase shots `05-ready-to-verify.png` (`Ready to verify`, full 8/8 bar) and `06-verifying.png` (`Verifying...`, 8/8) in the Screenshots section — discovered during verification; the spec's "at least" wording already permits the longer set

## 3. Final reviews

- [x] 3.1 Review the finished change via the ponytail-review skill (.agents/skills/ponytail-review) and address every issue it finds before the change is considered done
- [x] 3.2 Review the finished change via the caveman-review skill (.agents/skills/caveman-review) and address every issue it finds before the change is considered done

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Future change candidate: `runner.ts` rejects `skipped` artifact status (see proposal.md, decision 3) — tolerate it so `skip_specs` changes do not break the sidebar.

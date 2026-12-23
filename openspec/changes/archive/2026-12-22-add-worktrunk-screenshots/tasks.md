# Tasks

## 1. Capture the five screenshots

- [x] 1.1 Verify `22-wt-worktree-created.png` and `23-wt-worktree-proposing.png` exist in `docs/images/` (saved during the propose phase); if either is missing, re-stage it via design.md D2's fallback before continuing — verification: `ls docs/images/*-wt-*` lists both files.
- [x] 1.2 Stage the removal-gate rehearsal: move `openspec/changes/add-worktrunk-screenshots/` out of the repo (e.g. to `/tmp/opencode/`), wait ≤10 s for the poll tick — verification: the sidebar shows the muted `commit & push` / `before worktree removal` hint under the OpenSpec title.
- [x] 1.3 Have the user screenshot the hint — verification: `docs/images/24-wt-commit-and-push.png` exists.
- [x] 1.4 WIP commit the images and push: `git add docs/images && git commit -m "Add worktrunk screenshots" && git push -u origin feature/add-worktrunk-screenshots`, wait ≤10 s — verification: the sidebar shows the clickable `Remove worktrunk git worktree` label.
- [x] 1.5 Have the user screenshot the label, then restore the change directory to `openspec/changes/` — verification: `docs/images/25-wt-remove-worktree.png` exists and `openspec status --change add-worktrunk-screenshots --json` resolves again.

## 2. Embed the series

- [x] 2.1 README: add a `Worktrunk integration` subsection under Screenshots after `Actionable Labels`, embedding the five shots with `<img>` tags (width attributes matching the existing ~360–370 px convention) and one-line captions — verification: the five images render from their relative `docs/images/` paths and the numbered 01–09 series is untouched.
- [x] 2.2 `site/screenshots.html`: add a Worktrunk group presenting the five shots with their captions — displayed beside the lifecycle set in a two-column layout (lifecycle left, worktrunk right, per a later user request) — verification: the page presents 14 images (9 lifecycle + 5 worktrunk), referencing `images/*-wt-*` the way existing entries reference `images/01-*`.
- [x] 2.3 `site/index.html`: embed the removal-label shot inside the `#worktrunk` section using the page's existing media markup pattern — verification: the section renders the image from its relative `images/` path.

## 3. Verification gate

- [x] 3.1 If `node_modules/` is missing (fresh worktree), run `mise exec -- bun install` in `.opencode/plugins/openspec` — verification: install exits 0.
- [x] 3.2 Run the repo test gate: `mise exec -- bun test` and `mise exec -- tsc --noEmit` in `.opencode/plugins/openspec` — verification: both clean, with the headless site link-integrity check resolving the five new images in the assembled deploy output.

## 4. Automatic code reviews

- [x] 4.1 Review the finished diff via the ponytail-review skill — verification: findings addressed or explicitly accepted.
- [x] 4.2 Review the finished diff via the caveman-review skill — verification: findings addressed or explicitly accepted.

## Workflow follow-up

- After verification passes, run the archive workflow (`openspec-archive-change`): the real archive re-stages the hint → label sequence naturally; optionally re-save 03/04 against the real states if a better frame appears.
- Commit and push the final state; once the change has left the active list and the branch is clean and fully pushed, click the real `Remove worktrunk git worktree` label to let worktrunk move the session home and remove the worktree.
- Merge the feature branch via PR per the repo's normal flow.

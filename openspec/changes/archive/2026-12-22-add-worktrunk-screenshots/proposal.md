# Proposal
## Why
The worktrunk integration is implemented and specified (`worktrunk-integration`), but it is invisible in the repo's public surfaces: `README.md` shows only the nine numbered proposal-lifecycle screenshots, and the website's `#worktrunk` section is text-only. The four UI surfaces worktrunk adds to the sidebar — the `Creating worktree <folder>` toast, the `(worktrunk detected)` title marker, the `commit & push` blocked-removal hint, and the `Remove worktrunk git worktree` label — have never been shown anywhere. This change captures them and embeds them where visitors look. The capture dogfoods the plugin: this very change was created by worktrunk (session moved into its worktree, `feature/add-worktrunk-screenshots`) and will end with its removal gate.

## What Changes
- Five new screenshots under `docs/images/`, series prefix `NN-wt-`, in order:
  - `21-wt-proposing.png` — the `Proposing...` mark before the proposal name enters session context
  - `22-wt-worktree-created.png` — the ~3s creation toast
  - `23-wt-worktree-proposing.png` — `(worktrunk detected)` title marker with the `Proposing...` row
  - `24-wt-commit-and-push.png` — the `commit & push` / `before worktree removal` hint
  - `25-wt-remove-worktree.png` — the clickable `Remove worktrunk git worktree` label
- `README.md`: a `Worktrunk integration` subsection under Screenshots, after `Actionable Labels`, embedding the five shots with one-line captions. The numbered 01–09 lifecycle set is untouched.
- `site/screenshots.html`: a Worktrunk group presenting the five shots with captions, beside the lifecycle set in a two-column layout (lifecycle left, worktrunk right).
- `site/index.html`: the `#worktrunk` section embeds the removal-label shot as section media.
- No plugin code changes. The existing CI site link-integrity check gates the new embeds.

Design decisions settled through grilling:

1. **Shot list** — the worktrunk-distinct moments only; the proposing mark is kept in two frames (before and after the proposal name enters session context); no re-shoots of the plain lifecycle states already covered by 01–09 (they would differ only by the small italic suffix).
2. **README placement** — a `Worktrunk integration` subsection under Screenshots, placed after `Actionable Labels`.
3. **Site embedding** — all five on the screenshots page (required by its existing spec: it presents every image under `docs/images/`); the front page's `#worktrunk` section embeds the removal-label shot as the most distinctive worktrunk UI and the illustration of its safe-removal narrative.

## Capabilities
### New Capabilities
- None.

### Modified Capabilities
- `readme`: adds a requirement for a Worktrunk integration subsection under Screenshots embedding the `NN-wt-*` series (21–25); the numbered-lifecycle requirement is unchanged.
- `project-website`: extends the screenshots-page requirement to present the worktrunk series alongside the lifecycle set, and adds a requirement for the front page's `#worktrunk` section media.

## Impact
- `README.md`, `site/screenshots.html`, `site/index.html` — content only.
- `docs/images/` — five new PNGs.
- No code, dependencies, or API changes. The Pages deploy workflow already triggers on `docs/images/**`; the headless site link-integrity CI check must keep passing.

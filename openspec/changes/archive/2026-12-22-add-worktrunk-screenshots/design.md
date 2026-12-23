# Design
## Context
See proposal.md — Why. The worktrunk integration is implemented and archived (`worktrunk-integration` spec); its four sidebar surfaces have zero visual documentation. `docs/images/` currently holds the nine numbered lifecycle shots; README embeds them in a Screenshots section with an `Actionable Labels` subsection; `site/screenshots.html` presents all nine; `site/index.html` has a text-only `#worktrunk` section and a hero media band. The site deploys by assembling `site/` + `docs/images/` (as `images/`) and CI runs a headless link-integrity check over that output. This session already ran the worktrunk flow for this very change: `wt` created the worktree `feature/add-worktrunk-screenshots`, moved the session in, and toasted — staging the toast and both proposing-mark shots live.

## Goals / Non-Goals
**Goals:**

- Five real-plugin screenshots (`21–25`) in `docs/images/`, each showing one worktrunk-distinct surface; the proposing mark appears in two states — before and after the proposal name enters session context.
- Embed them in README (new subsection), `site/screenshots.html` (Worktrunk group), and `site/index.html` (`#worktrunk` section media) using the existing markup patterns only.

**Non-Goals:**

- No plugin code, build, or test changes; no new site pages or styling.
- No re-shoots of the plain lifecycle states (covered by 01–09).
- No new tests — no code changes; the existing site link-integrity CI check gates the new embeds.

## Decisions
**D1 — Content-only diff.** Three file edits plus five PNGs; each edit follows the file's existing markup (README `<img src="docs/images/…">` with a width attribute and an italic caption line; screenshots page figure/caption pattern; front page section-media pattern like the hero band). No new components or tooling. *(Amended during apply, at user request)* the screenshots page presents the two groups side by side — lifecycle left, worktrunk right — via a small `.screenshot-cols` grid rule in `site/style.css` that collapses to one column at ≤900px; no other new CSS.

**D2 — Capture staging per shot.**

- `22-wt-worktree-created` (toast): fires live for ~3 s when a non-worktree session's tool call carries `openspec new change <name>`. Already staged by this change's own creation; user was primed beforehand. Fallback if missed: run a scratch `openspec new change toast-rehearsal` from a session in the home checkout (in-worktree sessions are skipped by the trigger, so re-staging cannot come from this session), shoot the toast, then delete the scratch change.
- `21-wt-proposing` (mark, pre-name) and `23-wt-worktree-proposing` (marker): the `Proposing...` mark first renders before the proposal name enters session context, then settles with the `(worktrunk detected)` title marker once the session executes inside the worktree; both states captured live during this propose phase.
- `24-wt-commit-and-push` (hint) and `25-wt-remove-worktree` (label): staged once during apply as a rehearsal of the real end-of-change state. The removal gate evaluates when the record's change name has left the active proposal list, so: move `openspec/changes/add-worktrunk-screenshots/` aside (out of `openspec/changes/`) → with the worktree dirty, the hint renders → shoot `24-wt-commit-and-push` → WIP commit + `git push -u origin feature/add-worktrunk-screenshots` → clean and pushed, the label renders → shoot `25-wt-remove-worktree` → restore the change dir. The real archive at this change's end re-stages both states naturally; the rehearsal exists only so all five images exist before the embeds are committed and CI-gated.
- Poll cadence is 10 s: after each transition, wait for the sidebar to update before shooting.

**D3 — Naming.** Series prefix `NN-wt-` (21–25) with two-digit ordering and descriptive slugs, mirroring the readme spec's numbered convention without touching it: `21-wt-proposing.png`, `22-wt-worktree-created.png`, `23-wt-worktree-proposing.png`, `24-wt-commit-and-push.png`, `25-wt-remove-worktree.png`. README `width` attributes are set at apply time from the actual image widths, matching the existing shots' ~360–370 px convention.

## Risks / Trade-offs
- [Toast is transient (~3 s)] → user primed before the creating command; scratch-change fallback re-stages it deterministically.
- [Rehearsal shows the change absent from the sidebar] → identical to the real post-archive state, change dir restored immediately afterwards; nothing user-visible is faked in the shots themselves.
- [WIP push mid-apply] → normal worktrunk flow: the feature branch is meant to be pushed (the gate itself requires "fully pushed"); later commits layer on top as usual.
- [Fresh worktree lacks `node_modules/`] → `mise exec -- bun install` in `.opencode/plugins/openspec` before any test run, per repo AGENTS.md.
- [Missed capture windows] → every state except the toast is stable for minutes; only the toast needs the fallback in D2.

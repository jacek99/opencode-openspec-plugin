# Proposal

## Why

The README and the site describe the worktrunk integration but never link to the product: a visitor who wants to know what worktrunk is has to find `https://worktrunk.dev/` on their own. Every rendered mention of the tool should click through to its site. The front page's worktrunk section also stops at mechanics — it never states what the tool is for: it should clearly say that worktrunk enables parallel AI coding sessions and is the best tool for managing git worktrees.

## What Changes

- Every rendered occurrence of the word "worktrunk" in README.md and the site pages becomes a link to `https://worktrunk.dev/`:
  - README.md: the `Worktrunk integration` heading and the "With the worktrunk integration active" prose.
  - `site/index.html`: the `02 — WORKTRUNK INTEGRATION` kicker, the `Worktrunk: one worktree per proposal` section title, and the four prose mentions ("With worktrunk active…", "Worktrunk adapts to the host…", "A palette toggle turns worktrunk off…", and the new positioning sentence).
  - `site/screenshots.html`: the `Worktrunk Screenshots` group label.
- The front page's worktrunk section intro gains a positioning sentence — "That is what makes worktrunk the best tool for managing git worktrees — one isolated worktree per session is what enables parallel AI coding sessions." — appended after the existing worktree-per-proposal sentence; its `worktrunk` mention joins the link set. No README copy changes.
- Site inline links follow the house external-link pattern (`target="_blank" rel="noopener"`) and get a hover-underline affordance via one scoped CSS rule.
- Answers from the design interview (2026-12-22), kept as scope carve-outs:
  - **Nav pills stay internal.** The top-menu `Worktrunk` pills keep scrolling to the site's own `#worktrunk` section; the existing project-website requirement pinning that behavior stands.
  - **Verbatim UI labels stay plain.** `(worktrunk detected)` and `Remove worktrunk git worktree` keep their exact-string form inside `<code>` spans and caption quotes — no links inside quoted plugin UI labels.
- Recorded assumptions (minor details): only the word itself is wrapped as anchor text; unrendered occurrences (alt attributes, the meta description, CSS comments, href/id attributes) are untouched; README links are plain Markdown (GitHub controls tab behavior).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `readme`: new requirement — the README's rendered worktrunk references link to `https://worktrunk.dev/`, while quoted plugin UI labels in captions stay plain.
- `project-website`: new requirement — the site pages' rendered worktrunk references (kicker, section title, prose, group label) link to `https://worktrunk.dev/` with the house external-link pattern and a hover underline, with nav pills and quoted UI labels explicitly excepted; and a new requirement that the worktrunk section intro state the tool's positioning (parallel AI coding sessions; best tool for managing git worktrees).

## Impact

- Content-only edits to README.md, `site/index.html`, `site/screenshots.html` (wrapping existing words in anchors; the front page's worktrunk section intro also gains one new positioning sentence), plus one scoped rule in `site/style.css` for the hover underline.
- No plugin code, CLI, dependency, or deploy-pipeline changes. The CI site link-integrity check covers internal links and assets only, so external links add no CI surface; no internal reference changes, so the check keeps passing.

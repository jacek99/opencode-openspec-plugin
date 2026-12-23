# Tasks

## 1. Links, hover affordance, and headless tests

- [x] 1.1 README.md: wrap the `Worktrunk integration` heading (L79) as `[Worktrunk](https://worktrunk.dev/)` and "the worktrunk integration" prose (L81) as `[worktrunk](https://worktrunk.dev/)`; captions (L93/L101) and alts (L91/L99) untouched — verify by grep: exactly 2 `https://worktrunk.dev/` occurrences and the word still plain in the 4 caption/alt lines
- [x] 1.2 site/index.html: append the positioning sentence to the section intro (L100–103) — "That is what makes worktrunk the best tool for managing git worktrees — one isolated worktree per session is what enables parallel AI coding sessions." — and wrap the 6 rendered mentions — kicker (L98), section title (L99), prose (L101 incl. the new sentence, L107/L126) — in `<a href="https://worktrunk.dev/" target="_blank" rel="noopener">…</a>`; pill href (L17), `<code>` labels (L127/L133), meta (L7), section id (L96), alt (L145) untouched — verify by grep: exactly 6 product anchors, pill href still `#worktrunk`, `<code>(worktrunk detected)</code>` and `<code>Remove worktrunk git worktree</code>` anchor-free
- [x] 1.3 site/screenshots.html: wrap the `Worktrunk Screenshots` group label (L86) in the same anchor; pill href (L17), figcaptions (L100/L110), alts (L99/L109) untouched — verify by grep: exactly 1 product anchor and the pill href still `index.html#worktrunk`
- [x] 1.4 site/style.css: add the scoped hover rule `p a:hover, .section-title a:hover, .section-count-bar a:hover { text-decoration: underline; }` after the global anchor rule (L63) — verify by grep: rule present and the existing `a { color: inherit; text-decoration: none; }` unchanged
- [x] 1.5 Extend `.opencode/plugins/openspec/src/site.test.ts` with a describe block covering every spec scenario: README.md (read from the repo root) carries the 2 Markdown links; `index.html` has exactly 6 product anchors; `screenshots.html` exactly 1; both nav pills keep their internal hrefs; both `<code>` UI labels stay anchor-free; the hover-underline rule exists in `style.css`; the section intro states the positioning claims (parallel AI coding sessions; best tool for managing git worktrees). Run `mise exec -- bun install` in `.opencode/plugins/openspec`, then `bun test` and `tsc --noEmit` — verify the new block and all existing assertions pass

## 2. Automatic code review

- [x] 2.1 Review the finished change via the ponytail-review skill (`.agents/skills/ponytail-review`) — verify every finding is addressed or explicitly accepted before the change is done
- [x] 2.2 Review the finished change via the caveman-review skill (`.agents/skills/caveman-review`) — verify every finding is addressed or explicitly accepted before the change is done

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.

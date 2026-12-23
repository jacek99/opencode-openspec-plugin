# readme Specification

## Purpose
The repo's public README as a durable project artifact: it tells visitors the plugin is ready to use and install, and shows the sidebar UI through numbered screenshots of a real proposal's lifecycle.

## Requirements

### Requirement: README states the plugin is ready to use
The README SHALL present the plugin as ready to use and install, and SHALL NOT describe it as in planning. The PRD and MVP documents SHALL remain linked as design background.

#### Scenario: Visitor reads the intro
- **WHEN** a visitor opens README.md on GitHub
- **THEN** the intro states the plugin is ready to use and install, links docs/PRD.md and docs/MVP.md as background, and contains no "currently in planning" wording

### Requirement: README embeds numbered sidebar lifecycle screenshots
The README SHALL embed sidebar screenshots stored under `docs/images/`, file names prefixed with two-digit numbers (`01-`, `02-`, ...) in proposal-lifecycle order, each with a one-line caption. The embedded set SHALL show the complete row-state lifecycle from proposal to archive — `Proposing...`, `Ready to apply`, `Applying...`, `Ready to verify`, `Verifying...`, `Ready to archive`, `Archiving...`, and the post-archive state where the change's row leaves the active list — using relative image paths.

#### Scenario: Screenshots section renders
- **WHEN** a visitor opens README.md on GitHub
- **THEN** a Screenshots section between the intro and the Install section shows the numbered images in lifecycle order, each rendering from its relative `docs/images/` path

#### Scenario: Lifecycle coverage
- **WHEN** the numbered image set is viewed in order
- **THEN** it shows the full sidebar row-state ladder from `Proposing...` through `Archiving...` — with the task progress bar where the sidebar shows one — and ends with the post-archive state where the row leaves the active list

### Requirement: README documents the sidebar's actionable labels
The README SHALL document, in an `Actionable Labels` subsection under Screenshots, that clicking the success-colored `Ready to apply`, `Ready to verify`, or `Ready to archive` row label immediately starts a session turn running the corresponding bundled OpenSpec skill (`openspec-apply-change`, `openspec-verify-change`, `openspec-archive-change`), and that a click made while a turn is already running is queued.

#### Scenario: Visitor reads the Actionable Labels subsection
- **WHEN** a visitor opens README.md on GitHub and reads the Screenshots section
- **THEN** an Actionable Labels subsection names the three ready labels and states that clicking each immediately invokes its corresponding OpenSpec skill, with a click during a running turn queued

### Requirement: README embeds the worktrunk screenshot series
The README SHALL embed the five `NN-wt-` prefixed screenshots stored under `docs/images/`, in series order, under a `Worktrunk integration` subsection within the Screenshots section, placed after the `Actionable Labels` subsection, each with a one-line caption and a relative image path. The numbered 01–09 lifecycle series SHALL remain unchanged.

#### Scenario: Subsection renders
- **WHEN** a visitor opens README.md on GitHub
- **THEN** a `Worktrunk integration` subsection under Screenshots shows the five `NN-wt-` images in series order, each rendering from its relative `docs/images/` path with a one-line caption

#### Scenario: Series covers the worktrunk surfaces
- **WHEN** the five embedded images are viewed in order
- **THEN** they show, in order, the `Proposing...` mark before the proposal name enters session context, the `Creating worktree` toast, the `(worktrunk detected)` title marker with the proposal in scope, the `commit & push` blocked-removal hint, and the `Remove worktrunk git worktree` label

#### Scenario: Numbered lifecycle set untouched
- **WHEN** the worktrunk subsection is added
- **THEN** the numbered 01–09 lifecycle screenshots keep their order, captions, and paths exactly as before

### Requirement: README links worktrunk references to the product site
The README's rendered worktrunk mentions — the `Worktrunk integration` subsection heading and its opening prose — SHALL link to `https://worktrunk.dev/`, with the word itself as the anchor text and no other text changed. Quoted plugin UI labels in captions SHALL remain plain, and unrendered occurrences (image alt attributes) SHALL remain untouched.

#### Scenario: Rendered references link through
- **WHEN** a visitor opens README.md on GitHub and reads the Worktrunk integration subsection
- **THEN** the heading's `Worktrunk` and the prose mention of "the worktrunk integration" are links pointing to `https://worktrunk.dev/`

#### Scenario: Quoted UI labels stay plain
- **WHEN** a visitor reads the worktrunk screenshot captions
- **THEN** the quoted labels `(worktrunk detected)` and `Remove worktrunk git worktree` contain no links

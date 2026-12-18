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

# Spec Delta

## Purpose

The repo's public README as a durable project artifact: it tells visitors the plugin is ready to use and install, and shows the sidebar UI through numbered screenshots of a real proposal's lifecycle.

## ADDED Requirements

### Requirement: README states the plugin is ready to use

The README SHALL present the plugin as ready to use and install, and SHALL NOT describe it as in planning. The PRD and MVP documents SHALL remain linked as design background.

#### Scenario: Visitor reads the intro

- **WHEN** a visitor opens README.md on GitHub
- **THEN** the intro states the plugin is ready to use and install, links docs/PRD.md and docs/MVP.md as background, and contains no "currently in planning" wording

### Requirement: README embeds numbered sidebar lifecycle screenshots

The README SHALL embed sidebar screenshots stored under `docs/images/`, file names prefixed with two-digit numbers (`01-`, `02-`, ...) in proposal-lifecycle order, each with a one-line caption. The embedded set SHALL show at least the row states `Proposing...`, `Ready to apply`, and `Applying...` with an X/Y task progress bar, using relative image paths.

#### Scenario: Screenshots section renders

- **WHEN** a visitor opens README.md on GitHub
- **THEN** a Screenshots section between the intro and the Install section shows the numbered images in lifecycle order, each rendering from its relative `docs/images/` path

#### Scenario: Lifecycle coverage

- **WHEN** the numbered image set is viewed in order
- **THEN** it shows the sidebar row states Proposing..., Ready to apply, and Applying... with an X/Y progress bar

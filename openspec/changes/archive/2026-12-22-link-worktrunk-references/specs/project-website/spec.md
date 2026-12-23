# Spec Delta

## ADDED Requirements

### Requirement: Site links worktrunk references to the product site
The site pages' rendered worktrunk mentions — the front page's `02 — WORKTRUNK INTEGRATION` kicker, section title, and prose, and the screenshots page's `Worktrunk Screenshots` group label — SHALL link to `https://worktrunk.dev/` following the house external-link pattern, with a hover underline as the link affordance. Top-menu `Worktrunk` pills and quoted plugin UI labels SHALL remain unchanged.

#### Scenario: Front page references link through
- **WHEN** a visitor reads the front page's worktrunk-integration section
- **THEN** the kicker, the section title, and each prose mention of worktrunk are links to `https://worktrunk.dev/` that open a new tab and underline on hover

#### Scenario: Screenshots group label links through
- **WHEN** a visitor opens the screenshots page
- **THEN** the `Worktrunk Screenshots` group label links to `https://worktrunk.dev/`

#### Scenario: Nav pills stay internal
- **WHEN** a visitor clicks the `Worktrunk` pill in the top menu on either page
- **THEN** the site takes them to the front page's worktrunk-integration section, not to the product site

#### Scenario: Quoted UI labels stay plain
- **WHEN** a visitor reads the front page's tier, disable, and safe-removal prose or the worktrunk screenshot captions
- **THEN** the quoted labels `(worktrunk detected)` and `Remove worktrunk git worktree` contain no links

### Requirement: Worktrunk section states its positioning
The front page's worktrunk section intro SHALL state what the tool is for: that one isolated worktree per session is what enables parallel AI coding sessions, and that worktrunk is the best tool for managing git worktrees — alongside the existing worktree-per-proposal description.

#### Scenario: Visitor reads the positioning statement
- **WHEN** a visitor reads the front page's worktrunk section intro
- **THEN** it states that worktrunk enables parallel AI coding sessions and is the best tool for managing git worktrees

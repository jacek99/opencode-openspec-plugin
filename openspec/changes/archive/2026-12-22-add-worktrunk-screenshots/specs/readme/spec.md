# Spec Delta
## ADDED Requirements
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

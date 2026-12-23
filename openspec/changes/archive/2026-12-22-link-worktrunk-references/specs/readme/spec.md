# Spec Delta

## ADDED Requirements

### Requirement: README links worktrunk references to the product site
The README's rendered worktrunk mentions — the `Worktrunk integration` subsection heading and its opening prose — SHALL link to `https://worktrunk.dev/`, with the word itself as the anchor text and no other text changed. Quoted plugin UI labels in captions SHALL remain plain, and unrendered occurrences (image alt attributes) SHALL remain untouched.

#### Scenario: Rendered references link through
- **WHEN** a visitor opens README.md on GitHub and reads the Worktrunk integration subsection
- **THEN** the heading's `Worktrunk` and the prose mention of "the worktrunk integration" are links pointing to `https://worktrunk.dev/`

#### Scenario: Quoted UI labels stay plain
- **WHEN** a visitor reads the worktrunk screenshot captions
- **THEN** the quoted labels `(worktrunk detected)` and `Remove worktrunk git worktree` contain no links

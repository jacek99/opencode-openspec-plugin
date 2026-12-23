# Spec Delta

## MODIFIED Requirements

### Requirement: Screenshots page reuses all lifecycle screenshots
The site SHALL have a screenshots page, linked as `Screenshots` in the top menu on every page, presenting every screenshot under `docs/images/` — the numbered lifecycle set in lifecycle order, and the five `NN-wt-` worktrunk screenshots (21–25) as a Worktrunk group beside the lifecycle set in a two-column layout — each with its README caption, reusing the repo's files without duplication in git. The deploy SHALL assemble the images next to the pages so relative references resolve.

#### Scenario: Visitor opens the Screenshots page
- **WHEN** a visitor clicks `Screenshots` in the top menu
- **THEN** the screenshots page shows all nine lifecycle screenshots in numbered order in the left column, each with its caption, beside a right-column Worktrunk group showing the five worktrunk screenshots in series order, each with its caption

#### Scenario: No screenshot duplication in the repository
- **WHEN** the site is deployed
- **THEN** the served images are assembled from `docs/images/` at deploy time, and no image copy is committed under `site/`

## ADDED Requirements

### Requirement: Worktrunk section shows the removal gate
The front page's `#worktrunk` section SHALL embed the worktrunk removal-label screenshot as section media, reusing the repo's `docs/images/` file without duplication in git, alongside the section's existing text.

#### Scenario: Section media renders
- **WHEN** a visitor reaches the `#worktrunk` section on the front page
- **THEN** the removal-label screenshot renders within the section from its relative assembled path

#### Scenario: Reused image without duplication
- **WHEN** the site is deployed
- **THEN** the section image is assembled from `docs/images/` and no copy is committed under `site/`

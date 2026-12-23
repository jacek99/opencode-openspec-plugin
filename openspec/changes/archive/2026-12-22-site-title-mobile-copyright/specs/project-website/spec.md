# Spec Delta

## ADDED Requirements

### Requirement: Browser tab titles state the native OpenSpec integration
Both pages SHALL carry a browser tab title built on the phrase `opencode-openspec : native OpenSpec integration within OpenCode`: the front page verbatim, the screenshots page prefixed with `Screenshots — `. The visible header wordmark SHALL remain `opencode-openspec`.

#### Scenario: Front page tab title
- **WHEN** a visitor opens the site's front page
- **THEN** the browser tab reads `opencode-openspec : native OpenSpec integration within OpenCode`

#### Scenario: Screenshots page tab title
- **WHEN** a visitor opens the screenshots page
- **THEN** the browser tab reads `Screenshots — opencode-openspec : native OpenSpec integration within OpenCode`

#### Scenario: Visible wordmark unchanged
- **WHEN** a visitor views either page
- **THEN** the visible header wordmark still reads `opencode-openspec`

### Requirement: Top menu degrades to a hamburger on small screens
Below 900px viewport width with JavaScript enabled, the header SHALL hide the pill row and show a pill-styled hamburger button. Activating the button SHALL reveal the same five nav items with their subtitles, stacked vertically inside the header band; the header SHALL grow to push the page content down rather than overlay it. Tapping any revealed pill, or the button again, SHALL close the menu. At 900px or wider, the pill row SHALL render unchanged with no hamburger button visible.

#### Scenario: Narrow viewport collapses the nav
- **WHEN** the viewport is narrower than 900px
- **THEN** the pill row is hidden and a hamburger button appears in the header

#### Scenario: Opening the menu stacks the items in flow
- **WHEN** the visitor taps the hamburger button
- **THEN** the five nav items with their subtitles appear stacked vertically inside the header band, and the header grows to push the page content down

#### Scenario: Pill or button tap closes the menu
- **WHEN** the menu is open and the visitor taps any nav pill or the hamburger button again
- **THEN** the menu closes

#### Scenario: Wide viewport unchanged
- **WHEN** the viewport is 900px wide or wider
- **THEN** the pill row renders as before, with no hamburger button visible

#### Scenario: JavaScript disabled keeps the pill row
- **WHEN** the viewport is narrower than 900px and JavaScript is disabled or fails to load
- **THEN** the pill row remains visible with today's wrapped layout, and no hamburger button appears

### Requirement: Footer shows the author copyright with an auto-extending year range
Both pages' footer SHALL display `© 2026 Jacek Furmankiewicz`. When the current year is later than 2026, the displayed year SHALL extend to a range ending in the current year — for example `© 2026–2027 Jacek Furmankiewicz` in 2027. The notice SHALL keep 2026 as its start year.

#### Scenario: Notice in 2026
- **WHEN** a visitor views either page while the current year is 2026
- **THEN** the footer band reads `© 2026 Jacek Furmankiewicz`

#### Scenario: Range extends in later years
- **WHEN** the current year is later than 2026
- **THEN** the footer band reads `© 2026–<current year> Jacek Furmankiewicz`

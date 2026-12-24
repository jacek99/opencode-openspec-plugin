# project-website Specification

## Purpose

The project's public website on GitHub Pages: a front page that summarizes the plugin and presents one dedicated section per integration, a screenshots gallery reusing the repo's lifecycle screenshots, the fetched Anthropic design language, and the deploy pipeline plus CI check that keep it trustworthy.

## Requirements

### Requirement: Front page summarizes the plugin
The front page SHALL open with a hero statement — a bold sans lead phrase flowing into a serif continuation — that states what the plugin is: an OpenCode TUI plugin surfacing OpenSpec proposals natively in the sidebar, with per-proposal state, task progress, and launchable lifecycle actions. The front page SHALL also show the install command `opencode plugin add opencode-openspec`.

#### Scenario: Visitor lands on the front page
- **WHEN** a visitor opens the site's front page
- **THEN** the hero statement names the plugin and summarizes what it does in one sentence, and the install command is visible on the page

### Requirement: Hero media band shows the sidebar mid-lifecycle
The front page SHALL follow the hero statement with a full-width near-black media band presenting `docs/images/04-sidebar-applying-progress.png` large, as the design language's media hero.

#### Scenario: Media band under the statement
- **WHEN** a visitor scrolls past the hero statement
- **THEN** a near-black band shows the applying-progress screenshot of the sidebar, large and full-width

### Requirement: Front page has a dedicated OpenSpec-integration section
The front page SHALL carry a section dedicated to the core OpenSpec integration, describing the sidebar's proposal list with per-proposal state (Explore / Propose / Apply), the X/Y task progress bar, the most-current marker, the status-bar fallback when the sidebar is collapsed, and the actionable ready labels that launch the bundled lifecycle skills (`openspec-apply-change`, `openspec-verify-change`, `openspec-archive-change`). The top menu SHALL link to it as `OpenSpec`.

#### Scenario: Visitor reads the OpenSpec section
- **WHEN** a visitor reaches the OpenSpec-integration section
- **THEN** it describes the sidebar proposal list, the per-proposal states, the task progress bar, the status-bar fallback, and the clickable ready labels that start the matching lifecycle skill

#### Scenario: Top menu anchors to the section
- **WHEN** a visitor clicks the `OpenSpec` pill in the top menu
- **THEN** the front page scrolls to the OpenSpec-integration section

### Requirement: Front page has a dedicated worktrunk-integration section
The front page SHALL carry a section dedicated to the worktrunk integration, describing what it does end to end: worktree creation per proposal, tier detection, branch naming, the session move, the disable toggle, the safe removal gate, the removal close flow with its upstream pull refresh, and the verified-additive creation guard. The top menu SHALL link to it as `Worktrunk`.

#### Scenario: Visitor reads the worktrunk section
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it describes worktree creation per proposal when worktrunk is active (tier 1 through the host API, tier 2 through the `wt` CLI), branch naming (`feature/` or `bug/` plus the change name, with the first JIRA-style id from the original prompt when present), and the session moving into the created worktree

#### Scenario: Visitor reads the safety behaviors
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it describes the live disable toggle, the completed-change removal gate with its actionable removal label, silent degradation on creation failure, and the explicit refusal of removal with uncommitted changes

#### Scenario: Visitor reads the removal close flow
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it describes the removal close flow — the session moves home first, the worktree is removed, the default branch is refreshed with a `git pull`, an animated in-flight row (`Removing worktree & pulling upstream...`) spans the wait, and `Closing session....` reads for about a second before the session's tab closes on the home screen
- **AND** it states that the moved-home session is kept — retrievable from the session list with its history

#### Scenario: Visitor reads the pull-failure hold
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it states that a failed pull holds the view open with an error row instead of closing the tab

#### Scenario: Visitor reads the verified-additive creation guard
- **WHEN** a visitor reaches the worktrunk-integration section
- **THEN** it states that worktree creation is verified additive — the session only moves into a directory proven to be a new worktree, never the main checkout or the session's own directory

#### Scenario: Top menu anchors to the section
- **WHEN** a visitor clicks the `Worktrunk` pill in the top menu
- **THEN** the front page scrolls to the worktrunk-integration section

### Requirement: Screenshots page reuses all lifecycle screenshots
The site SHALL have a screenshots page, linked as `Screenshots` in the top menu on every page, presenting every screenshot under `docs/images/` — the numbered lifecycle set in lifecycle order, and the five `NN-wt-` worktrunk screenshots (21–25) as a Worktrunk group beside the lifecycle set in a two-column layout — each with its README caption, reusing the repo's files without duplication in git. The deploy SHALL assemble the images next to the pages so relative references resolve.

#### Scenario: Visitor opens the Screenshots page
- **WHEN** a visitor clicks `Screenshots` in the top menu
- **THEN** the screenshots page shows all nine lifecycle screenshots in numbered order in the left column, each with its caption, beside a right-column Worktrunk group showing the five worktrunk screenshots in series order, each with its caption

#### Scenario: No screenshot duplication in the repository
- **WHEN** the site is deployed
- **THEN** the served images are assembled from `docs/images/` at deploy time, and no image copy is committed under `site/`

### Requirement: Site applies the fetched Anthropic design language
The site SHALL apply the fetched Anthropic design language (saved in the repo with its attribution lines) as its visual contract: warm-ivory canvas, near-black ink text, oat-toned surfaces, 1px hairline separation instead of shadows, small pill-shaped navigation controls, a near-black closing footer band, and typography substituted with Inter, Source Serif 4, and JetBrains Mono.

#### Scenario: Visual contract holds on every page
- **WHEN** a visitor views the front page or the screenshots page
- **THEN** the page background is the ivory canvas, text is near-black ink, surfaces are oat-toned, blocks are separated by hairlines rather than shadows, the top menu uses pill controls, and the page closes with the near-black footer band

### Requirement: Pages deploy on push to develop
A GitHub Actions workflow SHALL deploy the site when a push to `develop` touches `site/**` or `docs/images/**`, assembling `site/` plus `docs/images/` (as `images/`) into the Pages artifact; pushes touching neither SHALL NOT trigger a deployment. The site SHALL use relative asset references so it serves correctly under the project's GitHub Pages path.

#### Scenario: Site change deploys
- **WHEN** a push to `develop` modifies `site/index.html`
- **THEN** the workflow publishes an updated site at the project's Pages URL

#### Scenario: Unrelated change does not deploy
- **WHEN** a push to `develop` touches only files under `.opencode/`
- **THEN** no Pages deployment runs

### Requirement: Site link integrity is CI-gated
The repository's CI test run SHALL include a headless site check that assembles the deploy output the same way the workflow does and fails when any internal link or referenced asset in the site's pages does not resolve to an existing file in that output.

#### Scenario: Broken internal link fails CI
- **WHEN** the site's HTML references an internal page or image that does not exist in the assembled output
- **THEN** the CI test run fails

#### Scenario: Intact site passes CI
- **WHEN** every internal link and referenced image in the site's pages resolves in the assembled output
- **THEN** the CI test run passes

### Requirement: Worktrunk section shows the removal gate
The front page's `#worktrunk` section SHALL embed the worktrunk removal-label screenshot as section media, reusing the repo's `docs/images/` file without duplication in git, alongside the section's existing text.

#### Scenario: Section media renders
- **WHEN** a visitor reaches the `#worktrunk` section on the front page
- **THEN** the removal-label screenshot renders within the section from its relative assembled path

#### Scenario: Reused image without duplication
- **WHEN** the site is deployed
- **THEN** the section image is assembled from `docs/images/` and no copy is committed under `site/`

### Requirement: Site links worktrunk references to the product site
The site pages' rendered worktrunk mentions — the front page's `WORKTRUNK INTEGRATION` kicker, section title, and prose, and the screenshots page's `Worktrunk Screenshots` group label — SHALL link to `https://worktrunk.dev/` following the house external-link pattern, with a hover underline as the link affordance. Top-menu `Worktrunk` pills and quoted plugin UI labels SHALL remain unchanged.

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
Below 900px viewport width with JavaScript enabled, the header SHALL hide the pill row and show a pill-styled hamburger button. Activating the button SHALL reveal the same five nav items with their subtitles, stacked vertically in a panel that opens over the page content below the header band; the page content SHALL NOT shift when the menu opens. Tapping any revealed pill, or the button again, SHALL close the menu. At 900px or wider, the pill row SHALL render unchanged with no hamburger button visible.

#### Scenario: Narrow viewport collapses the nav
- **WHEN** the viewport is narrower than 900px
- **THEN** the pill row is hidden and a hamburger button appears in the header

#### Scenario: Opening the menu stacks the items in a panel over the content
- **WHEN** the visitor taps the hamburger button
- **THEN** the five nav items with their subtitles appear stacked vertically in a panel below the header band, and the page content below does not move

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

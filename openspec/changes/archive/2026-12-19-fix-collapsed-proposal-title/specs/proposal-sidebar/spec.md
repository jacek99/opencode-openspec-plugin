# Spec Delta

## ADDED Requirements

### Requirement: Collapsed detail line colors
When the panel is collapsed and the detail line shows the most-current proposal, the line SHALL follow the expanded rows' color hierarchy: the state label SHALL render in the theme's muted color (unchanged from the collapsed line's current label color) and the proposal name SHALL render in the theme's base text color — the same token the expanded rows use for the name line. The line stays a single line and never becomes a click target; the title line's colors are unaffected.

#### Scenario: Collapsed name matches the expanded rows
- **WHEN** the panel is collapsed and the newest proposal is shown on the detail line
- **THEN** the state label renders in the theme's muted color and the proposal name renders in the theme's base text color, the same color the expanded rows render the name in

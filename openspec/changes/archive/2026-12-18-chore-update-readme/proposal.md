# Proposal

## Why

The plugin is finished and installable — published to npm and registered via `opencode plugin add opencode-openspec` — yet the README still opens with "Currently in planning — see docs/PRD.md … docs/MVP.md" and shows no image of the UI. A visitor cannot tell the tool is ready to use, or what the sidebar actually looks like in a live session.

## What Changes

- Replace the "Currently in planning" status sentence in the README intro with a statement that the plugin is ready to use and install; the PRD/MVP links stay, reframed as design background.
- Add a `## Screenshots` section between the intro and `## Install`, embedding sidebar screenshots captured at the lifecycle transitions of this very change (`chore-update-readme`): numbered `docs/images/01-*` … `04-*` files in proposal-lifecycle order, each with a one-line caption.
- Capture protocol: the user captures each screenshot at a lifecycle pause and stores it under `docs/images/` with its number prefix — Proposing… (mid-propose, shots 01–02), Ready to apply (planning complete, shot 03), Applying… with the X/Y progress bar (during apply, shot 04).
- No plugin code, tests, or packaging changes; no other README sections change.

## Capabilities

### New Capabilities

- `readme`: the repo's public README as a durable project artifact — it presents the plugin as ready to use and install, and embeds numbered sidebar screenshots (stored under `docs/images/`) that cover the proposal lifecycle.

### Modified Capabilities

(none — `plugin-distribution` covers npm registration; README content is new territory)

## Impact

- `README.md` — intro status sentence swapped; new Screenshots section.
- `docs/images/` — new binary assets (user-captured PNGs; not text-reviewable).
- No runtime code touched; validation and the sidebar lifecycle are unaffected.

## Design decisions (grilling record, per openspec/config.yaml)

1. **Screenshot set** — full lifecycle, three row states: `Proposing…`, `Ready to apply`, `Applying… ▕█░░▏ X/Y`. Number prefixes (`01-`, `02-`, …) encode the order. The user captured two Proposing… shots (01, 02) during the first propose pause.
2. **README presentation** — a `## Screenshots` section right after the intro paragraph with one-line captions; the "Currently in planning" sentence is swapped for a ready-to-use statement; no other sections change.
3. **Specs strategy** — a small real `readme` capability instead of `skip_specs: true`. Verified empirically: with `skip_specs` the CLI reports the specs artifact as `skipped`, and the plugin runner accepts only `done | ready | blocked` (`runner.ts:30`) — one unknown status fails the whole fetch and the sidebar shows the CLI-unavailable state, killing the lifecycle screenshots this change exists to capture. Latent bug worth its own future change: the runner should tolerate `skipped`.

# opencode-openspec-plugin

OpenCode OpenSpec status plugin

An OpenCode plugin that surfaces OpenSpec proposals natively in the OpenCode TUI: a collapsible sidebar with per-proposal state and task progress, a status-bar fallback, and an overview page. Currently in planning — see [docs/PRD.md](docs/PRD.md) for requirements and [docs/MVP.md](docs/MVP.md) for the accepted execution plan.

## Install

```sh
opencode plugin add opencode-openspec
```

The plugin is registered globally and loads in every project with an OpenSpec root.

## Development environment

The repo's agent capabilities (skills, subagents) are managed as dependencies with [APM — the Agent Package Manager](https://github.com/microsoft/apm). One manifest (`apm.yml`) declares them; `apm.lock.yaml` pins each package to a commit with a SHA-256 hash per deployed file.

```sh
# 1. Install apm
brew install apm                        # macOS
curl -sSL https://aka.ms/apm-unix | sh  # Linux / macOS without Homebrew

# 2. Clone and install the pinned agent dependencies
git clone git@github.com:jacek99/opencode-openspec-plugin.git
cd opencode-openspec-plugin
apm install
```

`apm install` deploys the pinned skills to `.agents/skills/` and subagents to `.opencode/agents/` for the OpenCode target. From there OpenCode picks them up automatically.

Useful checks:

- `apm doctor` — environment diagnostics
- `apm audit` — verify the working tree matches the lockfile (no drift)
- `apm lock` — re-resolve after editing `apm.yml`; review the lockfile diff like code
- `apm install --frozen` — CI-safe install that fails if the tree disagrees with the lockfile

Other tools used during development: OpenCode, the OpenSpec CLI (`>= 1.11.0 < 3`), Node.js 22+, and the GitHub CLI.

## Bundled agent skills (via apm)

Three packages ship with the repo out of the box (see `apm.yml`), each pinned in `apm.lock.yaml`:

- **[mattpocock/skills](https://github.com/mattpocock/skills)** — software delivery workflow skills straight from Matt Pocock's `.agents` directory: planning maps (wayfinder), requirement grilling, research, prototyping, TDD, code review, domain modeling.
- **[JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman)** — token-efficiency modes and lean engineering discipline for coding agents: the caveman output-compression family, the cavecrew subagents, and skills like lean-build, safe-refactor and verify-and-stop.
- **[DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)** — lazy senior dev mode for coding agents: the smallest change that fully solves the task. Pack of 7 skills, incl. `ponytail-review`, `ponytail-audit` and `ponytail-task-to-pr`.

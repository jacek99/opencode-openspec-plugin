# opencode-openspec-plugin

OpenCode OpenSpec status plugin

## apm-managed skills

- [ponytail](https://github.com/DietrichGebert/ponytail) — lazy senior dev mode: the smallest change that fully solves the task (pack of 7 skills, incl. `ponytail-review` and `ponytail-audit`); deployed to `.agents/skills/` via [apm](https://github.com/microsoft/apm) — run `apm install` to restore. |
The [ponytail](https://github.com/DietrichGebert/ponytail) skill pack is managed
as an [APM](https://github.com/microsoft/apm) dependency for the `opencode` target: `apm.yml`
declares it (`DietrichGebert/ponytail`), `apm.lock.yaml` pins the exact commit
(`5cc6136`), and the skills deploy to `.agents/skills/`. After a fresh clone or
pull, run `apm install` to materialize them.

| Skill | What it does |
|-------|--------------|
| `ponytail` | Lazy senior dev mode: the smallest change that fully solves the task. Triggered by "ponytail", "be lazy", "simplest solution", "yagni", or complaints about over-engineering. Levels: `lite`, `full` (default), `ultra`. |
| `ponytail-audit` | One-shot ranked quality audit of the whole repo: bugs, security holes, what breaks under load, risky code without tests, slow paths, what to delete or merge. Changes nothing. |
| `ponytail-debt` | One-shot ledger of every `shortcut:` comment (older `ponytail:` ones) so a deferral can't quietly become permanent. Changes nothing. |
| `ponytail-gain` | One-shot scoreboard of ponytail's measured savings (code, cost, speed). |
| `ponytail-help` | One-shot quick reference for ponytail levels, skills, and commands. |
| `ponytail-review` | Quality review of a change: correct, safe, holds under load, tested, fast, lean. Reads the connected code, not only the diff. Each finding explained in plain English. |
| `ponytail-task-to-pr` | Turns a task into a GitHub PR, then reviews and fixes it until nothing is left (worktree, branch, code, tests, PR, up to 10 review rounds). Explicit invocation only — it pushes to GitHub, so the agent never runs it on its own. |
An OpenCode plugin that surfaces OpenSpec proposals natively in the OpenCode TUI: a collapsible sidebar with per-proposal state and task progress, a status-bar fallback, and an overview page. Currently in planning — see [docs/PRD.md](docs/PRD.md) for requirements and [docs/MVP.md](docs/MVP.md) for the accepted execution plan.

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

Other tools used during development: OpenCode, the OpenSpec CLI (`>= 2.0.0`), Node.js 22+, and the GitHub CLI.

## Bundled agent skills (via apm)

Two packages ship with the repo out of the box (see `apm.yml`), each pinned in `apm.lock.yaml`:

- **[mattpocock/skills](https://github.com/mattpocock/skills)** — software delivery workflow skills straight from Matt Pocock's `.agents` directory: planning maps (wayfinder), requirement grilling, research, prototyping, TDD, code review, domain modeling.
- **[JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman)** — token-efficiency modes and lean engineering discipline for coding agents: the caveman output-compression family, the cavecrew subagents, and skills like lean-build, safe-refactor and verify-and-stop.

# opencode-openspec-plugin

OpenCode OpenSpec status plugin

An OpenCode plugin that surfaces OpenSpec proposals natively in the OpenCode TUI: a collapsible sidebar with per-proposal state and task progress,
a status-bar fallback.

## Install

```sh
opencode plugin add opencode-openspec
```

The plugin is registered globally and loads in every project with an OpenSpec root.

## Why?

Parallel AI coding sessions are key in unlocking max productivity with coding agents.

However, they require constant context switching between multiple parallel sessions, which
can be challenging. Especially over long coding sessions.

This plugin is designed to instantly inform you visually where you are in any particular
OpenSpec coding session within OpenCode and quickly restore your mental context.

It also allows to keep all your OpenSpec proposals in a healthy state and avoid forgetting to
verify or archive them at the end of the 'apply' coding phase.

## Screenshots

The sidebar surfaces each proposal's OpenSpec state through its full lifecycle, from proposing to done:

<img src="docs/images/01-sidebar-proposing.png" width="362" alt="Proposing...">

*01 — The OpenSpec section appears in the sidebar while a change is being proposed.*

<img src="docs/images/02-proposing-with-proposal-title.png" width="367" alt="Proposing... with the change title visible">

*02 — Proposing... with the change title row visible.*

<img src="docs/images/03-sidebar-ready-to-apply.png" width="367" alt="Ready to apply">

*03 — Planning complete: the row flips to "Ready to apply" with the task bar at 0/8.*

<img src="docs/images/04-sidebar-applying-progress.png" width="367" alt="Applying... with progress">

*04 — During apply: the progress bar fills as tasks complete (2/8).*

<img src="docs/images/05-ready-to-verify.png" width="367" alt="Ready to verify">

*05 — All tasks complete: the row turns "Ready to verify" with a full 8/8 bar.*

<img src="docs/images/06-verifying.png" width="367" alt="Verifying...">

*06 — Verifying: the change is reviewed against its artifacts before archiving.*

<img src="docs/images/07-ready-to-archive.png" width="367" alt="Ready to archive">

*07 — Verification passed: the row turns "Ready to archive" with a full bar.*

<img src="docs/images/08-archiving.png" width="367" alt="Archiving...">

*08 — Archiving: the change is archived and its spec deltas are synced into the main specs.*

<img src="docs/images/09-done.png" width="367" alt="Done">

*09 — Done: the archived change leaves the active list and the sidebar returns to its empty state.*

### Actionable Labels

The success-colored `Ready to apply`, `Ready to verify`, and `Ready to archive` labels are clickable: clicking one immediately starts a session turn running the corresponding bundled OpenSpec skill:

- `Ready to apply` → `openspec-apply-change`
- `Ready to verify` → `openspec-verify-change`
- `Ready to archive` → `openspec-archive-change`

A click made while a turn is already running is queued. The started turn runs on the model selected in the prompt.

### [Worktrunk](https://worktrunk.dev/) integration

With the [worktrunk](https://worktrunk.dev/) integration active, `openspec new change` moves the session into a per-change git worktree — announced by a toast, marked in the sidebar title, and closed out by a safe-removal gate:

<img src="docs/images/21-wt-proposing.png" width="367" alt="Proposing mark before the proposal name enters session context">

*21 — The Proposing... mark before the proposal name enters session context.*

<img src="docs/images/22-wt-worktree-created.png" width="367" alt="Creating worktree toast announcing the new worktree">

*22 — A toast announces the new worktree (~3s).*

<img src="docs/images/23-wt-worktree-proposing.png" width="367" alt="(worktrunk detected) title marker with the Proposing row">

*23 — The (worktrunk detected) title marker beside the Proposing... row in the worktree.*

<img src="docs/images/24-wt-commit-and-push.png" width="367" alt="commit &amp; push / before worktree removal hint">

*24 — Removal blocked: commit & push / before worktree removal while the branch is dirty or unpushed.*

<img src="docs/images/25-wt-remove-worktree.png" width="367" alt="Remove worktrunk git worktree label">

*25 — Gate open: the clickable Remove worktrunk git worktree label once the change has left the active list and the worktree is clean and fully pushed.*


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

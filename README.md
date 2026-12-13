# opencode-openspec-plugin
OpenCode OpenSpec status plugin

## Ponytail skills (installed with apm)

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

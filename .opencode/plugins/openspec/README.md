# opencode-openspec

OpenCode plugin that surfaces OpenSpec change proposals. This slice ships the
data layer: it probes the `openspec` CLI version once per session and joins
`openspec list --json` with `openspec status --all --json` into a typed
proposal list. Sidebar, footer, and overview UI arrive in later slices.

## Requirements

- OpenCode 2.x (`@opencode/plugin >= 2` peer dependency)
- OpenSpec CLI `>= 1.11.0, < 3` on your PATH — install with
  `npm i -g @fission-ai/openspec`. The bare npm name `openspec` is an
  unrelated placeholder package; do not install it.
- [bun](https://bun.sh), for dev dependencies and tests

## Security posture
Socket's analysis flags shell access: that is by design — the plugin spawns
the `openspec` CLI (`openspec list --json`, `openspec status --all --json`)
and nothing else; there is no network, filesystem, or eval use. The
`recently published` and `unpopular package` alerts decay as the package
ages and adoption grows. Current analysis:
<https://socket.dev/npm/package/opencode-openspec>

## Install

```bash
opencode plugin add opencode-openspec
```

OpenCode registers the package globally, so the plugin loads in every project.

Start `opencode` in a project with an OpenSpec root. The plugin logs one line
at init — visible in OpenCode's server log (`--print-logs` stderr or
`~/.local/share/opencode/log/opencode.log`):

```
[openspec] openspec CLI 2.4.1
```

or `[openspec] openspec CLI unavailable` when no supported CLI is on PATH.

## Run `/reload` after installing or upgrading the openspec CLI

The CLI version is probed once at plugin startup and assumed for the whole
session. If you install or upgrade the openspec CLI while OpenCode is
running, run `/reload` — OpenCode re-runs plugin init and re-probes.

## Develop

OpenCode auto-discovers plugins under `.opencode/plugins/` — no config
change needed. Install a local copy:

```bash
git clone https://github.com/jacek99/opencode-openspec-plugin
mkdir -p YOURPROJECT/.opencode/plugins
cp -r opencode-openspec-plugin/.opencode/plugins/openspec YOURPROJECT/.opencode/plugins/
cd YOURPROJECT/.opencode/plugins/openspec
bun install
```

Keep only one copy. A checkout that keeps this local copy while the package is
also installed globally fails to load one of the two — the server log shows
`plugin ID opencode-openspec is already registered`.

```bash
bun test
```

Tests run the runner over inline payloads captured from the real 1.x and 2.x
CLIs (see `research/` in the repo root for the verified contracts).

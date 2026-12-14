# OpenSpec CLI 1.x — verified JSON contracts
Ticket: plugin must support both openspec 1.x and 2.x (2.0.0 contracts verified in `research/openspec-cli-2.0.0-contracts.md`).
Source of truth: the real npm package **`@fission-ai/openspec`** (the bare `openspec` name on npm is an unrelated 2019 placeholder — never `npx openspec@1.x`). Highest 1.x on npm: **1.17.0**. Exercised via `npx -y @fission-ai/openspec@1.17.0` against a scratch project at `/tmp/opencode/openspec-1x/scratch` (inited by 1.17.0 `init --tools none`, `openspec/config.yaml` defaults to `schema: spec-driven`), changes `add-rate-limit` (proposal + design + tasks 4 tasks 2 checked + specs delta), `bare-minimum` (proposal only, later archived as `2026-12-13-bare-minimum`), `probe-1` (proposal only). Floor version 1.11.0 also exercised. Recorded 2026-12-13.

## 0. Version flag — identical bare-semver shape on 1.x and 2.x
| Command | stdout (verbatim) | exit |
| --- | --- | --- |
| `@fission-ai/openspec@1.17.0 --version` | `1.17.0\n` | 0 |
| `@fission-ai/openspec@1.17.0 version` | `OpenSpec 1.17.0 (npm, temporary)\n` | 0 |
| installed CLI `--version` | `2.4.1\n` | 0 |
| installed CLI `version` | `OpenSpec 2.4.1 (npm, global)\n` | 0 |

(The installed CLI at `/usr/local/sbin/openspec` → `@fission-ai/openspec` is now **2.4.1**, not the 2.0.0 the earlier doc was verified against; `--version` output is unchanged in shape.)
- `--version` prints **bare semver on a single line** on both majors → parse with `^(\d+)\.(\d+)\.(\d+)$` and branch on major. Prefer `--version` over the `version` subcommand: the latter decorates with install mode (`npm, global` etc.).
- Both forms exit 0.

## 1. `openspec list --json` — same shape as 2.0.0, one improvement
```json
{
  "changes": [
    { "name": "bare-minimum", "completedTasks": 0, "totalTasks": 0,
      "lastModified": "2026-12-14T01:19:08.323Z", "status": "no-tasks" },
    { "name": "add-rate-limit", "completedTasks": 2, "totalTasks": 4,
      "lastModified": "2026-12-14T01:19:08.321Z", "status": "in-progress" }
  ],
  "root": { "path": "/tmp/opencode/openspec-1x/scratch", "source": "nearest" }
}
```
- Fields per change: `name`, `completedTasks`, `totalTasks`, `lastModified`, `status` — the exact 2.0.0 set.
- `status` vocabulary: **`no-tasks` | `in-progress` | `complete`** (same as 2.0.0; `no-tasks` = no `tasks.md`).
- Sort: most-recent-first by default (observed `bare-minimum` at `.323Z` before `add-rate-limit` at `.321Z`); `--sort name` works.
- **Archived entries carry an explicit `"archived": true` field** — the one real delta vs 2.0.0, which flags archives only by the date-prefixed name:
```json
{ "name": "2026-12-13-bare-minimum", "completedTasks": 0, "totalTasks": 0,
  "lastModified": "2026-12-14T01:19:08.323Z", "status": "no-tasks", "archived": true }
```
  Default listing excludes archived; `--archived` lists only archived; `--all` lists both.
- Zero changes with a root: `changes: []` + `root` — **no `message` field** on 1.17.0. (The 2.0.0 doc recorded `"message": "No active changes."` here; the live 2.4.1 also omits it, so do not rely on `message` on either major. `status --all --json` *does* keep the message when empty.)

### `lastModified` semantics — same as 2.0.0
Max file mtime over **every** file in the change dir, ISO-8601 UTC. Verified by `touch -d` probes on an unknown file (`notes.md`): older (2026-12-01) does not move it, newer (2026-12-20 10:00 local −0600) → `2026-12-20T16:00:00.000Z`. `list` has had this field since 0.18.0, so all of 1.x has it.

## 2. `openspec status --all --json` — same envelope as 2.0.0, and it HAS `missingDeps`
Wrapper: `changes[]`, `root{path, source}`. Per-change keys (observed order): `changeName`, `schemaName`, `planningHome{kind,root,changesDir,defaultSchema}`, `changeRoot`, `artifactPaths{proposal|specs|design|tasks → {outputPath, resolvedOutputPath, existingOutputPaths[]}}`, `isPlanningComplete`, `isComplete`, `applyRequires[]`, `nextSteps[]`, `actionContext{mode, sourceOfTruth, planningArtifacts, linkedContext, allowedEditRoots, requiresAffectedAreaSelection, constraints}`, `artifacts[]` — the identical 2.0.0 key list.

`artifacts[]` entries: `{id, outputPath, status, requires[]}` plus **`missingDeps[]` on blocked artifacts** (absent on 2.0.0, present on 1.11.0 and 1.17.0):
```json
{ "changeName": "bare-minimum",
  "artifacts": [
    { "id": "proposal", "outputPath": "proposal.md", "status": "done",   "requires": [] },
    { "id": "specs",   "outputPath": "specs/**/*.md", "status": "ready", "requires": ["proposal"] },
    { "id": "design",  "outputPath": "design.md",     "status": "ready", "requires": ["proposal"] },
    { "id": "tasks",   "outputPath": "tasks.md",      "status": "blocked", "requires": ["specs", "design"], "missingDeps": ["specs", "design"] }
  ],
  "isPlanningComplete": false, "isComplete": false,
  "applyRequires": ["tasks"],
  "nextSteps": ["Run openspec instructions specs --change \"bare-minimum\" --json before writing that artifact."] }
```
- `status` vocabulary: **`done` | `ready` | `blocked`** — same as 2.0.0; artifact status is file existence, `blocked` = not all `requires` done.
- `missingDeps` = the not-yet-done subset of `requires` — 1.x provides it directly; no client-side derivation needed. **2.0.0 is the odd version out** (it lacks the field), so the plugin should derive client-side anyway and treat 1.x `missingDeps` as a bonus.
- `isComplete` = all 4 artifact files exist under `spec-driven` (verified: `add-rate-limit` reports `isComplete: true` at `completedTasks: 2/4`), and `nextSteps` for a complete change reads `"All planning artifacts are complete. Run openspec instructions apply …"` — same semantics and surprise as 2.0.0.
- `changeName`, not `name` — join with `list --json` by renaming one side, exactly as on 2.0.0.
- Archived changes excluded from `--all` (verified post-archive: only the active change is listed).

## 3. Error surface — identical to 2.0.0, traps included
| Case | Exit | Output |
| --- | --- | --- |
| `list --json`, no `openspec/` root | **1** | Valid JSON: `changes: []`, `root: null`, `status: [{severity: "error", code: "no_openspec_root", message: "No OpenSpec root found from the current directory.", target: "openspec.root", fix: "Run openspec init to create a root here."}]` |
| `list` (text), no root | 1 | stderr: `✖ Error: No OpenSpec root found from the current directory.` + `Fix:` line |
| **`status --all --json`, no root** | **0** | `changes: []`, `message: "No active changes."`, `root: {path: <cwd>, source: "implicit"}` — **no error block** |
| `list --json`, root but zero changes | 0 | `changes: []` + `root{source: "nearest"}` (no `message`) |
| `status --all --json`, root but zero changes | 0 | `changes: []`, `message: "No active changes."`, `root{source: "nearest"}` |
| `status --json` without `--change`/`--all` | 1 | `{status: [{severity: "error", code: "change_error", message: "Missing required option --change (or --all for every active change). Available changes:\n  add-rate-limit\n  bare-minimum"}]}` |
| `status --change nope --json` | 1 | `{status: [{severity: "error", code: "change_error", message: "Change 'nope' not found. Available changes: …"}]}` |

Both 2.0.0 traps reproduce verbatim on 1.x:
1. `status --all --json` **cannot detect "not an OpenSpec project"** (exit 0, empty, no error; only weak signal `root.source: "implicit"`). Probe with `list --json` first, then use `status --all --json` for the checklist.
2. Error JSON lives in the top-level `status[]` envelope (`severity`, `code`, `message`, sometimes `target`/`fix`); codes `no_openspec_root` and `change_error` are identical. Parse for `status[]` before trusting `changes[]`; still guard a plain-parse failure for CLI-not-installed/crash.

## 4. `openspec archive <name> -y --json` — matches the 2.0.0 shape
With spec sync:
```json
{ "archive": { "change": "add-rate-limit", "archivedAs": "2026-12-13-add-rate-limit",
    "path": "/tmp/opencode/openspec-1x/scratch/openspec/changes/archive/2026-12-13-add-rate-limit",
    "specsUpdated": true, "totals": { "added": 1, "modified": 0, "removed": 0, "renamed": 0 } },
  "root": { "path": "/tmp/opencode/openspec-1x/scratch", "source": "nearest" } }
```
With `--skip-specs`: same shape, `specsUpdated: false`, no `totals` (bare-minimum archive). Side effect matches 2.0.0: the delta spec materializes as `openspec/specs/rate-limit/spec.md`.

## 5. `openspec list --specs --json` — no recency, same as 2.0.0
```json
{ "specs": [ { "id": "rate-limit", "requirementCount": 1 } ], "root": { "path": "/tmp/opencode/openspec-1x/scratch", "source": "nearest" } }
```
No `lastModified` for specs on 1.x either — spec recency requires the plugin's own `stat` of `openspec/specs/**/*.md`.

## Conclusions
- The 1.x JSON surface the plugin needs is **shape-compatible with 2.0.0**: same `list --json` fields, same status vocabularies, same `status --all --json` envelope and key names, same error codes/exit codes, same no-root discrimination, same `lastModified` semantics, same archive and specs shapes. One adapter branch can serve both majors.
- Only two adapter-relevant deltas, both in 1.x's favor: `artifacts[].missingDeps` **present** (2.0.0 lacks it) and `list --json` archived entries carry an explicit `archived: true` (2.0.0 flags archives only by date-prefixed name). Consume both defensively.
- Do not rely on `message` in empty `list --json` output — absent on both 1.17.0 and live 2.4.1.

## Plugin floor recommendation
- **Earliest usable 1.x: 1.11.0** — the minor that added `status --all` (PR #1301, verified in the GitHub CHANGELOG). Empirically re-verified on 1.11.0 in the fixture: `list --json` has the full 5-field change shape (incl. `lastModified`, present since 0.18.0) and `status --all --json` emits the identical envelope incl. `missingDeps`; both exit 0. Recommend supporting `>= 1.11.0 < 3` with a `--version` major switch.
- Exact adapter-relevant deltas vs the verified 2.0.0 contracts:
  1. `status --all --json` → `artifacts[]` gains `missingDeps[]` on blocked artifacts (2.0.0: derive client-side from `requires[]` − done).
  2. `list --json --archived|--all` → entries gain `archived: true` (2.0.0: detect only via date-prefixed `name`).
  3. Everything else — `name`↔`changeName` join key, `no-tasks|in-progress|complete` change status, `done|ready|blocked` artifact status, `root{path,source}` with `implicit` as the weak no-root signal, `no_openspec_root`/`change_error` codes and exit codes, `lastModified` = max-mtime ISO-8601 UTC, `isComplete` = all-4-artifacts-exist (not task completion), archive/specs JSON shapes — **identical: none.**
- Version detection: run `<openspec> --version`, expect one bare semver line, exit 0 on both majors; fall back to the `version` subcommand only if the flag is unsupported (it strips `OpenSpec … (npm, global)` decoration). The npm package to check for is `@fission-ai/openspec`, never `openspec`.

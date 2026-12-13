# OpenSpec CLI 2.0.0 — verified JSON contracts

Ticket: #2 ("Verify openspec CLI JSON contracts on the installed 2.0.0").
Source of truth: the locally installed `openspec` CLI, **v2.0.0** (`/usr/local/sbin/openspec`), exercised against a scratch project at `/tmp/opencode/openspec-scratch` (schema `spec-driven`, changes `add-rate-limit` (4 tasks, 2 checked), `add-search` (archived), `bare-minimum` (proposal only)). Recorded 2026-12-13. Diffs are against the 2.4.1-documented shapes in `research/opencode-plugin-api.md` §5.

**No `--json` flag is missing on 2.0.0.** Both `openspec list --json` and `openspec status --all --json` exist and emit parseable JSON, including on error paths.

## 1. `openspec list --json` — identical shape to the 2.4.1 docs

```json
{
  "changes": [
    { "name": "add-search", "completedTasks": 1, "totalTasks": 1,
      "lastModified": "2026-12-13T21:55:01.943Z", "status": "complete" }
  ],
  "root": { "path": "/tmp/opencode/openspec-scratch", "source": "nearest" }
}
```

- Fields per change: `name`, `completedTasks`, `totalTasks`, `lastModified`, `status`. Exactly the documented 2.4.1 set — no more, no less.
- `status` vocabulary confirmed: **`no-tasks` | `in-progress` | `complete`** (all three observed; `no-tasks` = change without `tasks.md`).
- Archived changes are **excluded** from the default listing. `--archived` lists only archived (name becomes the archive dir name, date-prefixed: `2026-12-13-add-search`); `--all` lists both, archived flagged only by that name shape — **no `archived: true` field**.
- Sort is most-recent-first (`--sort recent`, default).
- With a root but zero changes: `changes: []` plus `"message": "No active changes."`.

### `lastModified` semantics

**Max file mtime over every file under the change directory** — not just the 4 artifacts:

- Verified by `touch -d` experiments: setting `proposal.md`/`design.md`/`specs/**` to 2026-12-10 and `tasks.md` to 2026-12-12 yields `2026-12-12T15:30:00.000Z` (= 09:30 at local −0600 → so the value is **ISO-8601 UTC**).
- Bumping only a *nested* file (`specs/api-spec/spec.md`) moves it; so specs deltas count.
- Bumping an *unknown* file (`notes.md` — not an OpenSpec artifact) also moves it. Any file in the dir counts.
- So the plugin does **not** need its own mtime scan for change recency — the CLI already provides it. Caveat: it does *not* cover specs recency (see §4).

## 2. `openspec status --all --json` — same core, richer envelope, one field missing

Per-change entry keys (in observed order): `changeName`, `schemaName`, `planningHome{kind,root,changesDir,defaultSchema}`, `changeRoot`, `artifactPaths{proposal|specs|design|tasks → {outputPath, resolvedOutputPath, existingOutputPaths[]}}`, `isPlanningComplete`, `isComplete`, `applyRequires[]`, `nextSteps[]`, `actionContext{mode, sourceOfTruth, planningArtifacts[], linkedContext, allowedEditRoots[], requiresAffectedAreaSelection, constraints[]}`, `artifacts[]`. Wrapper: `changes[]`, `root{path, source}`.

`artifacts[]` entries: `{id, outputPath, status, requires[]}`.

```json
{ "changeName": "bare-minimum",
  "artifacts": [
    { "id": "proposal", "outputPath": "proposal.md", "status": "done",   "requires": [] },
    { "id": "specs",   "outputPath": "specs/**/*.md", "status": "ready", "requires": ["proposal"] },
    { "id": "design",  "outputPath": "design.md",     "status": "ready", "requires": ["proposal"] },
    { "id": "tasks",   "outputPath": "tasks.md",      "status": "blocked", "requires": ["specs", "design"] }
  ],
  "isPlanningComplete": false, "isComplete": false,
  "applyRequires": ["tasks"],
  "nextSteps": ["Run openspec instructions specs --change \"bare-minimum\" --json before writing that artifact."] }
```

- `status` vocabulary: **`done` | `ready` | `blocked`** (matches the 2.4.1 doc's `[x]`/`[ ]`/`[-]`). `blocked` = an artifact whose `requires` are not all `done` (tasks blocked when specs/design missing). Artifact status is **file existence**, not content.
- **`missingDeps` is absent on 2.0.0** (2.4.1 docs list it on artifacts; `grep` over the output: 0 hits). Derive it client-side from `requires[]` minus done artifacts if needed.
- **`changeName`, not `name`** — correlate with `list --json` by renaming one side.
- Extra undocumented-on-2.4.1 fields present: `schemaName`, `planningHome`, `changeRoot`, `artifactPaths`, `isPlanningComplete`, `applyRequires`, `actionContext`. All harmless; consume what you need, ignore the rest.
- `nextSteps` is always a 1-element string array in every observed state (planning incomplete → "Run openspec instructions <artifact> …"; complete → "All planning artifacts are complete. Run openspec instructions apply …").
- Archived changes are **excluded** (`--all` here means all *active*, not including archive).

### ⚠️ `isComplete` semantics — a decision-relevant surprise

`isComplete` = **all 4 artifact files exist** under the `spec-driven` schema (the 2.0.0 default) — *not* task completion. Verified: `add-rate-limit` reports `isComplete: true` while `completedTasks: 2 / totalTasks: 4`. And `design.md` is a **required artifact for completeness** on 2.0.0: without it, `isComplete: false` and `nextSteps` nags to write design. This contradicts the map's standing note "design.md is optional in OpenSpec" — it is optional to *write*, but the CLI counts it in `isComplete`. The plugin's state model must either follow the CLI (design counts) or compute its own completeness; recommend following the CLI and joining task progress from `list --json`.

## 3. Error surface (the part the plugin must design against)

| Case | Exit | Output |
| --- | --- | --- |
| `list --json`, no `openspec/` root | **1** | Valid JSON: `changes: []`, `root: null`, `status: [{severity: "error", code: "no_openspec_root", message: "No OpenSpec root found from the current directory.", target: "openspec.root", fix: "Run openspec init to create a root here."}]` |
| `list` (text), no root | 1 | stderr: `✖ Error: No OpenSpec root found from the current directory.` + `Fix:` line |
| **`status --all --json`, no root** | **0** | `changes: []`, `message: "No active changes."`, `root: {path: <cwd>, source: "implicit"}` — **no error block at all** |
| `status` (text), no root | 0 | same empty rendering |
| `status --json` without `--change`/`--all` | 1 | `{status: [{severity: "error", code: "change_error", message: "Missing required option --change (or --all for every active change). Available changes: …"}]}` |
| `status --change <unknown> --json` | 1 | `{status: [{severity: "error", code: "change_error", message: "Change 'X' not found. Available changes: …"}]}` |

Two traps:

1. **`status --all --json` cannot detect "not an OpenSpec project"**: exit 0, empty `changes`, no error — the only weak discriminator is `root.source: "implicit"` vs `"nearest"`. The plugin must probe with `list --json` (exit 1 + `no_openspec_root`) for the absent-CLI/absent-root state, then use `status --all --json` for the checklist.
2. Error JSON lives in a **top-level `status[]` envelope** (`severity`, `code`, `message`, sometimes `target`/`fix`) — same envelope shape across `no_openspec_root` and `change_error`. Design the parser to check for `status[]` *before* trusting `changes[]`, and guard a plain-parse failure for the CLI-not-installed / crashed case.

## 4. `openspec archive <name> -y --json` — matches 2.4.1 docs

```json
{ "archive": { "change": "add-search", "archivedAs": "2026-12-13-add-search",
    "path": "/tmp/opencode/openspec-scratch/openspec/changes/archive/2026-12-13-add-search",
    "specsUpdated": true, "totals": { "added": 1, "modified": 0, "removed": 0, "renamed": 0 } },
  "root": { "path": "/tmp/opencode/openspec-scratch", "source": "nearest" } }
```

Side effect on `openspec/specs/`: archived change's delta spec materialized as `openspec/specs/search-spec/spec.md`.

## 5. `openspec list --specs --json` — no recency

```json
{ "specs": [ { "id": "search-spec", "requirementCount": 1 } ], "root": { … } }
```

No `lastModified` for specs — the CLI answers spec recency nowhere. If the plugin wants spec recency it must stat `openspec/specs/**/*.md` itself; for *change* recency `list --json` already suffices.

## Conclusions

- **Minimum CLI version the plugin can require: 2.0.0.** Every flag/field the plugin needs exists on the installed 2.0.0, and `list --json` matches the 2.4.1-documented shape exactly. Pin `>= 2.0.0`; anything 2.0.0+ (incl. current 2.4.1) is a compatible superset — except consumers of `artifacts[].missingDeps`, which 2.0.0 lacks.
- **Consume**: `openspec list --json` → `changes[].{name, completedTasks, totalTasks, lastModified, status}` (recency + task progress + status); `openspec status --all --json` → `changes[].{changeName, artifacts[].{id,status}, isPlanningComplete, isComplete, nextSteps}` (checklist). Join on `name` ↔ `changeName`. Ignore the 2.0.0-only extras.
- **Error surface**: exit code + `status[]` JSON envelope; `no_openspec_root` (exit 1, only surfaced by `list`) for absent project; `change_error` for unknown change or missing selector; `status --all --json` *never* errors (exit 0, empty `changes`) — probe with `list --json` first. Still guard JSON-parse failure for CLI-not-installed/crash.
- **`lastModified`** = max mtime over all files in the change dir, ISO-8601 UTC — use it directly; no separate mtime scan needed for changes (specs recency is NOT provided by the CLI).
- **Notable diffs vs 2.4.1 docs**: `missingDeps` absent from 2.0.0 `artifacts[]`; `status --all --json` carries large undocumented extras (`planningHome`, `artifactPaths`, `actionContext`, `isPlanningComplete`, `applyRequires`); and `isComplete` requires `design.md` under the 2.0.0 default `spec-driven` schema — the "design.md optional" map note holds only for writing it, not for the CLI's completeness signal.

## Testing: every feature ships with headless tests run by CI

All functionality must include thorough headless tests in the same change: unit tests for logic, and `@opentui/solid` `testRender` frame assertions for TUI rendering (no TTY or OpenCode host required). Cover every spec scenario the change touches, including error and empty states. Tests live in `.opencode/plugins/openspec/src/*.test.ts(x)`; CI runs `bun test` and `tsc --noEmit` on every PR and push to `develop`, so new test files are gated automatically. A feature whose tests are missing, skipped, or only runnable manually is incomplete.

## Fresh worktree: install plugin deps first
`node_modules/` is gitignored, so a fresh checkout or worktree starts without installed deps and the TUI plugin fails to load with `Cannot find package '@opencode/schema'`. Run `mise exec -- bun install` in `.opencode/plugins/openspec` before any test or typecheck run.

## Worktrunk logic must gate on installed wt
Never assume the `wt` CLI is installed. Every Worktrunk code path — spawning `wt`, reading or writing worktrunk storage, calling host worktree/session APIs, moving a session, or rendering a Worktrunk control — must first pass the shared detection check in `.opencode/plugins/openspec/src/worktrunk.ts` (`wtDetected()` / `reclassify()`); no ad-hoc detection. No `wt` means tier 3: plain OpenSpec behavior with no integration I/O. Ship a headless test with `wtOnPath: () => false` for every new gated path.

## Rebuild the code-review-graph index at OpenSpec boundaries

Run `code-review-graph build` (full index rebuild):

- after the end of every OpenSpec proposal
- before starting any OpenSpec explore or propose phase

The hooks only update the graph incrementally on edits; a rebuild at these
boundaries guarantees a complete index before spec work reads it.

## Grilling: one question at a time

When openspec/config.yaml routes design questions through the grilling skill
(explore and propose phases), ask the user ONE question per message — never a
batched round. Each message presents the question and its recommended answer,
then waits for the reply before asking the next question. Batch multiple
questions into one round only when the user explicitly asks for a batch.

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**This project has a knowledge graph. Start with the code-review-graph
MCP tools to narrow scope, then read the source.** The graph is cheaper than scanning files and
gives you structural context (callers, dependents, test coverage) that file search cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes_tool(include_source=True, expand_neighbors=True)`
- **Understanding impact**: `get_impact_radius_tool` instead of manually tracing imports
- **Code review**: `detect_changes_tool` + `get_review_context_tool` instead of reading entire files
- **Finding relationships**: `query_graph_tool` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview_tool` + `list_communities_tool`

### Verify in the source

- Answer from `include_source=True, expand_neighbors=True`; read a file only if truncated.
- Do not change code from graph output alone: for any non-trivial change,
  read the implementation and the relevant tests before concluding.
- Verify the exact source when touching behavior, database logic, migrations, retries, fallbacks,
  recovery, or compatibility code.
- When the graph and the source disagree, the source wins. The graph may be stale.
- An empty graph result can mean "not indexed" or "not statically visible", not "does not exist".

### Key Tools

| Tool | Use when |
| ------ | ---------- |
| `detect_changes_tool` | Reviewing code changes — gives risk-scored analysis |
| `get_review_context_tool` | Need source snippets for review — token-efficient |
| `get_impact_radius_tool` | Understanding blast radius of a change |
| `get_affected_flows_tool` | Finding which execution paths are impacted |
| `query_graph_tool` | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes_tool` | Finding functions/classes by name or keyword |
| `get_architecture_overview_tool` | Understanding high-level codebase structure |
| `refactor_tool` | Planning renames, finding dead code |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes_tool` for code review.
3. Use `get_affected_flows_tool` to understand impact.
4. Use `query_graph_tool` pattern="tests_for" to check coverage.
<!-- /code-review-graph MCP tools -->

# Design

## Context

See `proposal.md` — Why. `archive.ts` already parses archive operations and `createShellEventHandler` drives `poller.markArchive` / `poller.endArchive`; `index.ts` currently feeds that handler only from `session.shell.*`. OpenCode 2.5.x exposes `ctx.tool.hook("execute.before" | "execute.after")` with the tool name, call ID, input, and session ID. Agent shell input contains `command` and optional `workdir`.

The existing poller, state derivation, `Archiving...` rendering, overlap-safe refresh, and timeout already implement the required downstream behavior.

## Goals / Non-Goals

**Goals:**

- Feed agent shell tool calls into the existing archive lifecycle without duplicating poller logic.
- Keep observation non-blocking: detector or session lookup failures must not fail the user's shell command.
- Parse the observed compound commands without executing them or adding a shell-parser dependency.

**Non-Goals:**

- No sidebar, state-derivation, polling-interval, or timeout redesign.
- No complete POSIX shell grammar, alias expansion, command substitution, or wrapper-command support.
- No new telemetry or general-purpose shell command tracking.

## Decisions

### Use tool lifecycle hooks as the additional event source

Register `execute.before` and `execute.after` through `ctx.tool.hook`, ignoring every tool except `shell`. Use the tool call `id` as the existing shell scope ID so each classic archive end removes its own scope; a shared mark remains while another scope still references it. Retain the `session.shell.*` subscription unchanged as the interactive/host fallback.

Alternative considered: `ctx.shell.hook("create.before")` supplies command and cwd but no matching after hook or tool-call ID. Tool hooks cover both phases with one consistent lifecycle.

### Normalize both sources into the existing command handler

Add a small tool-event adapter beside `createShellEventHandler` rather than another archive-state implementation. It validates the shell input, resolves its directory, and delegates start/end handling to the same matcher and poller calls as host shell events. Register this adapter in `index.ts` for both tool phases.

Duplicate start signals need scope-aware cleanup: a classic archive end removes only its own scope, then deletes an affected proposal mark only when no remaining scope still references that proposal. A move completion still clears all marks and scopes. Each recognized classic end may cause an extra immediate refresh, so no separate deduplication state is needed.

### Resolve the project directory at the hook boundary

Use a string `input.workdir` when supplied. Otherwise resolve `event.sessionID` through `ctx.session.get` and use the session's `directory`. Keep the existing exact project-directory comparison. Ignore malformed non-shell input and catch observation/lookup failures, logging without a command string and allowing the tool call to proceed.

Alternative considered: treating omitted `workdir` as `ctx.location.directory` without lookup. That would silently attribute commands from another session or worktree to this project.

### Segment commands with a quote-aware lexer

Extend the existing tokenizer into command segments split only on unquoted shell control operators (`&&`, `||`, `|`, `;`, `&`, and newlines), preserving quoted text and escapes. Apply the current start/end argument matching to each segment in order. Strip leading shell reserved words needed for the observed forms (`if`, `then`, `elif`, `else`, `while`, `until`, and `do`) before matching a segment.

This recognizes `test ... && mv ...`, `mkdir ... && if ...; else mv ...; fi ...`, and pipelines while keeping operators and command lookalikes inside quotes inert. Unsupported dynamic shell constructs continue to rely on polling rather than broad substring matching.

Alternative considered: searching for `openspec` or `mv` anywhere in the token stream. That is smaller but produces false positives from arguments and quoted output.

### Test the new source at the detector/poller seam

Add parser fixtures copied from the observed commands, quoted-lookalike cases containing `&&` and `;`, tool before/after adapter tests, directory fallback/filtering tests, dual-source classic start/end scope cleanup, and a tool-driven poller flow proving immediate mark, sticky derivation, mutating-end refresh, and cleanup. Keep host-event tests to protect the fallback.

Reuse the existing `@opentui/solid` `testRender` assertions for `Archiving...` in expanded and collapsed modes; no renderer changes or duplicate rendering harness are needed. Run `bun test` and `tsc --noEmit` in `.opencode/plugins/openspec`.

## Risks / Trade-offs

- [A host emits both tool and shell events] → Existing mark/clear semantics tolerate duplicates; an extra refresh is preferable to new correlation state.
- [The lexer is not a complete shell parser] → Cover only explicit unquoted segments and reserved-word forms; polling remains the fallback for everything else.
- [Session directory lookup or observation fails] → Swallow and log the observer failure without failing tool execution; the ten-second poll remains available.
- [An archive command fails or is cancelled before starting] → Preserve existing optimistic-start behavior; a recognized end or the five-minute timeout clears the mark.

## Migration Plan

No data, configuration, or persisted-state migration is required. The change takes effect on plugin reload. Rolling back restores shell-event/poll-only detection without affecting stored proposals.

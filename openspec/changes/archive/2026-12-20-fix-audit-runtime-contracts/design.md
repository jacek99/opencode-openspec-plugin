# Design

## Context

See `proposal.md` for motivation. Each repair sits in an existing module with an established fake-driven unit-test seam. The durable worktrunk, CLI-version, and malformed-output requirements already describe the intended behavior; only queued-launch rejection and absent-mark selection need delta clarification.

The user approved one combined change for audit findings 1–5. Successful queued-launch dedupe, session-assumed CLI versions, storage failure defaults, and the existing state ladder remain unchanged.

## Goals / Non-Goals

**Goals:**

- Close the five reproduced contract gaps with local changes and focused headless tests.
- Reuse the current startup probe, runner outcome model, toggle seed, launcher key scheme, and state derivation flow.
- Keep compatible CLI output and all existing public plugin/RPC behavior intact.

**Non-Goals:**

- No worktree cancellation machinery, prompt-delivery tracking, click-feedback UI, CLI re-probing during a session, or TUI redesign.
- No validation policy for CLI fields the plugin does not consume.
- No release-tag or README follow-up work, new dependencies, or public API changes.

## Decisions

### 1. Check the worktrunk toggle before any trigger side effects

At the beginning of `start()`, await the existing `seed()` promise and return when `enabled` is false, before classification, session lookup, creation, toast, or move. This covers both a toggle flipped in memory and a persisted-off value restored after reload without changing storage or creation code.

**Alternative considered:** gating only the public trigger callback would duplicate toggle knowledge outside the asynchronous creation path and make the guard harder to test consistently.

### 2. Pass the startup probe into the existing runner

Add an optional `CliStatus` option to `openspecRunner`; return `cli-unavailable` immediately when the supplied status is not `ok`, before either CLI spawn. Pass the already-computed `status` from `index.ts`. Keep the option optional so the poller's existing runner-shaped default and current tests remain compatible.

**Alternative considered:** an inline gate in the Effect wiring would be fewer characters but would lack a focused behavioral test seam without constructing the OpenCode host.

### 3. Validate only the CLI data the runner consumes

Replace unchecked envelope casts with small runtime guards for the list/status objects, arrays, proposal names, timestamps, task counts, change names, artifact IDs, and status enums. Require counts to be finite numbers and identifiers/timestamps to be strings; continue tolerating additional CLI fields and a status response that lacks a concurrently created list entry.

Any malformed consumed field fails the whole fetch as `cli-unavailable`, matching the current catch-all error model. No schema library is needed.

**Alternative considered:** validating only task counts would fix the repro but leave the same cast-based hole for names, timestamps, and artifact IDs.

### 4. Expire only the rejected queue request

Keep the existing `(verb, change)` dedupe key. Track the queued prompt promise for each key and, on rejection, delete the key only if it still refers to that promise. The next idle click can then launch immediately, while a late rejection cannot erase a newer request for the same pair. Accepted queue requests retain the existing idle-reading behavior.

**Alternative considered:** unconditionally deleting the key in `catch` is smaller but lets an older rejection clear a newer queued launch.

### 5. Select most-current only from fetched names

Build a set of fetched proposal names and consider a live mark for `head` only when its name is in that set. Continue collecting per-name marks and driving row states as before. If no matching mark remains, the existing first-row fallback applies; an empty fetch still flags nothing.

**Alternative considered:** deleting absent marks inside `deriveState` would mix poller lifecycle responsibilities into a pure derivation function and would not address archive-mark timing.

## Risks / Trade-offs

- [Stricter runner guards could reject output that previously rendered by coercion] → That output is malformed under the existing contract; fixtures cover every supported field and compatible extra data.
- [A transient startup probe failure lasts until config restart] → Preserve the established session-assumed-version contract rather than adding retry behavior in this bug fix.
- [Queued-promise identity adds a small amount of state] → It prevents stale asynchronous failures from corrupting newer dedupe state; focused tests cover rejection and normal queue behavior.
- [Persisted toggle reads can fail] → Retain the existing documented default-enabled behavior and warning path.

## Migration Plan

No data, storage-shape, dependency, or external API migration is required. The fixes take effect on plugin reload/config restart. Rollback is reverting this change; no persisted data needs reversal.

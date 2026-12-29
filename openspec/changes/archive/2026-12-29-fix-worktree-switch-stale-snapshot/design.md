# Design

## Context

One server plugin instance runs per location; its poller fetches with `cwd` pinned to that instance's `ctx.location.directory`. The TUI store (`createSnapshotStore` in `tui.tsx`) filters `updated` events by project directory (`sameLocation`) but adopts any successful `get` result — and a successful get ends the retry loop. After a session switches directories, a get routed to another location's registration returns a valid-but-foreign snapshot that the store pins until the new location's first event or a re-mount. See `proposal.md` — Why.

The `Snapshot` union (`state.ts`) has no directory field today. `deriveState` is the single place snapshots are built; `worktrunk.stamp` decorates them afterwards and preserves fields it does not own (it rest-spreads only its own three).

## Goals / Non-Goals

**Goals:**
- A snapshot produced for directory X is never displayed by a panel whose current directory is not X.
- Self-heals on the first matching get or event, reusing the existing retry schedule (`retryMs`) and supersede/epoch logic.

**Non-Goals:**
- Host-side lazy location activation latency (panel is hidden, not wrong, during that window).
- Loading or stale-data indicators; render changes; event filtering changes (see specs/proposal-sidebar delta — the event rule is untouched).
- Provenance strictness for unverifiable data: a panel without a location, or a snapshot from a server predating the stamp, applies data as before (review follow-up — see Decision 4).

## Decisions

1. **Stamped `directory?: string` on all three Snapshot kinds** (`state.ts`), required for producers — `deriveState` takes it and `startPoller` requires it — and validated at the boundary by `isSnapshot`, which `rpc.ts` delegates to (`snapshotSchema` and the `updated` event guard, so `rpc.ts` needs no change). Grilled (Q3) as required-and-rejected-when-missing; reversed in review: a server process still running the pre-stamp plugin, or a panel whose `context.location` is absent, would then discard every snapshot and retry forever — a permanently empty panel. So the field is optional on the wire and `isSnapshot` rejects only a non-string directory.

2. **Build the directory in at the single construction point**: `deriveState` takes the project directory and sets it on every snapshot it builds; `startPoller` gets a `directory` option that `index.ts` fills from `ctx.location.directory`. All four snapshot exits — the `get` return, the `toggleWorktrunk` and `removeWorktrunk` republishes, and the poller's own publish — then carry it with no per-exit code, and `worktrunk.stamp` preserves it. tsc enforces the field end to end. Alternative (stamping at each exit via a `stampDirectory` helper plus a pre-stamp type) rejected: four call sites to keep in sync, an `Omit`-style pre-stamp type or casts to keep poller snapshots type-valid, and a missed exit compiles silently.

3. **Store guard in the `fetchOnce` success path** (`tui.tsx`): before `setSnapshot`, read `getLocation()` fresh (the dispatch-time capture may be stale — that staleness is part of the bug) and drop the result only when both directories are known and differ, or when the payload is not a snapshot. On either, take the existing rejection path's shape: clear `pendingGet`, do not touch `superseded`, schedule `setTimeout(fetchOnce, retryMs)` under the existing `!superseded && !stopped && myEpoch === epoch` guard. This makes a malformed-but-successful get retry too — today it silently stops the store. Comparing against the *live* location (not the dispatch-time one) also discards results that raced a directory switch, matching what the epoch check does for superseding.

4. **Incomparable → apply (pre-guard behavior).** The 2026-12-18 event rule drops incomparable *events*, where dropping costs nothing because the fetch cycle still delivers data. For a fetched snapshot, discarding when the panel's directory is unknown — or when the snapshot carries none — turns "cannot verify" into "permanently empty panel". The reported bug is a *known* mismatch (home vs worktree), which the guard still drops; unverifiable data behaves as it did before the guard. Before any snapshot has been applied the panel stays hidden (the pre-first-snapshot behavior); an already-applied snapshot stays until an applicable one replaces it.

5. **No render changes.** Before any snapshot has been applied the panel and footer item show nothing (existing `Show when={snapshot}` behavior); correct data appears when a matching snapshot arrives. Grilled (Q1/Q2): hiding beats a loading row or wrong-data-with-a-label.

## Risks / Trade-offs

- [Panel hidden for the host's lazy-activation window after a directory switch] → Accepted, documented in proposal Impact; hidden-wrong beats wrong-data. Host fix (upstream PR #71064) would shrink the window without plugin changes.
- [Existing test fixtures build snapshots by hand and call `deriveState`; a required field and a new argument break them] → Update fixtures in the same tasks that touch each module (`state.test.ts`, `poller.test.ts`, `tui.test.ts`); `rpc.ts` needs no change and gains no cases — its validators delegate to `isSnapshot`.
- [A server that persistently returns malformed snapshots now retries every 2 s instead of hanging silently] → Bounded by any matching `updated` event or re-mount refresh; visible in tests, and strictly better than a silent dead store.
- [Fresh worktrees start without plugin `node_modules`] → First task installs deps (`mise exec -- bun install`) per AGENTS.md; unrelated to this fix but gates the test run.

## Migration Plan

None. Both halves ship in one package version; a plugin reload activates them together. A server process still running the pre-stamp plugin keeps working — its snapshots carry no directory and are applied as before. No persisted state is affected — archive marks are already keyed by directory.

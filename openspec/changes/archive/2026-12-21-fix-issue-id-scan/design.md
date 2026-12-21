# Design

## Context

`worktrunk.ts` builds the branch in `start()` via
`branchFor(changeName, scanIssueId(texts))`:

- `ISSUE_ID = /\b[A-Z][A-Z0-9]+-\d+\b|#\d+/g` — JIRA-style OR GitHub-style; its JSDoc
  already documents the accepted noise (`GLM-5.3` → `GLM-5`).
- `scanIssueId(texts)` returns the first match across the texts it is given.
- The texts come from the `sessionMessages` dep, wired in `index.ts` to
  `ctx.session.context` filtered to user and assistant messages, each whole message
  `JSON.stringify`ed — so every message (and its raw JSON) is scanned, not the original
  prompt.

See `proposal.md` - Why for the observed failure (branch `bug/ABC-123-fix-issue-id-scan`
built from an assistant message; issue #72).

## Goals / Non-Goals

**Goals:**

- Issue id sourced from the session's original prompt only — the first user message's
  text parts, not stringified JSON.
- JIRA-style ids only; decimal-suffixed ids (version strings) rejected; no id → no
  issue segment in the branch.
- Smallest diff that satisfies the delta spec: keep `branchFor`'s shape, the
  dep-injection pattern, the module's Effect-free boundary, and the existing tests'
  fake style.

**Non-Goals:**

- GitHub `#N` parsing (out of scope by decision — JIRA-only for now).
- Any change to branch typing, creation tiers, records, removal, or toggle.
- Validating ids against a live JIRA instance or a configurable key list.

## Decisions

1. **Narrow the dep, split at the module boundary.** The pure selector lives in
   `worktrunk.ts`: `originalPromptTexts(messages)` takes a minimal structural type
   (a `type` field plus an optional `text`), finds the FIRST message with
   `type === "user"`, and returns its flat `text` — `[]` when the session has no
   user message. (The installed schema's `SessionMessage.Info` has no `parts`
   array; its `User` carries the prompt as a flat `text` string — pinned by
   typecheck.) Unit-testable headlessly without the host. `index.ts` keeps only
   the `ctx.session.context` Effect call and feeds its messages through the
   selector, renaming the `sessionMessages` dep to `sessionPromptTexts`.
   Alternatives considered: extract inline in `index.ts` (rejected — untestable
   headlessly, and the "later messages ignored" spec scenario needs a test); pass
   all messages and select inside the creation flow (rejected — keeps the
   JSON-blob contract that caused the bug); pass the first message as a JSON blob
   (rejected — same bug class, metadata matches).
   The selector's structural type is pinned against the installed
   `@opencode/schema` by typecheck — the real `ctx.session.context` messages must
   fit it; the selector narrows by `message.type` itself, so no new host API is
   assumed.

2. **Pattern: drop the GitHub alternation, add a decimal-suffix lookahead.**
   `ISSUE_ID` becomes `/\b[A-Z][A-Z0-9]+-\d+\b(?!\.\d)/g`. First match in text order
   still wins (over the prompt's parts in order). The `#` alternation is deleted, not
   extended, per the JIRA-only decision.
   Alternatives considered: require issue-ish words near the id (rejected —
   over-fitted, locale-fragile); letters-only project keys (rejected — does not block
   `GLM-5` and excludes valid keys like `A5-1`).

3. **`scanIssueId` keeps its signature** `(texts: readonly string[]): string |
   undefined` — the array now carries the original prompt's text parts (usually one
   element). Only the JSDoc updates: the GLM-5.3 noise note flips from accepted to
   rejected, and the GitHub-style mention is removed. Its failure path is preserved:
   a lookup error logs `OpenSpec worktrunk message scan failed` and continues with no
   texts, yielding no id.

4. **Tests reuse the existing fake-dep style.** `worktrunk.test.ts` updates its
   `sessionMessages: () => [...]` fakes to `sessionPromptTexts`, rewrites the
   `scanIssueId` cases to the new pattern, and adds `originalPromptTexts` cases:
   first user message's text extracted, assistant and later messages ignored,
   no user message → `[]`. Scan cases: GitHub-style `#8080` (no id), `GLM-5.3`
   (no id), id in the prompt (id), `A5-1`-style key (id). Per AGENTS.md, coverage is
   headless `bun test` over fakes; no TUI rendering changes here (no new UI), so no
   `testRender` additions are needed.

## Risks / Trade-offs

- [A genuine JIRA id written mid-version prose (`PROJ-42.5`-style) is rejected] →
  accepted grilling trade-off (option b): decimal-suffixed tokens are overwhelmingly
  version strings, and a false negative only omits the id segment.
- [The first user message can contain injected scaffolding (skill content, quoted
  text), not pure user prose] → accepted: it is still the session's original prompt,
  and scanning extracted text instead of raw JSON removes the metadata matches.
- [Schema drift: `ctx.session.context`'s message shapes change across OpenCode
  versions] → the extraction is one property read pinned against the installed
  `@opencode/schema` in this change; a future drift breaks typecheck, not behavior.
- [Branches lose issue traceability when no id is found] → accepted by decision
  (issue #72): junk ids are worse than no ids.

## Migration Plan

None — plugin-local behavior only; no storage, host API, or spec-organization change.
Rollback is reverting the commit.

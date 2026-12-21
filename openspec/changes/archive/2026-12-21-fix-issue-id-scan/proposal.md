# Proposal

## Why

Worktree branch names get junk issue ids. The id segment of `<type>/<issue>-<change-name>`
is chosen by scanning every session message — user and assistant, matched over the raw
`JSON.stringify` of each — for a JIRA-style (`ABC-123`) OR GitHub-style (`#123`) pattern.
So ids the original prompt never contained leak into branch names, and any `#digits`
token (e.g. `#8080`) qualifies. Live repro while planning this change (GitHub issue
[#72](https://github.com/jacek99/opencode-openspec-plugin/issues/72)): the session's own
worktree branch came out `bug/ABC-123-fix-issue-id-scan` — `ABC-123` was lifted from the
agent's assistant message that merely described the regex example; the original prompt
contains no issue id and the branch should have been `bug/fix-issue-id-scan`.

## What Changes

- The issue-id scan reads only the session's **original prompt** — the first user
  message's text. Later user messages and all assistant messages are ignored.
- Only JIRA-style ids (`ABC-123`, uppercase project key, digits) match; GitHub-style
  `#123` parsing is removed entirely (GitHub ids are out of scope; JIRA-only for now).
- A JIRA-style id immediately followed by a decimal suffix (version strings such as
  `GLM-5.3`) is rejected, so version noise yields no id.
- When no id is found, the branch stays `<type>/<change-name>` — unchanged.
- Branch type (`bug/` vs `feature/`) and the rest of the worktrunk integration are
  unchanged.

Design decision settled through grilling: version-like noise in the original prompt is
rejected via a decimal-suffix lookahead (option b, accepted) rather than documented as
accepted noise.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `worktrunk-integration`: the Branch naming requirement changes — the issue id becomes
  the first JIRA-style id found in the session's original prompt (GitHub-style ids no
  longer recognized, non-prompt messages no longer scanned, decimal-suffixed ids
  rejected), omitted from the branch when none is found.

## Impact

- Code: `.opencode/plugins/openspec/src/worktrunk.ts` (the `ISSUE_ID` pattern,
  `scanIssueId`, and the `sessionMessages` dep that feeds it) and
  `.opencode/plugins/openspec/src/index.ts` (wiring — extracts the first user message's
  text parts instead of stringifying all user/assistant messages); unit tests in
  `worktrunk.test.ts`.
- No host API, dependency, storage, or spec-organization changes; the branch shape and
  bug/feature typing rules are untouched.
- Tracked in GitHub issue
  [#72](https://github.com/jacek99/opencode-openspec-plugin/issues/72).

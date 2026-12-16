# Tasks

## 1. State derivation

- [x] 1.1 Load the typescript skill, then add `applying` to `ProposalState` and a third `applyMarks: ReadonlySet<string>` param (default empty) to `deriveState`: the mark upgrades only the `in-progress` branch to `applying`, and `archiving` keeps precedence — verify `state.test.ts` covers live-mark upgrade, complete-with-mark stays `ready-to-archive`, archiving beats applying, and existing call sites compile unchanged via the default param
- [x] 1.2 Update the ladder in docs/MVP.md with the `Applying` upgrade and its 10-minute heartbeat, verify the doc names both

## 2. Heartbeat detection

- [x] 2.1 Add `APPLY_TTL_MS = 10 * 60_000` and an `applyTicks` map to `poller.ts`: record `now()` when a proposal's `completedTasks` differs from the same-named proposal in the previous fetch when both fetches are `ok` (either direction; never on the first; a non-`ok` fetch resets the baseline), drop names absent from the fetch, sweep entries past the TTL in the same pass as archive marks, and pass live names to `deriveState` from both `tick()` and `emitCurrent()` — verify `poller.test.ts` covers tick, untick, first-fetch-no-baseline, ok→error→ok baseline reset, unchanged-counts, TTL expiry fallback, vanished-change drop, and archiving precedence over a live heartbeat

## 3. Label rendering

- [x] 3.1 Add `applying: "Applying..."` to the `stateLabel` map in `tui.tsx` — verify `tui.test.ts` asserts the label and `tui.render.test.tsx` renders a row for an `applying` proposal (collapsed detail line inherits it via the shared function)

## 4. Verification

- [x] 4.1 Run `bun test` and `tsc --noEmit` over the plugin suite and verify both pass clean

## 5. Reviews

- [x] 5.1 Review the finished code via the ponytail-review skill and address every finding before the change is considered done
- [x] 5.2 Review the finished code via the caveman-review skill and address every finding before the change is considered done

## Workflow follow-up

- Archive the change after the reviews pass and the user confirms.

# proposal-state Specification

## Purpose
Derived proposal state — ladder states, most-current marker, and progress counts — refreshed by a 10-second poll and published as a snapshot that UI consumers can request or subscribe to.

## Requirements

### Requirement: Most-current marker
The derived snapshot SHALL flag exactly one proposal as most-current whenever proposals exist: the proposal bound to the newest live bound mark whose name is present in the fetch. Marks naming absent proposals SHALL be ignored for marker selection. When no live bound mark names a fetched proposal, the first in fetch order SHALL be flagged. With no proposals, nothing SHALL be flagged.

#### Scenario: Newest live mark is flagged
- **WHEN** a live applying mark is bound to `add-ci` while `add-auth` is first in fetch order
- **THEN** `add-ci` is flagged most-current and `add-auth` is not

#### Scenario: Newer absent mark does not hide an older matching mark
- **WHEN** a live mark is bound to fetched proposal `add-ci` and a newer live mark names absent proposal `ghost-change`
- **THEN** `add-ci` is flagged most-current and every other proposal is not

#### Scenario: Only absent marks fall back to fetch order
- **WHEN** a fetch contains proposals but every live bound mark names an absent proposal
- **THEN** the first proposal in fetch order is flagged most-current and no other proposal is

#### Scenario: Newest flagged
- **WHEN** a snapshot is derived from a fetch with one or more proposals and no live marks
- **THEN** the first proposal is flagged most-current and no other proposal is

#### Scenario: Empty fetch
- **WHEN** a snapshot is derived from a fetch with no active proposals and no live marks
- **THEN** the snapshot is valid and flags nothing

#### Scenario: Empty fetch with an absent mark
- **WHEN** a snapshot is derived from a fetch with no active proposals and a live bound mark names absent proposal `ghost-change`
- **THEN** the snapshot is valid and flags nothing

### Requirement: Progress counts
The snapshot SHALL carry each proposal's completed and total task counts verbatim from the fetch, for later rendering.

#### Scenario: Counts carried
- **WHEN** a snapshot is derived
- **THEN** each proposal's completed and total task counts equal the fetch's values

### Requirement: Poll cadence
The system SHALL fetch and derive at start-up, then repeat every 10 seconds (a single polling constant; no file watching), replacing the snapshot with each poll's result. It SHALL additionally fetch immediately after a tracked mutating archive command ends, without waiting for the next interval. A non-mutating archive-instructions command ending SHALL NOT trigger an event-driven fetch.

#### Scenario: First poll at start-up
- **WHEN** the poller starts
- **THEN** a fetch and derivation run immediately, without waiting for the first interval

#### Scenario: Periodic refresh
- **WHEN** 10 seconds elapse
- **THEN** the system fetches again and replaces the snapshot with the result

#### Scenario: Immediate refresh after a mutating archive command ends
- **WHEN** a tracked mutating archive command ends
- **THEN** the system fetches immediately, without waiting for the next interval

#### Scenario: Archive instructions ending does not refresh
- **WHEN** an `openspec instructions archive` command ends without a mutating archive command
- **THEN** no event-driven fetch runs and the archiving mark remains

### Requirement: Change-only notification
The system SHALL notify subscribers exactly once per actual snapshot change: a poll whose derived snapshot is identical to the current one emits nothing; a poll whose snapshot differs emits one update.

#### Scenario: Unchanged snapshot
- **WHEN** a poll produces a derived snapshot identical to the current one
- **THEN** no update notification is emitted

#### Scenario: Changed snapshot
- **WHEN** a poll produces a derived snapshot that differs from the current one
- **THEN** exactly one update notification is emitted, carrying the new snapshot

### Requirement: Current-truth error snapshots
A failing poll SHALL replace the snapshot with its failure kind, not retain stale data: no-root when the fetch reports no OpenSpec root, and CLI-unavailable when the CLI is missing, crashing, or returning malformed output. A subsequent successful poll replaces it again.

#### Scenario: Transient CLI failure and recovery
- **WHEN** a poll fails with the CLI unavailable and a later poll succeeds
- **THEN** the snapshot is the CLI-unavailable kind after the failed poll, and the fetched proposals after the successful one

#### Scenario: No-root
- **WHEN** a poll reports no OpenSpec root
- **THEN** the snapshot becomes the no-root kind

### Requirement: Snapshot access
Consumers SHALL be able to request the current snapshot at any time and subscribe to snapshot updates. A request after start-up returns a real snapshot — one of the three kinds — never a "not yet fetched" placeholder.

#### Scenario: Request current snapshot
- **WHEN** a consumer requests the snapshot after start-up
- **THEN** it receives the current snapshot

#### Scenario: Subscribe to updates
- **WHEN** a consumer subscribes and a later poll changes the snapshot
- **THEN** the consumer receives the new snapshot

### Requirement: Archive start detection
The system SHALL mark a proposal as archiving when the agent runs a matching archive command in a shell tool call in the project directory. Matching SHALL recognize unquoted compound-command segments without treating quoted lookalikes as commands. When the name is unparseable, every `ready-to-archive` proposal SHALL be marked.

#### Scenario: Archive skill flow starts
- **WHEN** a shell command starts in the project directory matching `openspec instructions archive --change "add-ci"`
- **THEN** the proposal `add-ci` is marked archiving

#### Scenario: Classic CLI archive starts
- **WHEN** a shell command starts in the project directory matching `openspec archive add-ci`
- **THEN** the proposal `add-ci` is marked archiving

#### Scenario: Unparseable change name
- **WHEN** an archive command starts whose change name cannot be parsed
- **THEN** every proposal in state `ready-to-archive` is marked archiving

#### Scenario: Archive in another project directory
- **WHEN** an archive command starts in a different project directory
- **THEN** no proposal is marked archiving

#### Scenario: Agent archive tool call starts
- **WHEN** an agent begins a shell tool call whose command targets `add-ci` in the project directory
- **THEN** the proposal `add-ci` is marked archiving before the tool call completes

#### Scenario: Compound archive command starts
- **WHEN** an unquoted segment of a compound shell command in the project directory matches an archive start command for `add-ci`
- **THEN** the proposal `add-ci` is immediately marked archiving

#### Scenario: Quoted archive lookalike starts
- **WHEN** a shell command starts with `echo "before && openspec archive add-ci; echo done"`
- **THEN** no proposal is marked archiving and no immediate fetch is triggered

### Requirement: Archive mark clearing
An archiving mark SHALL persist until its owning `openspec archive` command ends, a move into `changes/archive/` ends, the change vanishes from the fetched list, or 5 minutes pass without tracked activity. Agent shell tool calls SHALL report ends. Matching SHALL recognize unquoted compound commands, not quoted lookalikes. A move clears all marks and scopes; a classic end removes its scope and clears a mark only when no other scope references it.

#### Scenario: Sticky through the silent sync phase
- **WHEN** the archive instructions fetch ends and no mutating archive command has run yet
- **THEN** the proposal remains marked archiving

#### Scenario: Archive move completes
- **WHEN** a command moving the change into `changes/archive/` ends
- **THEN** the system fetches immediately and the proposal is no longer marked archiving

#### Scenario: Disappeared change does not leave a stale mark
- **WHEN** a successful fetch no longer contains a marked change
- **THEN** that change's mark is deleted, so recreating the same name does not inherit it

#### Scenario: Unparseable archive command clears its own fallback marks
- **WHEN** an `openspec archive` command whose name could not be parsed ends after marking multiple proposals
- **THEN** exactly the marks created by that command are cleared and the system fetches immediately

#### Scenario: Aborted archive flow
- **WHEN** an archive flow stops without any mutating command running
- **THEN** the mark clears after the inactivity timeout and the proposal's state falls back to the ladder

#### Scenario: Agent archive tool call ends
- **WHEN** an agent shell tool call running `openspec archive add-ci` ends after marking that proposal
- **THEN** exactly that call's marks are cleared and the system fetches immediately

#### Scenario: Compound archive move ends
- **WHEN** an agent shell tool call ends after an unquoted `&&` or `if/else` segment moves `add-ci` into `changes/archive/`
- **THEN** the system fetches immediately and the proposal is no longer marked archiving

#### Scenario: Duplicate classic archive scopes
- **WHEN** the same `openspec archive add-ci` command produces tool and host scopes with different IDs, and those scopes end one after the other
- **THEN** `add-ci` remains marked archiving after the first end and is cleared after the second, with an immediate fetch after each end

#### Scenario: Quoted archive move lookalike ends
- **WHEN** a command ends after `printf 'before && mv openspec/changes/add-ci openspec/changes/archive/add-ci; echo done'` while `add-ci` is marked archiving
- **THEN** the mark remains and no immediate fetch is triggered

### Requirement: Skill-driven state ladder
Each proposal SHALL be assigned exactly one state. The newest live mark bound to it wins — `archiving`, `verifying`, or `applying` (reading `ready-for-verification` when tasks complete) — except a planning mark (`exploring`/`proposing`), which wins only over `drafting`; at `ready-to-apply` or beyond the durable state wins. Otherwise the durable ladder: `ready-to-archive` when tasks are complete; `ready-to-apply` when tasks are in progress or all four planning artifacts are done or skipped; `drafting`.

#### Scenario: Completed tasks rest at ready-to-archive
- **WHEN** a proposal's tasks are complete and no live mark is bound to it
- **THEN** its state is `ready-to-archive`

#### Scenario: In-progress tasks win over artifacts
- **WHEN** a proposal has at least one completed and one uncompleted task
- **THEN** its state is `ready-to-apply` even if its artifacts are incomplete

#### Scenario: No tasks with all four artifacts done
- **WHEN** a proposal has no task checkboxes and its proposal, design, specs, and tasks artifacts are all done
- **THEN** its state is `ready-to-apply`

#### Scenario: Missing design pins drafting
- **WHEN** a proposal has no task checkboxes and its design artifact is neither done nor skipped
- **THEN** its state is `drafting` even when its proposal, specs, and tasks artifacts are done

#### Scenario: Partially ready artifacts
- **WHEN** a proposal has no task checkboxes and any of its four artifacts is neither done nor skipped
- **THEN** its state is `drafting`

#### Scenario: A skipped artifact counts as satisfied
- **WHEN** a proposal has no task checkboxes and its proposal, design, and tasks artifacts are done while its specs artifact is skipped
- **THEN** its state is `ready-to-apply`

#### Scenario: Newest archive mark wins
- **WHEN** an archive command mark is the newest live mark bound to a proposal
- **THEN** its state is `archiving`, regardless of older live marks or the durable ladder

#### Scenario: Live exploring mark overlays the ladder
- **WHEN** the newest live mark bound to a proposal is exploring and its durable ladder state is `drafting`
- **THEN** the proposal's state is `exploring`

#### Scenario: Live proposing mark overlays the ladder
- **WHEN** the newest live mark bound to a proposal is proposing and its durable ladder state is `drafting`
- **THEN** the proposal's state is `proposing`

#### Scenario: A planning mark yields at the durable gate
- **WHEN** the newest live mark bound to a proposal is exploring or proposing and its durable ladder state is `ready-to-apply` or `ready-to-archive`
- **THEN** its state is the durable state, not the mark's phase — and it settles there within one poll tick of the durable state arriving

#### Scenario: Live apply mark with tasks in progress
- **WHEN** the newest live mark bound to a proposal is applying and its tasks are in progress
- **THEN** its state is `applying`

#### Scenario: Live apply mark completes its tasks
- **WHEN** a fetch completes a proposal's final task while an apply mark is the newest live mark bound to it
- **THEN** its state is `ready-for-verification`, not `applying` and not `ready-to-archive`

#### Scenario: Live verify mark
- **WHEN** the newest live mark bound to a proposal is verifying
- **THEN** its state is `verifying` regardless of task completion

#### Scenario: Mark expiry settles to the durable ladder
- **WHEN** a proposal's live mark goes inactive with its tasks complete
- **THEN** its state settles to `ready-to-archive`

#### Scenario: Partially completed from an interrupted apply
- **WHEN** a proposal has 3 of 7 tasks complete and no live mark is bound to it
- **THEN** its state is `ready-to-apply`, not `applying`

### Requirement: Skill mark detection
Per session, the system SHALL record the newest lifecycle skill activation in the project directory as that session's phase mark, replacing any previous one, mapping: explore → exploring; the authoring family → proposing; apply → applying; verify → verifying. Archive skills mark via archive commands, not activation. `openspec-sync-specs`, `openspec-onboard`, and the `openspec` router are ignored.

#### Scenario: Authoring family sets proposing
- **WHEN** any of `openspec-propose`, `openspec-new-change`, `openspec-ff-change`, `openspec-continue-change`, `openspec-update-change` activates in the project directory
- **THEN** the session's phase mark is proposing

#### Scenario: Apply skill sets applying
- **WHEN** `openspec-apply-change` activates in the project directory
- **THEN** the session's phase mark is applying

#### Scenario: Verify skill sets verifying
- **WHEN** `openspec-verify-change` activates in the project directory
- **THEN** the session's phase mark is verifying

#### Scenario: A newer skill replaces the phase
- **WHEN** a session's applying mark is live and `openspec-verify-change` activates in it
- **THEN** the session's phase mark becomes verifying

#### Scenario: Explore sets an exploring mark
- **WHEN** `openspec-explore` activates in the project directory
- **THEN** the session's phase mark is exploring and initially unbound

#### Scenario: Ignored skills leave the mark alone
- **WHEN** `openspec-sync-specs` (or `openspec-onboard`, or the `openspec` router) activates
- **THEN** the session's phase mark is unchanged

#### Scenario: Skill activation in another project directory
- **WHEN** a lifecycle skill activates in a session for a different project directory
- **THEN** no phase mark is created

#### Scenario: Archive skill does not mark on activation
- **WHEN** `openspec-archive-change` activates and no archive command has run
- **THEN** no proposal reads as archiving from the activation alone

### Requirement: Skill mark binding
A session's mark SHALL bind to a change on the first openspec command it runs that carries a name: positional `openspec new change "<name>"` or `--change "<name>"`. A `new change` command SHALL also promote the phase to proposing. An applying or verifying activation SHALL inherit the previous binding; exploring and proposing start unbound. A name-bearing command binds an unbound mark and rebinds on a differing name. Binding applies to every phase; only agent shell tool calls bind.

#### Scenario: New change command binds
- **WHEN** a proposing-marked session runs `openspec new change "add-auth"`
- **THEN** the mark binds to `add-auth` and `add-auth` may read as proposing

#### Scenario: New change promotes an exploring mark
- **WHEN** an exploring-marked session runs `openspec new change "add-auth"`
- **THEN** the mark's phase becomes proposing and it binds to `add-auth`, which may read as proposing

#### Scenario: New change promotes an applying mark
- **WHEN** an applying-marked session runs `openspec new change "add-auth"`
- **THEN** the mark's phase becomes proposing and binds to `add-auth`; `add-auth` does not read as applying

#### Scenario: First status command binds
- **WHEN** an applying-marked session runs `openspec status --change "add-ci" --json`
- **THEN** the mark is bound to `add-ci` and only `add-ci` may read as applying

#### Scenario: Exploring binds to the referenced change
- **WHEN** an exploring-marked session runs `openspec status --change "add-auth" --json`
- **THEN** `add-auth` reads as exploring while the mark stays live

#### Scenario: Other mid-flight changes stay unmarked
- **WHEN** the mark is bound to `add-ci` and another active change `add-auth` has 2 of 5 tasks complete
- **THEN** `add-auth` shows only its durable ladder state

#### Scenario: Verify activation inherits the binding
- **WHEN** the mark is bound to `add-ci` and `openspec-verify-change` activates in that session
- **THEN** `add-ci` reads as verifying without any new command

#### Scenario: Differing name-bearing command rebinds
- **WHEN** the mark is bound to `add-ci` and `openspec status --change "add-logger" --json` runs
- **THEN** the mark rebinds to `add-logger`, and `add-ci` is no longer overlaid by that session

#### Scenario: Host shell command does not bind
- **WHEN** a host shell event reports `openspec status --change "add-ci" --json` in a session with no prior binding
- **THEN** no binding is created

#### Scenario: Skill prompt text does not bind
- **WHEN** a skill activates whose prompt text mentions `add-auth` and no name-bearing openspec command runs in that session
- **THEN** the mark stays unbound

### Requirement: Skill mark lifetime
A mark SHALL be live while its session has an execution open, or has shown activity within the last 10 minutes; otherwise inactive, retaining its phase and any binding so a later execution re-arms it. A verifying mark also rests when its session goes idle after the verify turn. A mark whose change is absent from a successful fetch SHALL be dropped, so recreating the same name starts unmarked. Archive marks keep their existing clearing rules.

#### Scenario: Long single task stays live
- **WHEN** the bound session is mid-execution running a 20-minute test suite
- **THEN** the mark stays live throughout and the change reads with its phase

#### Scenario: Quiet session settles to the ladder
- **WHEN** the bound session's execution ends and 10 minutes pass with no further activity
- **THEN** the mark is inactive and the change shows its durable ladder state

#### Scenario: Unbound activity expires
- **WHEN** an unbound exploring mark's session ends its execution and 10 minutes pass with no further activity
- **THEN** the mark is inactive and the snapshot carries no unbound activity

#### Scenario: Re-arm on a later turn
- **WHEN** an inactive mark's session starts a new execution continuing the same phase
- **THEN** the mark is live again and the change reads with its phase

#### Scenario: Vanished change drops its mark
- **WHEN** a successful fetch no longer contains the bound change
- **THEN** the mark is dropped, and a later change with the same name starts unmarked

#### Scenario: Verify expiry rests at ready-to-archive
- **WHEN** a verifying mark goes inactive on a change whose tasks are complete
- **THEN** the change's state settles to `ready-to-archive`

#### Scenario: Verify rests when the session goes idle
- **WHEN** the session's verifying mark is bound to a complete change and the session goes idle
- **THEN** the change reads as its durable state, `ready-to-archive`

### Requirement: Same-proposal conflict resolution
When multiple live marks are bound to the same proposal, the mark with the latest activation SHALL drive its state. Archive command marks participate with their mark time. When the newest mark expires, the newest remaining live mark drives.

#### Scenario: Later verification wins over earlier apply
- **WHEN** session A's applying mark is bound to `add-ci` and session B's verifying mark binds to `add-ci` later
- **THEN** `add-ci` reads as `verifying`

#### Scenario: The newer mark expires first
- **WHEN** the verifying mark from the later session goes inactive while the earlier applying mark is still live
- **THEN** `add-ci` reads as `applying` again

### Requirement: Unbound activity in snapshot
The snapshot SHALL carry at most one unbound activity — the newest live unbound mark's phase (exploring, or proposing before its first binding) — for detached rendering; none is carried once every live mark is bound or no mark exists.

#### Scenario: Exploring before any name
- **WHEN** an exploring mark is live and unbound
- **THEN** the snapshot carries one unbound activity: exploring

#### Scenario: Proposing before the scaffold command
- **WHEN** a proposing mark is live and no name-bearing command has run in its session
- **THEN** the snapshot carries one unbound activity: proposing

#### Scenario: Binding clears the unbound activity
- **WHEN** the unbound mark binds to a change
- **THEN** the snapshot carries no unbound activity and the overlay moves to the proposal's row

#### Scenario: No unbound marks
- **WHEN** every live mark is bound (or none exists)
- **THEN** the snapshot carries no unbound activity

### Requirement: Session mark persistence across plugin reloads
Session marks SHALL persist in durable plugin storage, written through on every mutation, and SHALL be restored before the first snapshot published after a plugin reload. Restored entries older than the mark TTL at restore time SHALL be discarded. Archive marks and the open-execution set SHALL NOT persist.

#### Scenario: Reload mid-apply keeps the overlay
- **WHEN** the plugin reloads while a live applying mark is bound to `add-ci`
- **THEN** the first snapshot published after the reload shows `add-ci` as applying, with the mark's phase and binding intact

#### Scenario: Mutations survive a later reload
- **WHEN** a bound mark rebinds to a differing change and the plugin reloads
- **THEN** the restored mark is bound to the new name only, and the previously bound change shows its durable state

#### Scenario: A mark set during the restore read is not clobbered
- **WHEN** a session mark is created while the persisted table is still being read
- **THEN** the restored entries do not overwrite it, and that mark behaves as if no reload happened

#### Scenario: A mark deleted during the restore read stays deleted
- **WHEN** a session mark is deleted (verifying session goes idle, or its bound change vanishes) while the persisted table is still being read
- **THEN** the restored entries do not re-create it, and the change shows its durable state

#### Scenario: Stale-at-restore is discarded
- **WHEN** a persisted mark's last activity is older than the mark TTL at restore time
- **THEN** it is discarded: the change shows its durable state and a later execution does not re-arm it

#### Scenario: Restored mark obeys vanished-change reconciliation
- **WHEN** a restored mark is bound to a change absent from a successful fetch
- **THEN** the mark is dropped, so a later change with the same name starts unmarked

#### Scenario: Unreadable stored value starts clean
- **WHEN** the stored marks value is missing or malformed
- **THEN** the poller starts with no marks and every change shows its durable state, without failing

#### Scenario: Archive marks do not persist
- **WHEN** the plugin reloads while an archive command is in flight
- **THEN** no archiving overlay is restored; the change shows its durable state until a new mark or sweep applies


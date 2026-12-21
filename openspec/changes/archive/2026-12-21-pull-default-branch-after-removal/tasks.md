# Tasks
## 1. Verify the message surface (fact-finding)
- [x] 1.1 In a scratch session (or the plugin test host), post a `session.synthetic` message with `description` set and confirm it appears in the session history/transcript; record exact API shape and visibility semantics in this change's notes. If messages are not visible, switch D1's fallback: post the same texts via the existing `emitToast`-style event instead, and update design D1 and the spec delta wording to the toast surface before continuing.
## 2. Post-removal pull job (worktrunk.ts)
- [x] 2.1 Add one injected dep to `WorktrunkTriggerDeps`: `sessionSynthetic({sessionID, text, description})` (host `ctx.session.synthetic`); git commands reuse the existing `gitStatus` dep (spawnGit).
- [x] 2.2 In `remove(sessionID)`, after full success (record cleared), start the detached job per D5: branch check by running the `gitStatus` dep itself at the home checkout for HEAD's current branch and `gitStatus` `symbolic-ref --short refs/remotes/origin/HEAD` (strip the `origin/` prefix), comparing the two branch names; on match post the synthetic "Executing git pull to refresh upstream changes..." then `gitStatus` `pull --ff-only` with `cwd = projectCanonical`; on failure post "git pull failed: <first stderr line>"; on success post nothing; every skip/failure logged via `logWarning`; the job never rejects.
- [x] 2.3 Verify `worktrunk.test.ts` unit tests cover: pull on default-branch match with the synthetic message posted; skip (no message, no pull) on feature-branch home; skip + warning on symbolic-ref failure; failure follow-up message with first stderr line; success posts nothing; removal result resolves before the job's work (detached ordering); removal failure starts no job.
## 3. Wiring (index.ts)
- [x] 3.1 Wire `sessionSynthetic` from `ctx.session.synthetic`, passing `resume: false` (`gitStatus` is already wired via `spawnGit`); run `mise exec -- bun install` in `.opencode/plugins/openspec` first if `node_modules/` is missing, then verify `bun test` and `tsc --noEmit` pass clean in that directory.
## 4. Automatic review
- [x] 4.1 Review the finished code via the ponytail-review skill (.agents/skills/ponytail-review); address every finding.
- [x] 4.2 Review it via the caveman-review skill (.agents/skills/caveman-review); address every finding before the change is considered done.

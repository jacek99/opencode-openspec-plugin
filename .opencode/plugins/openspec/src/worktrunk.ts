// Worktrunk (wt) integration: branch naming and issue-id scanning (D5). Creation,
// classification, and the toggle live in the later sections of this module; the host
// contract they compile against is pinned in design.md's "Verified host contract".

import { matchChangeArg } from "./skills.ts"
import type { Exec } from "./cli.ts"

/** A change name carrying fix/bug/hotfix keywords gets `bug/`, everything else `feature/`
 * (D5). Token boundaries keep `budget` out while `fix-sidebar`, `fixed-crash` and
 * `hotfix-login` count. */
const BUG_KEYWORDS = /(?:^|[-_])(?:fix|bug|hotfix)(?:ed|es|ing)?(?:[-_]|$)/

/** The branch for a change's worktree: `<type>/<issue>-<name>` with an issue id,
 * `<type>/<name>` without (D5). */
export function branchFor(changeName: string, issueId?: string): string {
  const type = BUG_KEYWORDS.test(changeName.toLowerCase()) ? "bug" : "feature"
  return issueId === undefined ? `${type}/${changeName}` : `${type}/${issueId}-${changeName}`
}

/** JIRA-style `ABC-123` (uppercase project key, digits); the first match in text order
 * wins. A decimal suffix rejects version strings (`GLM-5.3` matches nothing); GitHub-style
 * `#123` is not an id (issue #72: JIRA-only). */
const ISSUE_ID = /\b[A-Z][A-Z0-9]+-\d+\b(?!\.\d)/g

/** The first issue id across the given texts (the original prompt's), or undefined when
 * none appears (D5). */
export function scanIssueId(texts: readonly string[]): string | undefined {
  for (const text of texts) {
    const id = text.match(ISSUE_ID)?.[0]
    if (id !== undefined) return id
  }
  return undefined
}

/** The session's original prompt: the first user message's flat `text` — `[]` when the
 * session has no user message (assistant and later messages never contribute ids;
 * issue #72). The host contract (`SessionMessage.Info`) has no parts array; the
 * structural type accepts its whole union and typecheck pins the fit. */
export function originalPromptTexts(
  messages: readonly { readonly type: string; readonly text?: string }[],
): readonly string[] {
  const prompt = messages.find((message) => message.type === "user")
  return prompt !== undefined && prompt.text !== undefined ? [prompt.text] : []
}

/** The three integration tiers (D2): wt on PATH is a precondition for any active tier
 * (guard-worktree-creation). Tier 1 = worktrunk registered with the host (strategy tag
 * or plugin id) with wt on PATH, tier 2 = wt on PATH without the registration, tier 3
 * = inactive — no CLI means the user manages worktrees manually. */
export type Tier = "tier-1" | "tier-2" | "tier-3"

/** What classification reads, injected so tests drive it without a host (D2): the
 * `strategy` values of the host's worktree inventory entries, the ids of the loaded
 * plugins, and whether `wt` is on PATH. */
export type ClassifyDeps = {
  readonly worktreeStrategies: readonly (string | undefined)[]
  readonly pluginIds: readonly (string | undefined)[]
  readonly wtOnPath: boolean
}

/** guard-worktree-creation: wt must hand back a NEW worktree directory, never the
 * canonical main checkout or the session's current directory (the checkout the user
 * returns to after the session). Realpath comparison catches a symlinked alias of
 * home; a violation throws into D9's existing creation-failure degrade. Reusing an
 * existing feature worktree (same branch, previous session) is still allowed. */
async function assertAdditiveCreation(deps: CreateDeps, directory: string, sessionDir: string): Promise<void> {
  const [returned, canonical, session] = await Promise.all([
    deps.realpath(directory),
    deps.realpath(deps.projectCanonical),
    deps.realpath(sessionDir),
  ])
  if (returned === canonical || returned === session) {
    throw new Error(`wt returned an existing checkout instead of a new worktree: ${directory}`)
  }
}

/** Strategy tag and plugin id match case-insensitively (design Risks hedge). The
 * plugin-id route covers a fresh worktrunk-plugin install whose inventory has no
 * strategy-tagged entry yet. */
export function classify({ worktreeStrategies, pluginIds, wtOnPath }: ClassifyDeps): Tier {
  if (!wtOnPath) return "tier-3"
  const byStrategy = worktreeStrategies.some((strategy) => strategy?.toLowerCase() === "worktrunk")
  const byPlugin = pluginIds.some((id) => id?.toLowerCase().includes("worktrunk"))
  if (byStrategy || byPlugin) return "tier-1"
  return "tier-2"
}

// ---------------------------------------------------------------------------
// Creation pipeline (D4, D6, D9)

/** Everything the creation flow touches, injected (poller precedent): the module stays
 * Effect-free and tests drive it with fakes. `directory` is the project directory the
 * wt spawn is pinned to; `projectCanonical` is the canonical main checkout (D6). */
export type CreateDeps = {
  readonly projectID: string
  readonly projectCanonical: string
  readonly directory: string
  readonly sessionDirectory: (sessionID: string) => Promise<string>
  readonly sessionPromptTexts: (sessionID: string) => Promise<readonly string[]>
  readonly sessionMove: (input: { sessionID: string; directory: string }) => Promise<unknown>
  readonly worktreeRefresh: (input: { projectID: string }) => Promise<void>
  readonly realpath: (directory: string) => Promise<string>
  readonly wtExec: Exec
  readonly logWarning: (message: string, error: unknown) => void
  readonly emitToast: (folder: string) => void
}

/** wt's switch arguments (D4): `--no-cd` keeps wt from changing our process directory,
 * `-y` skips approval prompts, `--format json` prints one structured result to stdout. */
const WT_ARGS = ["switch", "--create", "--no-cd", "-y", "--format", "json"] as const

/** Both tiers create the same way (guard-worktree-creation: one `wt switch --create`
 * route, no host worktree-API fallback); its stdout parses even on a nonzero exit
 * (worktrunk docs), then `worktree.refresh` records the out-of-band worktree in the
 * host inventory. */
export async function createViaWt(deps: CreateDeps, branch: string): Promise<{ directory: string }> {
  const out = await deps.wtExec([...WT_ARGS, branch], { cwd: deps.directory })
  const directory = parseWtDirectory(out.stdout)
  if (directory === undefined) {
    throw new Error(`wt produced no worktree directory (exit ${out.exitCode})`)
  }
  await deps.worktreeRefresh({ projectID: deps.projectID })
  return { directory }
}

/** Defensively pull a worktree path out of wt's JSON output: known directory-ish keys,
 * one nested level, arrays unwrapped; anything else abandons (design Risks: shape drift). */
export function parseWtDirectory(stdout: string): string | undefined {
  try {
    return findDirectory(JSON.parse(stdout))
  } catch {
    return undefined
  }
}

const DIRECTORY_KEYS = ["directory", "dir", "path", "worktree"] as const

function findDirectory(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findDirectory(item)
      if (found !== undefined) return found
    }
    return undefined
  }
  if (typeof value !== "object" || value === null) return undefined
  const record = value as Record<string, unknown>
  for (const key of DIRECTORY_KEYS) {
    const entry = record[key]
    if (typeof entry === "string" && entry.includes("/")) return entry
    if (typeof entry === "object" && entry !== null) {
      const nested = findDirectory(entry)
      if (nested !== undefined) return nested
    }
  }
  return undefined
}

/** The worktree's folder name for the toast: the last path segment. */
export function folderName(directory: string): string {
  return directory.split("/").filter(Boolean).pop() ?? directory
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** wt prints refusals to stderr; keep the toast to the first meaningful line. */
const firstLine = (text: string | undefined): string => text?.split("\n")[0]?.trim() || "unknown error"

/** D6's skip test, two guards: (1) create only for sessions at or under the canonical
 * main checkout — sibling worktrees and foreign checkouts skip; (2) a session at or
 * under a listed worktree entry other than the root skips too — worktree layouts that
 * live inside the repo (the inventory cannot name the root, so the canonical path is
 * the root's identity). */
export function underCanonical(directory: string, canonical: string): boolean {
  const root = canonical.replace(/\/+$/, "")
  return directory === root || directory.startsWith(`${root}/`)
}

function insideForeignEntry(directory: string, entries: readonly WorktreeEntry[], root: string): boolean {
  return entries.some((entry) => entry.directory !== root && underCanonical(directory, entry.directory))
}

/** What the service factory adds for classification and persistence (D2, D8): re-readable
 * host inputs, the cache window (`reclassifyMs: 0` re-checks on every call — tests, strict
 * wiring), and the toggle's storage: the raw stored string (or undefined) and a setter. */
export type WorktrunkTriggerDeps = CreateDeps & {
  readonly worktreeList: () => Promise<readonly WorktreeEntry[]>
  readonly pluginIds: () => Promise<readonly (string | undefined)[]>
  readonly wtOnPath: () => boolean
  readonly storageGet: (key: string) => Promise<string | undefined>
  readonly storageSet: (key: string, value: string) => Promise<void>
  readonly storageRemove: (key: string) => Promise<void>
  readonly worktreeRemove: (input: { directory: string; force: boolean }) => Promise<void>
  readonly directoryExists: (directory: string) => boolean
  /** The removal gate's `git status`, spawned in the recorded worktree. */
  readonly gitStatus: Exec
  /** Posts a notice into the session's history (index.ts wires this to
   * `ctx.session.synthetic` with `resume: false`, so it never wakes the agent). */
  readonly sessionSynthetic: (input: { sessionID: string; text: string; description: string }) => Promise<unknown>
  /** Carries the CLI-written change scaffold into the created worktree:
   * a recursive copy, then removal of the home source. */
  readonly moveDirectory: (source: string, target: string) => Promise<void>
  /** Names of the entries in a directory: tells a fresh scaffold from an existing
   * change before anything is moved. */
  readonly directoryEntries: (path: string) => Promise<readonly string[]>
  /** How long creation waits (ms) for the CLI scaffold to appear before treating
   * the source as missing — creation starts before the CLI writes. */
  readonly scaffoldWaitMs?: number
  readonly reclassifyMs?: number
}

/** A host inventory entry, pinned by task 1.1 (`Worktree.List`). */
export type WorktreeEntry = { directory: string; strategy?: string }

/** What a creation persists so the worktree can be removed later, even after a restart:
 * the branch wt created, the worktree directory, the change it belongs to (the archive
 * gate), and the session's home directory to move back to. */
export type WorktreeRecord = {
  readonly branch: string
  readonly directory: string
  readonly changeName: string
  readonly homeDirectory: string
}

/** Record key is distinct from the toggle key `worktrunk:<directory>`: once the session
 * lives in the worktree, both would collide on the same directory. */
export const recordKey = (directory: string): string => `worktrunk:record:${directory}`

export type PullOutcome = { status: "pulled" | "skipped" | "failed"; error?: string }

/** Outcome of an explicit removal click; `message` is the user-facing toast text. The
 * success arm carries `home`: the directory the session was moved to, so the TUI can
 * open the home screen there instead of the host's (possibly deleted) launch directory. */
export type RemovalResult = { ok: false; message: string } | { ok: true; message: string; pull?: PullOutcome; home: string }

/** `git status --porcelain=v1 --branch --untracked-files=normal` output reads as safe to
 * remove iff it is exactly the header line, the branch tracks an upstream (`...`), and the
 * bracket suffix carries no `ahead` — so `[gone]` (remote deleted after the push) and
 * `[behind N]` count as pushed. Any further line is a staged, unstaged, or untracked change. */
export function removalSafe(stdout: string): boolean {
  const lines = stdout.trimEnd().split("\n")
  const header = lines[0] ?? ""
  const suffix = header.match(/\[[^\]]*\]$/)?.[0] ?? ""
  return lines.length === 1 && header.startsWith("## ") && header.includes("...") && !suffix.includes("ahead")
}

/** The worktrunk service (D1, D2, D8): the session-binder trigger, the snapshot stamper,
 * the persisted toggle, and eager priming. Async work runs detached — every failure path
 * logs and degrades, never rejects (D9). */
export function createWorktrunkTrigger(deps: WorktrunkTriggerDeps): {
  trigger: (sessionID: string, command: string) => void
  stamp: <T extends object>(snapshot: T) => Promise<T>
  toggle: () => Promise<boolean>
  prime: () => Promise<void>
  remove: (sessionID: string) => Promise<RemovalResult>
} {
  let tier: Tier = "tier-3"
  let entries: readonly WorktreeEntry[] = []
  let classifiedAt = 0
  let degraded = false
  let enabled = true
  // A new-change call fires start() on both tool phases; the in-flight key blocks the re-entry race.
  const startInFlight = new Set<string>()
  // The toggle key mirrors the marks pattern: one directory-scoped blob (D8).
  const toggleKey = `worktrunk:${deps.directory}`
  let seeded: Promise<void> | undefined

  const wtDetected = (): boolean => {
    try {
      return deps.wtOnPath()
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk detection failed", error)
      return false
    }
  }

  const reclassify = async (): Promise<Tier> => {
    if (degraded) return "tier-3"
    // Detection is cheap and never cached: a missing CLI disables every entry point now.
    if (!wtDetected()) {
      tier = "tier-3"
      entries = []
      classifiedAt = 0
      return tier
    }
    const now = Date.now()
    if (now - classifiedAt < (deps.reclassifyMs ?? 5000)) return tier
    try {
      entries = await deps.worktreeList()
      tier = classify({
        worktreeStrategies: entries.map((entry) => entry.strategy),
        pluginIds: await deps.pluginIds(),
        wtOnPath: true,
      })
      classifiedAt = now
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk classification failed", error)
      return "tier-3"
    }
    return tier
  }

  // Read the persisted toggle once; missing or unreadable keeps the default enabled (D8).
  const seed = (): Promise<void> => {
    seeded ??= deps
      .storageGet(toggleKey)
      .then((raw) => {
        if (raw === undefined) return
        const parsed: unknown = JSON.parse(raw)
        if (typeof parsed === "object" && parsed !== null && typeof (parsed as { enabled?: unknown }).enabled === "boolean") {
          enabled = (parsed as { enabled: boolean }).enabled
        }
      })
      .catch((error) => deps.logWarning("OpenSpec worktrunk toggle seed failed", error))
    return seeded
  }

  /** The record for THIS directory's worktree, if valid: every field a string and the
   * recorded directory matching — anything else (missing, corrupt, foreign) reads as
   * unrecorded, so the removal label never appears for it. */
  const readRecord = async (): Promise<WorktreeRecord | undefined> => {
    try {
      const raw = await deps.storageGet(recordKey(deps.directory))
      if (raw === undefined) return undefined
      const parsed: unknown = JSON.parse(raw)
      if (typeof parsed !== "object" || parsed === null) return undefined
      const record = parsed as Record<string, unknown>
      if (record.directory !== deps.directory) return undefined
      if (typeof record.branch !== "string" || typeof record.changeName !== "string") return undefined
      if (typeof record.homeDirectory !== "string") return undefined
      return { branch: record.branch, directory: deps.directory, changeName: record.changeName, homeDirectory: record.homeDirectory }
    } catch {
      return undefined
    }
  }

    /** The gate's git check (fail-safe closed): only a zero exit whose status `removalSafe`
   * accepts opens the gate — a failed or nonzero exec reads as blocked and logs. */
  const isCleanAndPushed = async (directory: string): Promise<boolean> => {
    try {
      const out = await deps.gitStatus(["status", "--porcelain=v1", "--branch", "--untracked-files=normal"], { cwd: directory })
      return out.exitCode === 0 && removalSafe(out.stdout)
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk git status failed", error)
      return false
    }
  }

  /** Stamp the poller's snapshot with the current integration state: the tier field
   * appears only while the integration is active and enabled, and stale fields are
   * stripped (D3). Once the recorded change has left the active proposal list (archived
   * or deleted — one poll cycle of latency), `worktrunkRemove` is added when the worktree
   * is clean and pushed and `worktrunkBlocked` otherwise. A record whose worktree
   * directory no longer exists is stale and gets cleared. */
  const stamp = async <T extends object>(snapshot: T): Promise<T> => {
    const current = await reclassify()
    const { worktrunk: _drop, worktrunkRemove: _dropRemove, worktrunkBlocked: _dropBlocked, ...rest } = snapshot as T & {
      worktrunk?: unknown
      worktrunkRemove?: unknown
      worktrunkBlocked?: unknown
    }
    const base = rest as T
    if (degraded || current === "tier-3") return base
    await seed()
    if (!enabled) return base
    let gate: { worktrunkRemove?: true; worktrunkBlocked?: true } = {}
    const record = await readRecord()
    if (record !== undefined) {
      if (!deps.directoryExists(record.directory)) {
        await deps
          .storageRemove(recordKey(deps.directory))
          .catch((error) => deps.logWarning("OpenSpec worktrunk record cleanup failed", error))
      } else {
        const proposals = (snapshot as { proposals?: unknown }).proposals
        const archived =
          Array.isArray(proposals) &&
          !proposals.some((p) => (p as { name?: unknown } | null)?.name === record.changeName)
        // Archived is necessary, not sufficient: the label waits for a clean, pushed worktree.
        if (archived) gate = (await isCleanAndPushed(record.directory)) ? { worktrunkRemove: true } : { worktrunkBlocked: true }
      }
    }
    return { ...base, worktrunk: current, ...gate } as T
  }

  /** Flip the persisted toggle and report the new state; a failed save logs and keeps
   * running on the in-memory value (D8). */
  const toggle = async (): Promise<boolean> => {
    if (degraded || !wtDetected()) return false
    enabled = !enabled
    try {
      await deps.storageSet(toggleKey, JSON.stringify({ enabled }))
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk toggle save failed", error)
    }
    return enabled
  }

  /** Eager setup: read the persisted toggle and classify once so the row can appear
   * before any trigger (D2). */
  const prime = async (): Promise<void> => {
    if (await reclassify() === "tier-3") return
    await seed()
  }

  /** Carries the CLI's change scaffold (`openspec/changes/<changeName>/`) into the
   * created worktree: copy it in, then remove the home copy — the worktree's copy is
   * the single source of truth, so the change returns to main through the branch merge.
   * The source is the nearest `openspec/` root at or above the session directory,
   * because that is where the CLI writes. A name with path separators would escape
   * `openspec/changes/`, so the carry skips it entirely; a source that already holds
   * artifacts belongs to an existing change and stays put. Creation starts before the
   * CLI writes, so a missing marker polls for a bounded window before the silent
   * store-based skip; a thrown fs error rides start()'s catch-all. */
  const carryScaffold = async (sessionDir: string, directory: string, changeName: string): Promise<void> => {
    if (changeName.includes("/") || changeName.includes("\\") || changeName.includes("..")) {
      deps.logWarning("OpenSpec worktrunk scaffold carry skipped: unsafe change name", new Error(changeName))
      return
    }
    // The CLI writes to the nearest `openspec/` root at or above its cwd, which for a
    // session in a subdirectory of the checkout is above the session directory.
    let root = sessionDir
    while (!deps.directoryExists(`${root}/openspec`)) {
      const parent = root.slice(0, root.lastIndexOf("/"))
      if (parent === root || !underCanonical(parent, deps.projectCanonical)) return
      root = parent
    }
    const source = `${root}/openspec/changes/${changeName}`
    const target = `${directory}/openspec/changes/${changeName}`
    const deadline = Date.now() + (deps.scaffoldWaitMs ?? 2000)
    // The CLI mkdir's before writing; polling the marker file, not the directory,
    // keeps the copy from racing the write of an empty scaffold.
    while (!deps.directoryExists(`${source}/.openspec.yaml`)) {
      if (Date.now() >= deadline) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    // Only a fresh scaffold moves: a source that already holds artifacts belongs to an
    // existing change (a re-run the CLI refuses) and stays in the home checkout.
    const entries = await deps.directoryEntries(source)
    if (entries.length !== 1 || entries[0] !== ".openspec.yaml") {
      deps.logWarning("OpenSpec worktrunk scaffold carry skipped: source is not a fresh scaffold", new Error(source))
      return
    }
    await deps.moveDirectory(source, target)
  }

  const start = async (sessionID: string, changeName: string): Promise<void> => {
    if (!wtDetected()) return
    await seed()
    if (!enabled) return
    const current = await reclassify()
    if (current === "tier-3") return
    let sessionDir: string
    try {
      sessionDir = await deps.sessionDirectory(sessionID)
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk session lookup failed", error)
      return
    }
    // A session inside a linked worktree (or outside the project) is skipped: no second
    // worktree, no move, row stays (D6).
    const root = deps.projectCanonical.replace(/\/+$/, "")
    if (!underCanonical(sessionDir, deps.projectCanonical)) return
    if (insideForeignEntry(sessionDir, entries, root)) return
    let texts: readonly string[] = []
    try {
      texts = await deps.sessionPromptTexts(sessionID)
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk message scan failed", error)
    }
    const branch = branchFor(changeName, scanIssueId(texts))
    const startKey = `${sessionID}:${changeName}`
    if (startInFlight.has(startKey)) return
    startInFlight.add(startKey)
    try {
      const { directory } = await createViaWt(deps, branch)
      await assertAdditiveCreation(deps, directory, sessionDir)
      await carryScaffold(sessionDir, directory, changeName)
      try {
        await deps.storageSet(
          recordKey(directory),
          JSON.stringify({ branch, directory, changeName, homeDirectory: sessionDir } satisfies WorktreeRecord),
        )
      } catch (error) {
        // The worktree exists and the session still moves; only the removal label is lost.
        deps.logWarning("OpenSpec worktrunk record save failed", error)
      }
      deps.emitToast(folderName(directory))
      await deps.sessionMove({ sessionID, directory })
    } catch (error) {
      // D9: one creation failure degrades the integration for the project — row hidden,
      // no worktree, nothing surfaced to the user.
      degraded = true
      deps.logWarning("OpenSpec worktrunk creation failed", error)
    } finally {
      startInFlight.delete(startKey)
    }
  }

  const PULL_TIMEOUT_MS = 30000

  /** Awaited after a confirmed removal: announce and pull the canonical checkout when
   * home sits on the default branch. Detection failures and branch mismatches log and
   * skip; pull failures are outcomes, never a rejection of an otherwise successful removal. */
  const refreshUpstream = async (sessionID: string, home: string): Promise<PullOutcome> => {
    try {
      const status = await deps.gitStatus(["status", "--porcelain=v1", "--branch", "--untracked-files=normal"], { cwd: home })
      if (status.exitCode !== 0) throw new Error(`git status exited ${status.exitCode}`)
      const header = status.stdout.split("\n")[0]
      const head = header.startsWith("## ") ? header.slice(3).split("...")[0].trim() : undefined
      if (head === undefined) throw new Error("git status produced no branch header")
      const headRef = await deps.gitStatus(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], { cwd: home })
      if (headRef.exitCode !== 0 || headRef.stdout.trim() === "") {
        throw new Error(`git symbolic-ref exited ${headRef.exitCode}`)
      }
      const defaultBranch = headRef.stdout.trim().replace(/^origin\//, "")
      if (head !== defaultBranch) {
        deps.logWarning("OpenSpec worktrunk upstream refresh skipped", new Error(`home branch ${head} differs from default ${defaultBranch}`))
        return { status: "skipped" }
      }
    } catch (error) {
      deps.logWarning("OpenSpec worktrunk upstream refresh failed", error)
      return { status: "skipped" }
    }

    const notice = "Executing git pull to refresh upstream changes..."
    try {
      await deps.sessionSynthetic({ sessionID, text: notice, description: notice })
    } catch (error) {
      // The notice is best-effort; the pull itself still runs (D4).
      deps.logWarning("OpenSpec worktrunk pull notice failed", error)
    }
    const failed = async (error: string): Promise<PullOutcome> => {
      try {
        await deps.sessionSynthetic({ sessionID, text: error, description: "git pull failed" })
      } catch (noticeError) {
        deps.logWarning("OpenSpec worktrunk pull notice failed", noticeError)
      }
      return { status: "failed", error }
    }
    let pull: Awaited<ReturnType<Exec>>
    try {
      pull = await deps.gitStatus(["pull", "--no-rebase", "--ff-only"], {
        cwd: deps.projectCanonical,
        timeoutMs: PULL_TIMEOUT_MS,
      })
    } catch (error) {
      return failed(`git pull failed: ${firstLine(errorText(error))}`)
    }
    if (pull.exitCode === 0) return { status: "pulled" }
    if (pull.exitCode === -1 && pull.stderr === "timed out") return failed("git pull timed out after 30s")
    return failed(`git pull failed: ${firstLine(pull.stderr || pull.stdout)}`)
  }

  /** Explicit removal: detection comes before any record or session effect. Then move the
   * session home FIRST (its directory is about to vanish) and remove through the creating
   * tier's route. Any refusal keeps the
   * worktree and the record so the label stays for a retry; only a confirmed removal
   * clears them. Home falls back to the canonical checkout when the recorded home is
   * gone. */
  const remove = async (sessionID: string): Promise<RemovalResult> => {
    const current = await reclassify()
    if (current === "tier-3") {
      return { ok: false, message: "Worktrunk integration is inactive; worktree kept" }
    }
    const record = await readRecord()
    if (record === undefined) return { ok: false, message: "No worktrunk worktree recorded for this directory" }
    const home = deps.directoryExists(record.homeDirectory) ? record.homeDirectory : deps.projectCanonical
    try {
      await deps.sessionMove({ sessionID, directory: home })
    } catch (error) {
      return { ok: false, message: `Could not move session back to ${home} (${errorText(error)}); worktree kept` }
    }
    let branchNote = ""
    try {
      if (current === "tier-1") {
        await deps.worktreeRemove({ directory: record.directory, force: false })
      } else {
        const out = await deps.wtExec(["remove", record.branch, "-y", "--format", "json"], { cwd: home })
        if (out.exitCode !== 0) {
          return { ok: false, message: `wt remove refused: ${firstLine(out.stderr || out.stdout)} — worktree kept` }
        }
        await deps.worktreeRefresh({ projectID: deps.projectID })
        // wt retains an unmerged branch (verified against wt 0.82.0); tell the user.
        branchNote = out.stdout.includes("retained_unmerged") ? "; branch kept (unmerged commits)" : "; branch deleted"
      }
    } catch (error) {
      return { ok: false, message: `Worktree removal failed: ${errorText(error)} — worktree kept` }
    }
    // The worktree is already gone: a failed record cleanup must not report failure —
    // the next stamp's stale-record path retries the cleanup.
    await deps
      .storageRemove(recordKey(deps.directory))
      .catch((error) => deps.logWarning("OpenSpec worktrunk record removal failed", error))
    const pull = await refreshUpstream(sessionID, home)
    return { ok: true, message: `Removed worktree ${folderName(record.directory)}${branchNote}`, pull, home }
  }

  return {
    trigger: (sessionID: string, command: string): void => {
      const change = matchChangeArg(command)
      if (change === undefined || !change.created) return
      void start(sessionID, change.name)
    },
    stamp,
    toggle,
    prime,
    remove,
  }
}

/** The service shape the factory returns — index.ts closes over it across yields. */
export type WorktrunkService = ReturnType<typeof createWorktrunkTrigger>

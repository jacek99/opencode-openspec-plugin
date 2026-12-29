import { deriveState } from "./state.ts"
import type { ActivityPhase, LiveMark, Snapshot } from "./state.ts"
import { openspecRunner } from "./runner.ts"
import type { FetchResult } from "./runner.ts"
import type { ArchiveEnd, ArchiveStart } from "./archive.ts"
import type { Phase } from "./skills.ts"

export const POLL_INTERVAL_MS = 10_000
// An archive mark lives at most this long without a matching start re-touching it; swept on poll ticks.
export const ARCHIVE_MARK_TTL_MS = 5 * 60_000
// A session mark quiet for this long reads as stale; liveness is computed per derivation, never swept.
export const MARK_TTL_MS = 10 * 60_000

export type Fetch = () => Promise<FetchResult>
export type Schedule = (callback: () => void, ms: number) => () => void
export type Now = () => number
export type LoadMarks = () => Promise<unknown>
export type SaveMarks = (value: StoredSessionMarks) => Promise<void>

const scheduleTimeout: Schedule = (callback, ms) => {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

const realNow: Now = () => Date.now()

// Trust boundary for the stored blob: anything off-shape — wrong version, unknown phase,
// non-finite times, non-string bound — discards the whole value, so corrupt or future-shaped
// storage starts clean rather than crashing or half-loading.
const PHASES: ReadonlySet<Phase> = new Set(["exploring", "proposing", "applying", "verifying"])

const parseStoredMarks = (value: unknown): StoredSessionMarks["marks"] | undefined => {
  if (value === undefined || typeof value !== "object" || value === null) return undefined
  const { version, marks } = value as { version?: unknown; marks?: unknown }
  if (version !== 1 || typeof marks !== "object" || marks === null) return undefined
  const parsed: StoredSessionMarks["marks"] = {}
  for (const [sessionID, entry] of Object.entries(marks)) {
    if (typeof entry !== "object" || entry === null) return undefined
    const { phase, activatedAt, bound, lastActive } = entry as Record<string, unknown>
    if (typeof phase !== "string" || !PHASES.has(phase as Phase)) return undefined
    if (typeof activatedAt !== "number" || !Number.isFinite(activatedAt)) return undefined
    if (typeof lastActive !== "number" || !Number.isFinite(lastActive)) return undefined
    if (bound !== undefined && typeof bound !== "string") return undefined
    parsed[sessionID] = { phase: phase as Phase, activatedAt, bound, lastActive }
  }
  return parsed
}

export type PollerOptions = {
  // Stamped into every snapshot; panels adopt only data from their own directory.
  directory: string
  fetch?: Fetch
  schedule?: Schedule
  intervalMs?: number
  now?: Now
  loadMarks?: LoadMarks
  saveMarks?: SaveMarks
  /** Async integration fields join the cache key; calls are serialized to preserve publication order. */
  stamp?: (snapshot: Snapshot) => Promise<Snapshot>
  onSnapshot: (snapshot: Snapshot) => void
}

// One mark per session: a lifecycle-skill activation sets its phase — applying and verifying
// inherit the previous binding, exploring and proposing start unbound; a name-bearing openspec
// command binds an unbound mark and rebinds on a differing name; liveness is per derivation.
type SessionMark = { phase: Phase; activatedAt: number; bound: string | undefined; lastActive: number }

// The durable copy of the mark table: verbatim mark fields under a version tag, so a future
// shape change can be told apart and starts clean. Written through on every mutation.
export type StoredSessionMarks = { version: 1; marks: Record<string, SessionMark> }

/**
 * Poll the runner and publish derived snapshots. The first cycle runs at start, the next only
 * after the previous one settles (cycles never overlap; a refresh arriving mid-cycle queues one
 * re-run), and each cycle replaces the cached snapshot with current truth; `onSnapshot` fires
 * once per actual change only.
 *
 * Marks are the second input to derivation, live ones only: a session mark stays live while
 * its session has an open execution or stayed active within `MARK_TTL_MS`; an archive mark
 * lives until swept at `ARCHIVE_MARK_TTL_MS`. A bound change name drops when it vanishes, so
 * a recreated change never inherits it. Same-proposal conflicts resolve inside deriveState
 * by mark time, and each cycle reconciles marks against a successful fetch. Session marks also
 * survive a host reload — written through to `saveMarks` and seeded back by the first cycle,
 * before it publishes, so a row mid-apply never flips to its durable label.
 */
export function startPoller({
  directory,
  fetch = openspecRunner,
  schedule = scheduleTimeout,
  intervalMs = POLL_INTERVAL_MS,
  now = realNow,
  loadMarks,
  saveMarks,
  stamp,
  onSnapshot,
}: PollerOptions) {
  let stopped = false
  let inFlight = false
  let queued = false
  let lastFetch: FetchResult | undefined
  let cache: Snapshot | undefined
  let cacheKey: string | undefined
  // Archive command marks: name → touch time.
  const archiveMarks = new Map<string, number>()
  const sessionMarks = new Map<string, SessionMark>()
  // Restore bookkeeping: sessions mutated (created or deleted) while the first read is in
  // flight always win over whatever storage returns.
  let restoreStarted = false
  let restoring = loadMarks !== undefined
  const mutatedDuringRestore = new Set<string>()
  let saveChain: Promise<void> = Promise.resolve()
  // Every session with an open execution: one may start before its session is marked.
  const openExecutions = new Set<string>()
  // Shells keep the exact names they marked so a classic archive end clears just its own scope.
  const scopes = new Map<string, readonly string[]>()
  let cancelTimer: (() => void) | undefined
  let resolveReady: () => void = () => {}
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve
  })

  const publishNow = (snapshot: Snapshot): void => {
    const key = JSON.stringify(snapshot)
    cache = snapshot
    if (key === cacheKey) return
    cacheKey = key
    onSnapshot(snapshot)
  }
  let publishChain = Promise.resolve()
  const publish = (snapshot: Snapshot): Promise<void> => {
    if (stamp === undefined) {
      publishNow(snapshot)
      return Promise.resolve()
    }
    publishChain = publishChain.then(() => stamp(snapshot)).then(publishNow)
    return publishChain
  }

  const live = (sessionID: string, lastActive: number): boolean =>
    openExecutions.has(sessionID) || now() - lastActive < MARK_TTL_MS

  // Live bound marks feed derivation; archive marks join by touch time so all mark
  // kinds compete for the same rows on equal terms.
  const liveMarks = (): LiveMark[] => {
    const marks: LiveMark[] = []
    for (const [name, touched] of archiveMarks) marks.push({ name, phase: "archiving", at: touched })
    for (const [sessionID, entry] of sessionMarks) {
      if (entry.bound === undefined) continue
      if (!live(sessionID, entry.lastActive)) continue
      marks.push({ name: entry.bound, phase: entry.phase, at: entry.activatedAt })
    }
    return marks
  }

  // Detached activity: the newest live unbound exploring/proposing mark. Unbound
  // applying/verifying are seconds-long transients and never surface detached.
  const activity = (): ActivityPhase | undefined => {
    let best: { phase: ActivityPhase; at: number } | undefined
    for (const [sessionID, entry] of sessionMarks) {
      if (entry.bound !== undefined) continue
      if (entry.phase !== "exploring" && entry.phase !== "proposing") continue
      if (!live(sessionID, entry.lastActive)) continue
      if (best === undefined || entry.activatedAt > best.at) best = { phase: entry.phase, at: entry.activatedAt }
    }
    return best?.phase
  }

  // Emit current truth: the last fetch re-derived with live marks. No-op before the first cycle.
  const emitCurrent = (): void => {
    if (lastFetch === undefined) return
    void publish(deriveState(lastFetch, directory, liveMarks(), activity()))
  }

  const noteMutation = (sessionID: string): void => {
    if (restoring) mutatedDuringRestore.add(sessionID)
  }

  // Serialised write-through: an older map can never land after a newer one, and entries are
  // copied at call time so a queued save cannot pick up later in-place mutations. A failed
  // write costs exactly what memory-only ever did — the bridge logs, the chain lives on.
  const persist = (): void => {
    if (saveMarks === undefined) return
    const marks = Object.fromEntries([...sessionMarks].map(([sessionID, entry]) => [sessionID, { ...entry }]))
    saveChain = saveChain.then(() => saveMarks({ version: 1, marks })).catch(() => {})
  }

  // Seeds marks back exactly once, racing the first fetch so both settle before the first
  // publish: sessions mutated while the read was in flight stay settled (created or deleted),
  // and already-stale entries die here so a long-absent restart starts clean, never re-armed.
  const restore = async (): Promise<void> => {
    if (loadMarks === undefined || restoreStarted) return
    restoreStarted = true
    try {
      const parsed = parseStoredMarks(await loadMarks())
      let seeded = false
      if (parsed !== undefined) {
        for (const [sessionID, entry] of Object.entries(parsed)) {
          if (mutatedDuringRestore.has(sessionID)) continue
          if (now() - entry.lastActive >= MARK_TTL_MS) continue
          sessionMarks.set(sessionID, entry)
          seeded = true
        }
      }
      // Converge storage to the seeded table so a back-to-back second reload restores it too.
      if (seeded) persist()
    } catch {
      // A failed read starts clean, same as memory-only — the bridge logs.
    } finally {
      restoring = false
    }
  }

  // A classic end clears a name only when no other scope (e.g. duplicate tool + host start) still references it.
  const isScoped = (name: string): boolean => {
    for (const names of scopes.values()) if (names.includes(name)) return true
    return false
  }

  // Fallback scope for an unparseable name: every row the durable ladder currently shows as ready to archive.
  const readyToArchiveNames = (): string[] => {
    if (lastFetch?.kind !== "ok") return []
    const snapshot = deriveState(lastFetch, directory)
    return snapshot.kind === "ok"
      ? snapshot.proposals
          .filter((proposal) => proposal.state === "ready-to-archive")
          .map((proposal) => proposal.name)
      : []
  }

  const tick = async (): Promise<void> => {
    if (inFlight) {
      queued = true
      return
    }
    inFlight = true
    try {
      // The first cycle also seeds persisted marks back; both settle before the first publish.
      const [fetchResult] = await Promise.all([fetch(), restore()])
      if (fetchResult.kind === "ok") {
        for (const name of archiveMarks.keys()) {
          if (!fetchResult.proposals.some((proposal) => proposal.name === name)) archiveMarks.delete(name)
        }
        // A bound session mark dies with its bound change; a recreated name never inherits it.
        let marksVanished = false
        for (const [sessionID, entry] of sessionMarks) {
          if (
            entry.bound !== undefined &&
            !fetchResult.proposals.some((proposal) => proposal.name === entry.bound)
          ) {
            sessionMarks.delete(sessionID)
            marksVanished = true
          }
        }
        if (marksVanished) persist()
      }
      for (const [name, touched] of archiveMarks) {
        if (now() - touched > ARCHIVE_MARK_TTL_MS) archiveMarks.delete(name)
      }
      lastFetch = fetchResult
      await publish(deriveState(fetchResult, directory, liveMarks(), activity()))
      resolveReady()
    } finally {
      inFlight = false
    }
    if (stopped) return
    if (queued) {
      queued = false
      void tick()
      return
    }
    cancelTimer = schedule(() => void tick(), intervalMs)
  }
  void tick()

  return {
    stop: () => {
      stopped = true
      cancelTimer?.()
    },
    ready,
    snapshot: () => {
      if (cache === undefined) throw new Error("snapshot() before the first cycle; await ready")
      return cache
    },
    markArchive: (start: ArchiveStart, shellId: string): void => {
      const names = start.kind === "named" ? [start.name] : readyToArchiveNames()
      if (names.length === 0) return
      const touched = now()
      for (const name of names) archiveMarks.set(name, touched)
      scopes.set(shellId, names)
      emitCurrent()
    },
    endArchive: (end: ArchiveEnd, shellId: string): void => {
      if (end.kind === "move") {
        archiveMarks.clear()
        scopes.clear()
      } else {
        const names = scopes.get(shellId)
        scopes.delete(shellId)
        for (const name of names ?? []) if (!isScoped(name)) archiveMarks.delete(name)
      }
      // Only the refreshed result may reach onSnapshot — never the cached pre-command snapshot.
      void tick()
    },
    markSkill: (sessionID: string, phase: Phase): void => {
      // Continuation phases (apply/verify) inherit the live binding so an activation
      // never drops the row back to the durable ladder; exploring/proposing start fresh.
      const prev = sessionMarks.get(sessionID)
      const bound = phase === "applying" || phase === "verifying" ? prev?.bound : undefined
      const time = now()
      sessionMarks.set(sessionID, { phase, activatedAt: time, bound, lastActive: time })
      noteMutation(sessionID)
      persist()
      emitCurrent()
    },
    bindSession: (sessionID: string, name: string): void => {
      // Binds an unbound mark; a differing name rebinds (the activation may target another change).
      const entry = sessionMarks.get(sessionID)
      if (entry === undefined || entry.bound === name) return
      entry.bound = name
      noteMutation(sessionID)
      persist()
      emitCurrent()
    },
    executionStarted: (sessionID: string): void => {
      openExecutions.add(sessionID)
      if (sessionMarks.has(sessionID)) emitCurrent()
    },
    executionEnded: (sessionID: string): void => {
      // Ending only starts the grace window: open → quiet never flips a live mark off.
      openExecutions.delete(sessionID)
      const entry = sessionMarks.get(sessionID)
      if (entry !== undefined) {
        entry.lastActive = now()
        noteMutation(sessionID)
        persist()
      }
    },
    sessionIdle: (sessionID: string): void => {
      // Verify ends with its turn: resting on idle keeps (h) without a TTL flicker mid-report.
      // shortcut: experimental.idle skips interruption and failure — the 10-min TTL backstops those.
      const idle = sessionMarks.get(sessionID)
      if (idle !== undefined && idle.phase === "verifying") {
        sessionMarks.delete(sessionID)
        noteMutation(sessionID)
        persist()
        emitCurrent()
      }
    },
  }
}

export type PollerHandle = ReturnType<typeof startPoller>

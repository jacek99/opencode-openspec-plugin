import { deriveState } from "./state.ts"
import type { Snapshot } from "./state.ts"
import { openspecRunner } from "./runner.ts"
import type { FetchResult } from "./runner.ts"
import type { ArchiveEnd, ArchiveStart } from "./archive.ts"

export const POLL_INTERVAL_MS = 10_000
// An archive mark lives at most this long without a matching start re-touching it; swept on poll ticks.
export const ARCHIVE_MARK_TTL_MS = 5 * 60_000
// An apply mark quiet for this long reads as stale; liveness is computed per derivation, never swept.
export const APPLY_TTL_MS = 10 * 60_000

export type Fetch = () => Promise<FetchResult>
export type Schedule = (callback: () => void, ms: number) => () => void
export type Now = () => number

const scheduleTimeout: Schedule = (callback, ms) => {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

const realNow: Now = () => Date.now()

export type PollerOptions = {
  fetch?: Fetch
  schedule?: Schedule
  intervalMs?: number
  now?: Now
  onSnapshot: (snapshot: Snapshot) => void
}

/**
 * Poll the runner and publish derived snapshots. The first cycle runs at start, the next only
 * after the previous one settles (cycles never overlap; a refresh arriving mid-cycle queues one
 * re-run), and each cycle replaces the cached snapshot with current truth; `onSnapshot` fires
 * once per actual change only.
 *
 * Archive marks are the second input to derivation: `markArchive` re-derives from the cached
 * fetch and emits immediately; a mutating `endArchive` only clears and refreshes, so no stale
 * cached snapshot can flash "Ready to archive". Each cycle reconciles marks against a
 * successful fetch (absent names are dropped, so a recreated change never inherits an old mark)
 * and sweeps marks idle beyond `ARCHIVE_MARK_TTL_MS`.
 *
 * Apply marks are the third input: a live openspec-apply-change activation keeps its bound change
 * `applying` while the session has an open execution or stayed active within `APPLY_TTL_MS`.
 * Liveness is computed per derivation (never swept); a bound change name drops when it vanishes.
 */
export function startPoller({
  fetch = openspecRunner,
  schedule = scheduleTimeout,
  intervalMs = POLL_INTERVAL_MS,
  now = realNow,
  onSnapshot,
}: PollerOptions) {
  let stopped = false
  let inFlight = false
  let queued = false
  let lastFetch: FetchResult | undefined
  let cache: Snapshot | undefined
  let cacheKey: string | undefined
  const marks = new Map<string, number>()
  // Apply marks per session: an openspec-apply-change activation resets the entry; the first
  // --change command of that activation binds it. Liveness is computed per derivation, never swept.
  const applySessions = new Map<string, { bound: string | undefined; lastActive: number }>()
  // Every session with an open execution: one may start before its session is marked.
  const openExecutions = new Set<string>()
  // Shells keep the exact names they marked so a classic archive end clears just its own scope.
  const scopes = new Map<string, readonly string[]>()
  let cancelTimer: (() => void) | undefined
  let resolveReady: () => void = () => {}
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve
  })

  const publish = (snapshot: Snapshot): void => {
    const key = JSON.stringify(snapshot)
    cache = snapshot
    if (key === cacheKey) return
    cacheKey = key
    onSnapshot(snapshot)
  }

  // A bound change is applying while its session executes or stayed active within the TTL window.
  const applyNames = (): Set<string> => {
    const names = new Set<string>()
    for (const [sessionID, entry] of applySessions) {
      if (entry.bound === undefined) continue
      if (openExecutions.has(sessionID) || now() - entry.lastActive < APPLY_TTL_MS) names.add(entry.bound)
    }
    return names
  }
  // Emit current truth: the last fetch re-derived with live marks. No-op before the first cycle.
  const emitCurrent = (): void => {
    if (lastFetch === undefined) return
    publish(deriveState(lastFetch, new Set(marks.keys()), applyNames()))
  }

  // A classic end clears a name only when no other scope (e.g. duplicate tool + host start) still references it.
  const isScoped = (name: string): boolean => {
    for (const names of scopes.values()) if (names.includes(name)) return true
    return false
  }

// Fallback scope for an unparseable name: every row the ladder currently shows as ready to archive.
  const readyToArchiveNames = (): string[] => {
    if (lastFetch?.kind !== "ok") return []
    const snapshot = deriveState(lastFetch)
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
      const fetchResult = await fetch()
      if (fetchResult.kind === "ok") {
        for (const name of marks.keys()) {
          if (!fetchResult.proposals.some((proposal) => proposal.name === name)) marks.delete(name)
        }
        // An apply mark dies with its bound change; a recreated name never inherits it.
        for (const [sessionID, entry] of applySessions) {
          if (
            entry.bound !== undefined &&
            !fetchResult.proposals.some((proposal) => proposal.name === entry.bound)
          ) {
            applySessions.delete(sessionID)
          }
        }
      }
      for (const [name, touched] of marks) {
        if (now() - touched > ARCHIVE_MARK_TTL_MS) marks.delete(name)
      }
      lastFetch = fetchResult
      publish(deriveState(fetchResult, new Set(marks.keys()), applyNames()))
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
      for (const name of names) marks.set(name, touched)
      scopes.set(shellId, names)
      emitCurrent()
    },
    endArchive: (end: ArchiveEnd, shellId: string): void => {
      if (end.kind === "move") {
        marks.clear()
        scopes.clear()
      } else {
        const names = scopes.get(shellId)
        scopes.delete(shellId)
        for (const name of names ?? []) if (!isScoped(name)) marks.delete(name)
      }
      // Only the refreshed result may reach onSnapshot — never the cached pre-command snapshot.
      void tick()
    },
    markApply: (sessionID: string): void => {
      // A reactivation resets any earlier binding: the new activation may target another change.
      applySessions.set(sessionID, { bound: undefined, lastActive: now() })
      emitCurrent()
    },
    bindApply: (sessionID: string, name: string): void => {
      const entry = applySessions.get(sessionID)
      if (entry === undefined || entry.bound !== undefined) return
      entry.bound = name
      emitCurrent()
    },
    executionStarted: (sessionID: string): void => {
      openExecutions.add(sessionID)
      if (applySessions.has(sessionID)) emitCurrent()
    },
    executionEnded: (sessionID: string): void => {
      // Ending only starts the grace window: open → quiet never flips a live mark off.
      openExecutions.delete(sessionID)
      const entry = applySessions.get(sessionID)
      if (entry !== undefined) entry.lastActive = now()
    },
  }
}

export type PollerHandle = ReturnType<typeof startPoller>

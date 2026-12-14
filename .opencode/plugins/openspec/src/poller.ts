import { deriveState } from "./state.ts"
import type { Snapshot } from "./state.ts"
import { openspecRunner } from "./runner.ts"
import type { FetchResult } from "./runner.ts"

export const POLL_INTERVAL_MS = 10_000

export type Fetch = () => Promise<FetchResult>
export type Schedule = (callback: () => void, ms: number) => () => void

const scheduleTimeout: Schedule = (callback, ms) => {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

export type PollerOptions = {
  fetch?: Fetch
  schedule?: Schedule
  intervalMs?: number
  onSnapshot: (snapshot: Snapshot) => void
}

/**
 * Poll the runner and publish derived snapshots. The first cycle runs at start, the next only
 * after the previous one settles (cycles never overlap), and each cycle replaces the cached
 * snapshot with current truth; `onSnapshot` fires once per actual change only.
 */
export function startPoller({
  fetch = openspecRunner,
  schedule = scheduleTimeout,
  intervalMs = POLL_INTERVAL_MS,
  onSnapshot,
}: PollerOptions) {
  let stopped = false
  let cache: Snapshot | undefined
  let cacheKey: string | undefined
  let cancelTimer: (() => void) | undefined
  let resolveReady: () => void = () => {}
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve
  })

  const tick = async (): Promise<void> => {
    const snapshot = deriveState(await fetch())
    const key = JSON.stringify(snapshot)
    cache = snapshot
    if (key !== cacheKey) {
      cacheKey = key
      onSnapshot(snapshot)
    }
    resolveReady()
    if (!stopped) cancelTimer = schedule(() => void tick(), intervalMs)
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
  }
}

export type PollerHandle = ReturnType<typeof startPoller>

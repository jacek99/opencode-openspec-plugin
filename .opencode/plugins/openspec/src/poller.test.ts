import { describe, expect, test } from "bun:test"
import { POLL_INTERVAL_MS, startPoller } from "./poller.ts"
import type { Schedule } from "./poller.ts"
import { deriveState } from "./state.ts"
import type { Snapshot } from "./state.ts"
import type { FetchResult } from "./runner.ts"

const okFetch = (...names: string[]): FetchResult => ({
  kind: "ok",
  proposals: names.map((name) => ({
    name,
    lastModified: "2026-12-12T15:30:00.000Z",
    completedTasks: 1,
    totalTasks: 2,
    taskStatus: "in-progress",
    artifacts: [],
  })),
})

type Timer = { callback: () => void; cancelled: boolean }

const fakeClock = () => {
  const timers: Timer[] = []
  let lastMs = 0
  const schedule: Schedule = (callback, ms) => {
    lastMs = ms
    const timer: Timer = { callback, cancelled: false }
    timers.push(timer)
    return () => {
      timer.cancelled = true
    }
  }
  return {
    schedule,
    fire: () => {
      const timer = timers.find((t) => !t.cancelled)
      if (!timer) throw new Error("no pending timer to fire")
      timer.cancelled = true
      timer.callback()
    },
    count: () => timers.filter((t) => !t.cancelled).length,
    lastMs: () => lastMs,
  }
}

// Faked-clock rows drive cycles via the injected schedule; flush drains the fetch→derive→notify chain.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const startTest = (results: FetchResult[]) => {
  const clock = fakeClock()
  let calls = 0
  const emitted: Snapshot[] = []
  const poller = startPoller({
    fetch: () => {
      calls++
      return Promise.resolve(results[Math.min(calls - 1, results.length - 1)])
    },
    schedule: clock.schedule,
    intervalMs: POLL_INTERVAL_MS,
    onSnapshot: (snapshot) => emitted.push(snapshot),
  })
  return { clock, calls: () => calls, emitted, poller }
}

describe("startPoller", () => {
  test("fetches immediately at start and arms the interval only after the cycle settles", async () => {
    expect(POLL_INTERVAL_MS).toBe(10_000)
    const { clock, calls, emitted, poller } = startTest([okFetch("a")])
    expect(calls()).toBe(1)
    expect(clock.count()).toBe(0)
    await poller.ready
    expect(emitted).toEqual([deriveState(okFetch("a"))])
    expect(clock.count()).toBe(1)
    expect(clock.lastMs()).toBe(POLL_INTERVAL_MS)
    expect(poller.snapshot()).toEqual(deriveState(okFetch("a")))
  })

  test("an unchanged fetch emits nothing on the next tick", async () => {
    const { clock, calls, emitted, poller } = startTest([okFetch("a")])
    await poller.ready
    clock.fire()
    await flush()
    expect(calls()).toBe(2)
    expect(emitted.length).toBe(1)
    expect(clock.count()).toBe(1)
  })

  test("a changed fetch emits exactly one update carrying the new snapshot", async () => {
    const { clock, emitted, poller } = startTest([okFetch("a"), okFetch("a", "b")])
    await poller.ready
    clock.fire()
    await flush()
    expect(emitted).toEqual([deriveState(okFetch("a")), deriveState(okFetch("a", "b"))])
    expect(poller.snapshot()).toEqual(deriveState(okFetch("a", "b")))
  })

  test("ok → cli-unavailable → ok replaces the snapshot and emits per transition", async () => {
    const { clock, emitted, poller } = startTest([okFetch("a"), { kind: "cli-unavailable" }, okFetch("a")])
    await poller.ready
    clock.fire()
    await flush()
    clock.fire()
    await flush()
    expect(emitted.map((snapshot) => snapshot.kind)).toEqual(["ok", "cli-unavailable", "ok"])
    expect(poller.snapshot()).toEqual(deriveState(okFetch("a")))
  })

  test("a repeated identical error emits once", async () => {
    const { clock, calls, emitted, poller } = startTest([okFetch("a"), { kind: "cli-unavailable" }, { kind: "cli-unavailable" }])
    await poller.ready
    clock.fire()
    await flush()
    clock.fire()
    await flush()
    expect(calls()).toBe(3)
    expect(emitted.map((snapshot) => snapshot.kind)).toEqual(["ok", "cli-unavailable"])
    expect(poller.snapshot()).toEqual({ kind: "cli-unavailable" })
  })

  test("a slow cycle never overlaps: nothing is armed while it is in flight", async () => {
    const clock = fakeClock()
    let calls = 0
    let release: ((value: FetchResult) => void) | undefined
    const gate = new Promise<FetchResult>((resolve) => {
      release = resolve
    })
    const emitted: Snapshot[] = []
    const poller = startPoller({
      fetch: () => {
        calls++
        return calls === 1 ? Promise.resolve(okFetch("a")) : gate
      },
      schedule: clock.schedule,
      intervalMs: POLL_INTERVAL_MS,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    clock.fire()
    await flush()
    expect(calls).toBe(2)
    expect(clock.count()).toBe(0)
    expect(() => clock.fire()).toThrow("no pending timer to fire")
    expect(calls).toBe(2)
    release?.({ kind: "no-root" })
    await flush()
    expect(clock.count()).toBe(1)
    expect(emitted.map((snapshot) => snapshot.kind)).toEqual(["ok", "no-root"])
  })

  test("stop during an in-flight cycle lets it settle but never re-arms", async () => {
    const clock = fakeClock()
    let calls = 0
    let release: ((value: FetchResult) => void) | undefined
    const gate = new Promise<FetchResult>((resolve) => {
      release = resolve
    })
    const emitted: Snapshot[] = []
    const poller = startPoller({
      fetch: () => {
        calls++
        return calls === 1 ? Promise.resolve(okFetch("a")) : gate
      },
      schedule: clock.schedule,
      intervalMs: POLL_INTERVAL_MS,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    clock.fire()
    poller.stop()
    release?.({ kind: "no-root" })
    await flush()
    expect(clock.count()).toBe(0)
    expect(emitted.map((snapshot) => snapshot.kind)).toEqual(["ok", "no-root"])
    expect(poller.snapshot()).toEqual({ kind: "no-root" })
  })

  test("stop cancels the armed tick and ends polling", async () => {
    const { clock, calls, emitted, poller } = startTest([okFetch("a"), okFetch("b")])
    await poller.ready
    poller.stop()
    expect(clock.count()).toBe(0)
    expect(() => clock.fire()).toThrow("no pending timer to fire")
    expect(calls()).toBe(1)
    expect(emitted.length).toBe(1)
  })
})

import { describe, expect, test } from "bun:test"
import { ARCHIVE_MARK_TTL_MS, POLL_INTERVAL_MS, startPoller } from "./poller.ts"
import { createShellEventHandler } from "./archive.ts"
import type { Schedule } from "./poller.ts"
import { deriveState } from "./state.ts"
import type { Snapshot } from "./state.ts"
import type { FetchResult, Proposal } from "./runner.ts"

const applyRow = (name: string): Proposal => ({
  name,
  lastModified: "2026-12-12T15:30:00.000Z",
  completedTasks: 1,
  totalTasks: 2,
  taskStatus: "in-progress",
  artifacts: [],
})

const okFetch = (...names: string[]): FetchResult => ({ kind: "ok", proposals: names.map(applyRow) })

const completeRow = (name: string): Proposal => ({
  name,
  lastModified: "2026-12-12T15:30:00.000Z",
  completedTasks: 2,
  totalTasks: 2,
  taskStatus: "complete",
  artifacts: [],
})

const completeFetch = (...names: string[]): FetchResult => ({ kind: "ok", proposals: names.map(completeRow) })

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

describe("startPoller archive marks", () => {
  test("a named start re-derives from the cached fetch and emits immediately", async () => {
    const { emitted, poller } = startTest([okFetch("a")])
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    expect(emitted).toEqual([deriveState(okFetch("a")), deriveState(okFetch("a"), new Set(["a"]))])
  })

  test("an unparseable start marks exactly the ready-to-archive rows", async () => {
    const fetch: FetchResult = {
      kind: "ok",
      proposals: [completeRow("a"), completeRow("b"), applyRow("c")],
    }
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({
      fetch: () => Promise.resolve(fetch),
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markArchive({ kind: "all" }, "shell-1")
    expect(emitted).toEqual([deriveState(fetch), deriveState(fetch, new Set(["a", "b"]))])
    poller.stop()
  })

  test("a start before the first cycle surfaces on the first snapshot", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({
      fetch: () => Promise.resolve(okFetch("a")),
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    await poller.ready
    expect(emitted).toEqual([deriveState(okFetch("a"), new Set(["a"]))])
    poller.stop()
  })

  test("a classic end clears exactly its shell's scope, refreshes once, no interim snapshot", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    let calls = 0
    const fetch: FetchResult = {
      kind: "ok",
      proposals: [completeRow("a"), completeRow("b"), applyRow("c")],
    }
    const poller = startPoller({
      fetch: () => {
        calls++
        return Promise.resolve(fetch)
      },
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markArchive({ kind: "all" }, "shell-1")
    poller.markArchive({ kind: "named", name: "c" }, "shell-2")
    poller.endArchive({ kind: "classic" }, "shell-1")
    await flush()
    expect(calls).toBe(2)
    expect(emitted).toEqual([
      deriveState(fetch),
      deriveState(fetch, new Set(["a", "b"])),
      deriveState(fetch, new Set(["a", "b", "c"])),
      deriveState(fetch, new Set(["c"])),
    ])
    poller.stop()
  })

  test("an mv end clears every mark and refreshes", async () => {
    const { calls, emitted, poller } = startTest([okFetch("a")])
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    poller.endArchive({ kind: "move" }, "shell-1")
    await flush()
    expect(calls()).toBe(2)
    expect(emitted).toEqual([
      deriveState(okFetch("a")),
      deriveState(okFetch("a"), new Set(["a"])),
      deriveState(okFetch("a")),
    ])
  })

  test("a vanished change drops its mark; a recreated name does not inherit it", async () => {
    const { clock, emitted, poller } = startTest([completeFetch("a"), completeFetch("b"), completeFetch("a", "b")])
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    clock.fire()
    await flush()
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(completeFetch("a")),
      deriveState(completeFetch("a"), new Set(["a"])),
      deriveState(completeFetch("b")),
      deriveState(completeFetch("a", "b")),
    ])
  })

  test("marks under five minutes survive a tick; past five minutes they sweep", async () => {
    expect(ARCHIVE_MARK_TTL_MS).toBe(300_000)
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({
      fetch: () => Promise.resolve(completeFetch("a")),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    time = 299_000
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(completeFetch("a")),
      deriveState(completeFetch("a"), new Set(["a"])),
    ])
    time = 301_000
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(completeFetch("a")),
      deriveState(completeFetch("a"), new Set(["a"])),
      deriveState(completeFetch("a")),
    ])
    poller.stop()
  })

  test("an error fetch keeps marks for the next successful fetch", async () => {
    const { clock, emitted, poller } = startTest([okFetch("a"), { kind: "no-root" }, okFetch("a")])
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    clock.fire()
    await flush()
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(okFetch("a")),
      deriveState(okFetch("a"), new Set(["a"])),
      { kind: "no-root" },
      deriveState(okFetch("a"), new Set(["a"])),
    ])
  })

  test("a refresh arriving mid-cycle queues exactly one re-run, not a parallel fetch", async () => {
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
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    clock.fire()
    await flush()
    // Mid-flight: a cached re-derive plus two refresh requests — still one queued re-run.
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    poller.endArchive({ kind: "move" }, "shell-1")
    poller.endArchive({ kind: "move" }, "shell-2")
    expect(calls).toBe(2)
    release?.(okFetch("a"))
    await flush()
    expect(calls).toBe(3)
    expect(emitted).toEqual([
      deriveState(okFetch("a")),
      deriveState(okFetch("a"), new Set(["a"])),
      deriveState(okFetch("a")),
    ])
    poller.stop()
  })
})

describe("end to end archive flow", () => {
  test("instructions start sets Archiving..., stays sticky through the sync gap, an mv end clears via refresh, and an aborted flow clears via the sweep", async () => {
    const directory = "/home/jacek/project"
    const clock = fakeClock()
    let time = 0
    const fetches: FetchResult[] = [
      completeFetch("add-change"),
      completeFetch("add-change"),
      completeFetch("add-change"),
      { kind: "ok", proposals: [] },
    ]
    let calls = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({
      fetch: () => {
        const result = fetches[Math.min(calls, fetches.length - 1)]
        calls++
        return Promise.resolve(result)
      },
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    const handler = createShellEventHandler({
      directory,
      markArchive: poller.markArchive,
      endArchive: poller.endArchive,
    })
    await poller.ready

    // Aborted flow first: a start whose end never arrives; the 5-minute sweep is the only clear.
    handler({
      type: "session.shell.started",
      location: { directory },
      data: {
        shell: { id: "shell-1", command: 'openspec instructions archive --change "add-change" --json', cwd: directory },
      },
    })
    time = 301_000
    clock.fire()
    await flush()

    // Full flow: start, silent spec-sync gap, then the mutating mv end.
    handler({
      type: "session.shell.started",
      location: { directory },
      data: {
        shell: { id: "shell-2", command: 'openspec instructions archive --change "add-change" --json', cwd: directory },
      },
    })
    clock.fire()
    await flush()
    handler({
      type: "session.shell.ended",
      location: { directory },
      data: {
        shell: {
          id: "shell-3",
          command: 'mv "openspec/changes/add-change" "openspec/changes/archive/add-change-2026-12-16"',
          cwd: directory,
        },
      },
    })
    await flush()

    expect(calls).toBe(4)
    expect(emitted).toEqual([
      deriveState(completeFetch("add-change")),
      deriveState(completeFetch("add-change"), new Set(["add-change"])),
      deriveState(completeFetch("add-change")),
      deriveState(completeFetch("add-change"), new Set(["add-change"])),
      { kind: "ok", proposals: [] },
    ])
    poller.stop()
  })
})

import { describe, expect, test } from "bun:test"
import { ARCHIVE_MARK_TTL_MS, MARK_TTL_MS, POLL_INTERVAL_MS, startPoller } from "./poller.ts"
import { createToolEventHandler } from "./archive.ts"
import type { ToolEvent } from "./archive.ts"
import { createPromptHandler, createSessionBinder } from "./skills.ts"
import type { Now, Schedule, StoredSessionMarks } from "./poller.ts"
import type { Phase } from "./skills.ts"
import { deriveState } from "./state.ts"
import type { LiveMark, Snapshot } from "./state.ts"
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

const draftRow = (name: string): Proposal => ({
  name,
  lastModified: "2026-12-12T15:30:00.000Z",
  completedTasks: 0,
  totalTasks: 0,
  taskStatus: "no-tasks",
  artifacts: [],
})

// All four planning artifacts done: the no-tasks row the durable ladder reads as ready-to-apply.
const plannedRow = (name: string): Proposal => ({
  ...draftRow(name),
  artifacts: ["proposal", "design", "specs", "tasks"].map((id) => ({ id, status: "done" as const })),
})

const applyRowAt = (name: string, completedTasks: number): Proposal => ({
  name,
  lastModified: "2026-12-12T15:30:00.000Z",
  completedTasks,
  totalTasks: 3,
  taskStatus: "in-progress",
  artifacts: [],
})

const countsFetch = (entries: Array<[string, number]>): FetchResult => ({
  kind: "ok",
  proposals: entries.map(([name, completedTasks]) => applyRowAt(name, completedTasks)),
})

// Every mark kind competes by time; the derivation output never carries `at`, so expected
// snapshots built with at=0 equal ones the poller derived at its own clock readings.
const mark = (name: string, phase: LiveMark["phase"], at = 0): LiveMark => ({ name, phase, at })

const archiving = (...names: string[]): LiveMark[] => names.map((name) => mark(name, "archiving"))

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

const startTest = (results: FetchResult[], options: { now?: Now } = {}) => {
  const clock = fakeClock()
  let calls = 0
  const emitted: Snapshot[] = []
  const poller = startPoller({ directory: "/proj",
    fetch: () => {
      calls++
      return Promise.resolve(results[Math.min(calls - 1, results.length - 1)])
    },
    schedule: clock.schedule,
    intervalMs: POLL_INTERVAL_MS,
    now: options.now ?? (() => 0),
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
    expect(emitted).toEqual([deriveState(okFetch("a"), "/proj")])
    expect(clock.count()).toBe(1)
    expect(clock.lastMs()).toBe(POLL_INTERVAL_MS)
    expect(poller.snapshot()).toEqual(deriveState(okFetch("a"), "/proj"))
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

  test("an unchanged fetch emits when its stamped gate changes, then dedupes again", async () => {
    const clock = fakeClock()
    let blocked = true
    let stamps = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(okFetch()),
      schedule: clock.schedule,
      stamp: (snapshot) => {
        stamps++
        return Promise.resolve({
          ...snapshot,
          worktrunk: "tier-2",
          ...(blocked ? { worktrunkBlocked: true as const } : { worktrunkRemove: true as const }),
        })
      },
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    blocked = false
    clock.fire()
    await flush()
    expect(stamps).toBe(2)
    expect(emitted[0]?.worktrunkBlocked).toBe(true)
    expect(emitted.map((snapshot) => snapshot.worktrunkRemove)).toEqual([undefined, true])
    expect(emitted[1]?.worktrunkBlocked).toBeUndefined()
    expect(poller.snapshot()).toEqual(emitted[1])
    clock.fire()
    await flush()
    expect(stamps).toBe(3)
    expect(emitted).toHaveLength(2)
  })

  test("a changed fetch emits exactly one update carrying the new snapshot", async () => {
    const { clock, emitted, poller } = startTest([okFetch("a"), okFetch("a", "b")])
    await poller.ready
    clock.fire()
    await flush()
    expect(emitted).toEqual([deriveState(okFetch("a"), "/proj"), deriveState(okFetch("a", "b"), "/proj")])
    expect(poller.snapshot()).toEqual(deriveState(okFetch("a", "b"), "/proj"))
  })

  test("ok → cli-unavailable → ok replaces the snapshot and emits per transition", async () => {
    const { clock, emitted, poller } = startTest([okFetch("a"), { kind: "cli-unavailable" }, okFetch("a")])
    await poller.ready
    clock.fire()
    await flush()
    clock.fire()
    await flush()
    expect(emitted.map((snapshot) => snapshot.kind)).toEqual(["ok", "cli-unavailable", "ok"])
    expect(poller.snapshot()).toEqual(deriveState(okFetch("a"), "/proj"))
  })

  test("a repeated identical error emits once", async () => {
    const { clock, calls, emitted, poller } = startTest([
      okFetch("a"),
      { kind: "cli-unavailable" },
      { kind: "cli-unavailable" },
    ])
    await poller.ready
    clock.fire()
    await flush()
    clock.fire()
    await flush()
    expect(calls()).toBe(3)
    expect(emitted.map((snapshot) => snapshot.kind)).toEqual(["ok", "cli-unavailable"])
    expect(poller.snapshot()).toEqual({ kind: "cli-unavailable", directory: "/proj" })
  })

  test("a slow cycle never overlaps: nothing is armed while it is in flight", async () => {
    const clock = fakeClock()
    let calls = 0
    let release: ((value: FetchResult) => void) | undefined
    const gate = new Promise<FetchResult>((resolve) => {
      release = resolve
    })
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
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
    const poller = startPoller({ directory: "/proj",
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
    expect(poller.snapshot()).toEqual({ kind: "no-root", directory: "/proj" })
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
    expect(emitted).toEqual([deriveState(okFetch("a"), "/proj"), deriveState(okFetch("a"), "/proj", archiving("a"))])
  })

  test("an unparseable start marks exactly the ready-to-archive rows", async () => {
    const fetch: FetchResult = {
      kind: "ok",
      proposals: [completeRow("a"), completeRow("b"), applyRow("c")],
    }
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(fetch),
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markArchive({ kind: "all" }, "shell-1")
    expect(emitted).toEqual([deriveState(fetch, "/proj"), deriveState(fetch, "/proj", archiving("a", "b"))])
    poller.stop()
  })

  test("a start before the first cycle surfaces on the first snapshot", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(okFetch("a")),
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    await poller.ready
    expect(emitted).toEqual([deriveState(okFetch("a"), "/proj", archiving("a"))])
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
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        calls++
        return Promise.resolve(fetch)
      },
      schedule: clock.schedule,
      // Both starts must share one clock reading; real Date.now() can straddle a
      // millisecond between them and flip ▸ from "a" to "c" (newest mark wins; a true
      // tie keeps the first).
      now: () => 0,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markArchive({ kind: "all" }, "shell-1")
    poller.markArchive({ kind: "named", name: "c" }, "shell-2")
    poller.endArchive({ kind: "classic" }, "shell-1")
    await flush()
    expect(calls).toBe(2)
    expect(emitted).toEqual([
      deriveState(fetch, "/proj"),
      deriveState(fetch, "/proj", archiving("a", "b")),
      deriveState(fetch, "/proj", archiving("a", "b", "c")),
      deriveState(fetch, "/proj", archiving("c")),
    ])
    poller.stop()
  })

  test("a classic end keeps a mark another scope still references", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    let calls = 0
    const fetch: FetchResult = { kind: "ok", proposals: [completeRow("a")] }
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        calls++
        return Promise.resolve(fetch)
      },
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "tool-1")
    poller.markArchive({ kind: "named", name: "a" }, "host-1")
    poller.endArchive({ kind: "classic" }, "tool-1")
    await flush()
    expect(calls).toBe(2)
    expect(poller.snapshot()).toEqual(deriveState(fetch, "/proj", archiving("a")))
    poller.endArchive({ kind: "classic" }, "host-1")
    await flush()
    expect(calls).toBe(3)
    expect(poller.snapshot()).toEqual(deriveState(fetch, "/proj"))
    expect(emitted).toEqual([deriveState(fetch, "/proj"), deriveState(fetch, "/proj", archiving("a")), deriveState(fetch, "/proj")])
    poller.stop()
  })

  test("an mv end clears every mark and refreshes", async () => {
    const { calls, emitted, poller } = startTest([okFetch("a")])
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    poller.endArchive({ kind: "move" }, "shell-1")
    await flush()
    expect(calls()).toBe(2)
    expect(emitted).toEqual([deriveState(okFetch("a"), "/proj"), deriveState(okFetch("a"), "/proj", archiving("a")), deriveState(okFetch("a"), "/proj")])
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
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", archiving("a")),
      deriveState(completeFetch("b"), "/proj"),
      deriveState(completeFetch("a", "b"), "/proj"),
    ])
  })

  test("marks under five minutes survive a tick; past five minutes they sweep", async () => {
    expect(ARCHIVE_MARK_TTL_MS).toBe(300_000)
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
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
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", archiving("a")),
    ])
    time = 301_000
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", archiving("a")),
      deriveState(completeFetch("a"), "/proj"),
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
      deriveState(okFetch("a"), "/proj"),
      deriveState(okFetch("a"), "/proj", archiving("a")),
      { kind: "no-root", directory: "/proj" },
      deriveState(okFetch("a"), "/proj", archiving("a")),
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
    const poller = startPoller({ directory: "/proj",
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
      deriveState(okFetch("a"), "/proj"),
      deriveState(okFetch("a"), "/proj", archiving("a")),
      deriveState(okFetch("a"), "/proj"),
    ])
    poller.stop()
  })
})

describe("startPoller session marks", () => {
  test("a live applying mark on a zero-completed change shows applying", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 0]])])
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
    ])
    poller.stop()
  })

  test("an unbound exploring activation surfaces as detached activity", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 0]])])
    await poller.ready
    poller.markSkill("ses-1", "exploring")
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [], "exploring"),
    ])
    poller.stop()
  })

  test("an unbound proposing activity moves onto the row at its first bind", async () => {
    // A drafting row: past the durable gate a planning mark yields, so the overlay
    // this test exercises needs the row still at drafting.
    const drafting: FetchResult = { kind: "ok", proposals: [draftRow("a")] }
    const { emitted, poller } = startTest([drafting])
    await poller.ready
    poller.markSkill("ses-1", "proposing")
    poller.bindSession("ses-1", "a")
    expect(emitted).toEqual([
      deriveState(drafting, "/proj"),
      deriveState(drafting, "/proj", [], "proposing"),
      deriveState(drafting, "/proj", [mark("a", "proposing")]),
    ])
    poller.stop()
  })

  test("a verify activation inherits the earlier binding", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 0]])])
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    poller.markSkill("ses-1", "verifying")
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "verifying")]),
    ])
    poller.stop()
  })

  test("an exploring or proposing activation drops the earlier binding", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 0]])])
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    poller.markSkill("ses-1", "proposing")
    // Unbound proposing surfaces as detached activity, not as an overlaid row.
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 0]]), "/proj", [], "proposing"),
    ])
    poller.stop()
  })

  test("an interrupted session with no live mark rests at ready-to-apply", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 2]])])
    await poller.ready
    expect(emitted).toEqual([deriveState(countsFetch([["a", 2]]), "/proj")])
    poller.stop()
  })

  test("binding without a live activation is a no-op", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 1]])])
    await poller.ready
    poller.bindSession("ses-1", "a")
    expect(emitted).toEqual([deriveState(countsFetch([["a", 1]]), "/proj")])
    poller.stop()
  })

  test("a differing name-bearing command rebinds", async () => {
    const { emitted, poller } = startTest([countsFetch([["a", 0]])])
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    poller.bindSession("ses-1", "b")
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("b", "applying")]),
    ])
    poller.stop()
  })

  test("session idle rests a verifying mark", async () => {
    const { emitted, poller } = startTest([completeFetch("a")])
    await poller.ready
    poller.markSkill("ses-1", "verifying")
    poller.bindSession("ses-1", "a")
    poller.sessionIdle("ses-1") // the verify turn ended: the row rests at Ready to archive
    expect(emitted).toEqual([
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", [mark("a", "verifying")]),
      deriveState(completeFetch("a"), "/proj"),
    ])
    poller.stop()
  })

  test("session idle leaves an applying mark alone", async () => {
    const { emitted, poller } = startTest([completeFetch("a")])
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    poller.sessionIdle("ses-1") // apply spans turns; only the TTL window rests it
    expect(emitted).toEqual([
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", [mark("a", "applying")]),
    ])
    poller.stop()
  })

  test("a quiet mark expires after ten minutes, not before", async () => {
    expect(MARK_TTL_MS).toBe(600_000)
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    time = 599_000
    clock.fire()
    await flush() // still inside the window → applying, deduped
    time = 601_000
    clock.fire()
    await flush() // past the window → back to the durable ladder
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 1]]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 1]]), "/proj"),
    ])
    poller.stop()
  })

  test("a later execution re-arms an expired mark", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    time = 601_000
    clock.fire()
    await flush() // quiet past the window → back to ready-to-apply
    poller.executionStarted("ses-1") // the sticky activation re-arms on any later execution
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 1]]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 1]]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
    ])
    poller.stop()
  })

  test("a vanished change drops its mark; a recreated name starts unmarked", async () => {
    const clock = fakeClock()
    const fetches: FetchResult[] = [countsFetch([["a", 1]]), countsFetch([]), countsFetch([["a", 1]])]
    let calls = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        const result = fetches[Math.min(calls, fetches.length - 1)]
        calls++
        return Promise.resolve(result)
      },
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    clock.fire()
    await flush() // the change vanished → the mark dies with it
    clock.fire()
    await flush() // recreated name → plain state, nothing inherited
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 1]]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj"),
    ])
    poller.stop()
  })

  test("an open execution holds the mark past the ten-minute window", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    poller.executionStarted("ses-1")
    time = 601_000 // an integration suite can outlive the window while its execution stays open
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 1]]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
    ])
    poller.stop()
  })

  test("a succeeded, failed, or interrupted execution starts the ten-minute grace", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    poller.executionStarted("ses-1")
    time = 599_000
    // Succeeded, failed, and interrupted all route to executionEnded; the
    // three-way distinction is exercised by the wiring test.
    poller.executionEnded("ses-1")
    time = 601_000
    clock.fire()
    await flush() // the grace started at the end → still applying
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 1]]), "/proj"),
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
    ])
    poller.stop()
  })

  test("two sessions bound to one proposal resolve to the newest activation", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(completeFetch("a")),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "verifying")
    poller.bindSession("ses-1", "a")
    time = 1_000
    poller.markSkill("ses-2", "applying")
    // The second activation is unbound: nothing visibly changes yet.
    expect(emitted).toEqual([
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", [mark("a", "verifying", 0)]),
    ])
    poller.bindSession("ses-2", "a")
    // Newer activation wins: completed work under an applying mark reads ready-for-verification.
    expect(emitted).toEqual([
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", [mark("a", "verifying", 0)]),
      deriveState(completeFetch("a"), "/proj", [mark("a", "verifying", 0), mark("a", "applying", 1_000)]),
    ])
    poller.stop()
  })

  test("a verifying mark on complete work rests at ready-to-archive once quiet", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(completeFetch("a")),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "verifying")
    poller.bindSession("ses-1", "a")
    time = 601_000
    clock.fire()
    await flush() // quiet past the window → the durable ladder takes over
    expect(emitted).toEqual([
      deriveState(completeFetch("a"), "/proj"),
      deriveState(completeFetch("a"), "/proj", [mark("a", "verifying", 0)]),
      deriveState(completeFetch("a"), "/proj"),
    ])
    poller.stop()
  })

  test("unbound activity expires with its mark", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(okFetch("a")),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    poller.markSkill("ses-1", "exploring")
    time = 601_000
    clock.fire()
    await flush() // quiet past the window → the detached row disappears
    expect(emitted).toEqual([
      deriveState(okFetch("a"), "/proj"),
      deriveState(okFetch("a"), "/proj", [], "exploring"),
      deriveState(okFetch("a"), "/proj"),
    ])
    poller.stop()
  })
})

describe("end to end archive flow", () => {
  test("instructions start sets Archiving..., stays sticky through the sync gap, an mv end clears via refresh, and an aborted flow clears via the sweep", async () => {
    const directory = "project"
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
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        const result = fetches[Math.min(calls, fetches.length - 1)]
        calls++
        return Promise.resolve(result)
      },
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    const handler = createToolEventHandler({
      directory,
      sessionDirectory: () => Promise.resolve(directory),
      markArchive: poller.markArchive,
      endArchive: poller.endArchive,
      onError: () => {},
    })
    await poller.ready

    // Aborted flow first: a start whose end never arrives; the 5-minute sweep is the only clear.
    handler({ tool: "shell", id: "call-1", sessionID: "session-1", input: { command: 'openspec instructions archive --change "add-change" --json', workdir: directory } }, "start")
    time = 301_000
    clock.fire()
    await flush()

    // Full flow: start, silent spec-sync gap, then the mutating mv end.
    handler({ tool: "shell", id: "call-2", sessionID: "session-1", input: { command: 'openspec instructions archive --change "add-change" --json', workdir: directory } }, "start")
    clock.fire()
    await flush()
    handler({ tool: "shell", id: "call-3", sessionID: "session-1", input: { command: 'mv "openspec/changes/add-change" "openspec/changes/archive/add-change-2026-12-16"', workdir: directory } }, "end")
    await flush()

    expect(calls).toBe(4)
    expect(emitted).toEqual([
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
      { kind: "ok", directory: "/proj", proposals: [] },
    ])
    poller.stop()
  })

  test("tool before/after drives the poller end to end, with duplicate scopes", async () => {
    const directory = "project"
    const clock = fakeClock()
    let calls = 0
    const complete = completeFetch("add-change")
    const fetches: FetchResult[] = [complete, complete, complete, complete, { kind: "ok", proposals: [] }]
    const fetch = () => {
      const result = fetches[Math.min(calls, fetches.length - 1)]
      calls += 1
      return Promise.resolve(result)
    }
    const states: Snapshot[] = []
    const poller = startPoller({ directory: "/proj", fetch, schedule: clock.schedule, onSnapshot: (state) => states.push(state) })
    const toolHandler = createToolEventHandler({
      directory,
      sessionDirectory: () => Promise.resolve(directory),
      markArchive: poller.markArchive,
      endArchive: poller.endArchive,
      onError: () => {},
    })
    const toolEvent = (id: string, command: string) => ({
      tool: "shell",
      id,
      sessionID: "session-1",
      input: { command, workdir: directory },
    })
    const start = "openspec instructions archive --change add-change --json"
    await poller.ready
    expect(states).toEqual([deriveState(completeFetch("add-change"), "/proj")])

    // Tool start marks immediately, before any fetch.
    await toolHandler(toolEvent("tool-1", start), "start")
    expect(states).toEqual([
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
    ])

    // A duplicate tool start records a second scope for the same name.
    await toolHandler(toolEvent("tool-3", start), "start")
    // Unchanged polling output keeps the mark sticky.
    await clock.fire()
    await flush()
    expect(calls).toBe(2)
    expect(states).toEqual([
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
    ])

    // First classic end clears only its scope; the duplicate scope keeps the mark.
    await toolHandler(toolEvent("tool-1", "openspec archive add-change"), "end")
    await flush()
    expect(calls).toBe(3)
    expect(states).toEqual([
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
    ])

    // Second classic end removes the last scope, so the mark clears.
    await toolHandler(toolEvent("tool-3", "openspec archive add-change"), "end")
    await flush()
    expect(calls).toBe(4)
    expect(states).toEqual([
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
      deriveState(completeFetch("add-change"), "/proj"),
    ])

    // A fresh tool scope marks again, then a compound move end refreshes immediately.
    await toolHandler(toolEvent("tool-2", start), "start")
    await toolHandler(
      toolEvent(
        "tool-2",
        "test ! -e openspec/changes/archive/add-change && mv openspec/changes/add-change openspec/changes/archive/add-change",
      ),
      "end",
    )
    await flush()
    expect(calls).toBe(5)
    expect(states).toEqual([
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
      deriveState(completeFetch("add-change"), "/proj"),
      deriveState(completeFetch("add-change"), "/proj", archiving("add-change")),
      { kind: "ok", directory: "/proj", proposals: [] },
    ])
    poller.stop()
  })
})

describe("end to end apply flow", () => {
  test("a prompt-selected skill binds to the first name-bearing command, rides an open tool, and rests after the quiet window", async () => {
    const directory = "project"
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 0]])),
      schedule: clock.schedule,
      now: () => time,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    const sessionDirectory = async () => directory
    const onPrompt = createPromptHandler({ markSkill: poller.markSkill })
    const onToolEvent = createToolEventHandler({
      directory,
      sessionDirectory,
      markArchive: poller.markArchive,
      endArchive: poller.endArchive,
      onShellCommand: createSessionBinder({ bind: poller.bindSession }),
      onError: () => {},
    })
    const onToolStart = (event: ToolEvent) => {
      poller.executionStarted(event.sessionID)
      return onToolEvent(event, "start")
    }
    const onToolEnd = (event: ToolEvent) => {
      poller.executionEnded(event.sessionID)
      return onToolEvent(event, "end")
    }

    await poller.ready
    expect(emitted).toEqual([deriveState(countsFetch([["a", 0]]), "/proj")])

    // The prompt's selected skill marks the session applying but binds nothing yet;
    // nothing visibly changes.
    onPrompt({ sessionID: "ses-1", prompt: { skills: [{ id: "openspec-apply-change" }] } })
    await flush()
    expect(emitted).toEqual([deriveState(countsFetch([["a", 0]]), "/proj")])

    // The skill's own status command binds the session to change "a" -> Applying....
    await onToolStart({
      tool: "shell",
      id: "call-1",
      sessionID: "ses-1",
      input: { command: 'openspec status --change "a" --json', workdir: directory },
    })
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
    ])

    // The still-open tool call outruns the ten-minute window without a single extra emit.
    time = 601_000
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
    ])

    // The tool call's end starts the grace at that moment, not at the activation's.
    await onToolEnd({
      tool: "shell",
      id: "call-1",
      sessionID: "ses-1",
      input: { command: 'openspec status --change "a" --json', workdir: directory },
    })
    time = 1_201_001
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0]]), "/proj"),
      deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 0]]), "/proj"),
    ])
    poller.stop()
  })
})

describe("end to end planning flow", () => {
  // Mirrors index.ts wiring: prompt handler, tool handler, and the promoting binder.
  const wiring = (poller: ReturnType<typeof startPoller>) => {
    const directory = "project"
    const onPrompt = createPromptHandler({ markSkill: poller.markSkill })
    const onToolEvent = createToolEventHandler({
      directory,
      sessionDirectory: () => Promise.resolve(directory),
      markArchive: poller.markArchive,
      endArchive: poller.endArchive,
      onShellCommand: createSessionBinder({ bind: poller.bindSession, markSkill: poller.markSkill }),
      onError: () => {},
    })
    const onToolStart = (event: ToolEvent) => {
      poller.executionStarted(event.sessionID)
      return onToolEvent(event, "start")
    }
    const onToolEnd = (event: ToolEvent) => {
      poller.executionEnded(event.sessionID)
      return onToolEvent(event, "end")
    }
    const shell = (id: string, sessionID: string, command: string): ToolEvent => ({
      tool: "shell",
      id,
      sessionID,
      input: { command, workdir: directory },
    })
    return { onPrompt, onToolStart, onToolEnd, shell }
  }

  test("a CLI capture promotes exploring to proposing; landed artifacts flip the row to ready-to-apply under a live mark", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    // The dogfood sequence scripted: "x" appears once `new change` creates it, done
    // artifacts land last; "older" anchors CLI order so ▸ is observable.
    const before: FetchResult = { kind: "ok", proposals: [draftRow("older")] }
    const created: FetchResult = { kind: "ok", proposals: [draftRow("older"), draftRow("x")] }
    const planned: FetchResult = { kind: "ok", proposals: [draftRow("older"), plannedRow("x")] }
    const fetches = [before, created, planned]
    let calls = 0
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        const result = fetches[Math.min(calls, fetches.length - 1)]
        calls++
        return Promise.resolve(result)
      },
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    const { onPrompt, onToolStart, onToolEnd, shell } = wiring(poller)
    await poller.ready
    expect(emitted).toEqual([deriveState(before, "/proj")])

    // The explore skill marks the session exploring; nothing is bound yet.
    onPrompt({ sessionID: "ses-1", prompt: { skills: [{ id: "openspec-explore" }] } })
    expect(emitted).toEqual([deriveState(before, "/proj"), deriveState(before, "/proj", [], "exploring")])

    // The capture's `new change` command promotes the mark to proposing — the same
    // activation path a proposing skill selection takes — then binds it to "x", which
    // the fetch has not seen yet, so ▸ detaches with the ghost mark until it lands.
    await onToolStart(shell("call-1", "ses-1", 'openspec new change "x"'))
    await onToolEnd(shell("call-1", "ses-1", 'openspec new change "x"'))
    // The binder rides both tool phases: the end pass re-marks proposing (a fresh
    // unbound planning mark surfaces as activity) and binds again — the same pair.
    expect(emitted).toEqual([
      deriveState(before, "/proj"),
      deriveState(before, "/proj", [], "exploring"),
      deriveState(before, "/proj", [], "proposing"),
      deriveState(before, "/proj", [mark("x", "proposing")]),
      deriveState(before, "/proj", [], "proposing"),
      deriveState(before, "/proj", [mark("x", "proposing")]),
    ])

    // The next poll sees the new change: proposing holds its drafting row, and ▸
    // follows the live mark to "x" wherever the CLI order puts it.
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(before, "/proj"),
      deriveState(before, "/proj", [], "exploring"),
      deriveState(before, "/proj", [], "proposing"),
      deriveState(before, "/proj", [mark("x", "proposing")]),
      deriveState(before, "/proj", [], "proposing"),
      deriveState(before, "/proj", [mark("x", "proposing")]),
      deriveState(created, "/proj", [mark("x", "proposing")]),
    ])

    // All four artifacts land: the durable gate reads ready-to-apply and the planning
    // mark yields within one poll tick — mark still live, so ▸ stays on "x".
    clock.fire()
    await flush()
    expect(emitted).toEqual([
      deriveState(before, "/proj"),
      deriveState(before, "/proj", [], "exploring"),
      deriveState(before, "/proj", [], "proposing"),
      deriveState(before, "/proj", [mark("x", "proposing")]),
      deriveState(before, "/proj", [], "proposing"),
      deriveState(before, "/proj", [mark("x", "proposing")]),
      deriveState(created, "/proj", [mark("x", "proposing")]),
      deriveState(planned, "/proj", [mark("x", "proposing")]),
    ])
    poller.stop()
  })

  test("a new change command promotes an applying session to proposing", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const fetch: FetchResult = { kind: "ok", proposals: [applyRow("a"), draftRow("x")] }
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(fetch),
      schedule: clock.schedule,
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    const { onPrompt, onToolStart, shell } = wiring(poller)
    await poller.ready

    // Apply skill + its status command: "a" reads applying.
    onPrompt({ sessionID: "ses-1", prompt: { skills: [{ id: "openspec-apply-change" }] } })
    await onToolStart(shell("call-1", "ses-1", 'openspec status --change "a" --json'))
    expect(emitted).toEqual([deriveState(fetch, "/proj"), deriveState(fetch, "/proj", [mark("a", "applying")])])

    // The same session now captures a new change: the mark promotes to proposing and
    // rebinds — "a" stops reading as applying; "x" reads proposing, with ▸.
    await onToolStart(shell("call-2", "ses-1", 'openspec new change "x"'))
    expect(emitted).toEqual([
      deriveState(fetch, "/proj"),
      deriveState(fetch, "/proj", [mark("a", "applying")]),
      deriveState(fetch, "/proj", [], "proposing"),
      deriveState(fetch, "/proj", [mark("x", "proposing")]),
    ])
    poller.stop()
  })
})

describe("startPoller mark persistence", () => {
  // Stored-blob fixtures: verbatim SessionMark fields, activatedAt 0 like the mark() helper.
  const storedMark = (phase: Phase, bound?: string, lastActive = 0) => ({ phase, activatedAt: 0, bound, lastActive })
  const storedBlob = (marks: Record<string, ReturnType<typeof storedMark>>): unknown => ({ version: 1, marks })

  test("every session-mark mutation writes the current map through saveMarks", async () => {
    const clock = fakeClock()
    let time = 0
    const saves: StoredSessionMarks[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 0]])),
      schedule: clock.schedule,
      now: () => time,
      saveMarks: (value) => {
        saves.push(value)
        return Promise.resolve()
      },
      onSnapshot: () => {},
    })
    await poller.ready
    poller.markSkill("ses-1", "verifying")
    await flush()
    expect(saves).toEqual([
      { version: 1, marks: { "ses-1": { phase: "verifying", activatedAt: 0, bound: undefined, lastActive: 0 } } },
    ])
    poller.bindSession("ses-1", "a")
    await flush()
    expect(saves[1]).toEqual({
      version: 1,
      marks: { "ses-1": { phase: "verifying", activatedAt: 0, bound: "a", lastActive: 0 } },
    })
    time = 5_000
    poller.executionEnded("ses-1")
    await flush()
    expect(saves[2]).toEqual({
      version: 1,
      marks: { "ses-1": { phase: "verifying", activatedAt: 0, bound: "a", lastActive: 5_000 } },
    })
    poller.sessionIdle("ses-1")
    await flush()
    expect(saves[3]).toEqual({ version: 1, marks: {} })
    expect(saves.length).toBe(4)
    poller.stop()
  })

  test("archive marks, archive ends, and execution starts never write", async () => {
    const clock = fakeClock()
    const saves: StoredSessionMarks[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(completeFetch("a")),
      schedule: clock.schedule,
      saveMarks: (value) => {
        saves.push(value)
        return Promise.resolve()
      },
      onSnapshot: () => {},
    })
    await poller.ready
    poller.markArchive({ kind: "named", name: "a" }, "shell-1")
    poller.endArchive({ kind: "move" }, "shell-1")
    poller.executionStarted("ses-1")
    await flush()
    expect(saves).toEqual([])
    poller.markSkill("ses-1", "applying")
    await flush()
    expect(saves.length).toBe(1)
    poller.stop()
  })

  test("a slow save never lets an older map land after a newer one", async () => {
    let release: (() => void) | undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const written: StoredSessionMarks[] = []
    let calls = 0
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 0]])),
      schedule: fakeClock().schedule,
      now: () => 0,
      saveMarks: (value) => {
        calls++
        if (calls === 1)
          return gate.then(() => {
            written.push(value)
          })
        written.push(value)
        return Promise.resolve()
      },
      onSnapshot: () => {},
    })
    await poller.ready
    poller.markSkill("ses-1", "applying") // save 1: gated, snapshot taken now
    poller.bindSession("ses-1", "a") // queued behind save 1
    await flush() // the chain starts save 1, which blocks on the gate
    expect(calls).toBe(1)
    expect(written).toEqual([])
    release?.()
    await flush()
    expect(calls).toBe(2)
    // Save 1 landed first and carries the pre-bind snapshot; save 2 carries the rebind.
    expect(written).toEqual([
      { version: 1, marks: { "ses-1": { phase: "applying", activatedAt: 0, bound: undefined, lastActive: 0 } } },
      { version: 1, marks: { "ses-1": { phase: "applying", activatedAt: 0, bound: "a", lastActive: 0 } } },
    ])
    poller.stop()
  })

  test("a tick dropping vanished-bound marks writes the emptied table", async () => {
    const clock = fakeClock()
    const fetches = [countsFetch([["a", 0]]), countsFetch([])]
    let calls = 0
    const saves: StoredSessionMarks[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        const result = fetches[Math.min(calls, fetches.length - 1)]
        calls++
        return Promise.resolve(result)
      },
      schedule: clock.schedule,
      saveMarks: (value) => {
        saves.push(value)
        return Promise.resolve()
      },
      onSnapshot: () => {},
    })
    await poller.ready
    poller.markSkill("ses-1", "applying")
    poller.bindSession("ses-1", "a")
    await flush()
    expect(saves.length).toBe(2)
    clock.fire()
    await flush()
    expect(saves.length).toBe(3)
    expect(saves[2]).toEqual({ version: 1, marks: {} })
    poller.stop()
  })

  test("a stored applying mark shows on the FIRST post-reload snapshot", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 0]])),
      schedule: clock.schedule,
      now: () => 0,
      loadMarks: () => Promise.resolve(storedBlob({ "ses-1": storedMark("applying", "a") })),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    expect(emitted).toEqual([deriveState(countsFetch([["a", 0]]), "/proj", [mark("a", "applying")])])
    poller.stop()
  })

  test("a mark created while the stored table is still being read is not clobbered", async () => {
    let release: (() => void) | undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 0], ["b", 0]])),
      schedule: fakeClock().schedule,
      now: () => 0,
      loadMarks: () =>
        gate.then(() =>
          storedBlob({
            "ses-1": storedMark("applying", "a"), // loses to the fresh verifying mark
            "ses-2": storedMark("applying", "b"), // untouched → seeds
          }),
        ),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    poller.markSkill("ses-1", "verifying") // mutation mid-read: wins over the stale row
    poller.bindSession("ses-1", "a")
    release?.()
    await poller.ready
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 0], ["b", 0]]), "/proj", [mark("a", "verifying"), mark("b", "applying")]),
    ])
    poller.stop()
  })

  test("a mark deleted while the stored table is still being read stays deleted", async () => {
    let release: (() => void) | undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(completeFetch("a")),
      schedule: fakeClock().schedule,
      now: () => 0,
      loadMarks: () => gate.then(() => storedBlob({ "ses-1": storedMark("verifying", "a") })),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    poller.markSkill("ses-1", "verifying")
    poller.bindSession("ses-1", "a")
    poller.sessionIdle("ses-1") // the verify turn ended mid-read: the mark must not come back
    release?.()
    await poller.ready
    expect(emitted).toEqual([deriveState(completeFetch("a"), "/proj")])
    poller.stop()
  })

  test("a stale stored mark is discarded and never re-arms", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      now: () => 601_000, // the stored mark's lastActive (0) is already past the TTL at restore
      loadMarks: () => Promise.resolve(storedBlob({ "ses-1": storedMark("applying", "a") })),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    expect(emitted).toEqual([deriveState(countsFetch([["a", 1]]), "/proj")])
    poller.executionStarted("ses-1") // nothing to re-arm: the row rests at the durable ladder
    expect(emitted).toEqual([deriveState(countsFetch([["a", 1]]), "/proj")])
    poller.stop()
  })

  test("missing, malformed, or future-version storage starts clean and never throws", async () => {
    const bad: unknown[] = [
      undefined,
      null,
      "junk",
      { version: 2, marks: {} },
      { version: 1 },
      { version: 1, marks: null },
      { version: 1, marks: { s: { phase: "archiving", activatedAt: 0, lastActive: 0 } } },
      { version: 1, marks: { s: { phase: "applying", activatedAt: Number.NaN, lastActive: 0 } } },
      { version: 1, marks: { s: { phase: "applying", activatedAt: 0, lastActive: 0, bound: 42 } } },
    ]
    for (const value of bad) {
      const clock = fakeClock()
      const emitted: Snapshot[] = []
      const poller = startPoller({ directory: "/proj",
        fetch: () => Promise.resolve(countsFetch([["a", 1]])),
        schedule: clock.schedule,
        loadMarks: () => Promise.resolve(value),
        onSnapshot: (snapshot) => emitted.push(snapshot),
      })
      await poller.ready
      expect(emitted).toEqual([deriveState(countsFetch([["a", 1]]), "/proj")])
      poller.stop()
    }
  })

  test("a failing read starts clean, same as memory-only", async () => {
    const clock = fakeClock()
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      loadMarks: () => Promise.reject(new Error("storage down")),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    expect(emitted).toEqual([deriveState(countsFetch([["a", 1]]), "/proj")])
    poller.stop()
  })

  test("a restored mark rides the existing quiet window", async () => {
    const clock = fakeClock()
    let time = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => Promise.resolve(countsFetch([["a", 1]])),
      schedule: clock.schedule,
      now: () => time,
      loadMarks: () => Promise.resolve(storedBlob({ "ses-1": storedMark("applying", "a") })),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    time = 599_000
    clock.fire()
    await flush() // still inside the window → applying, deduped
    time = 601_000
    clock.fire()
    await flush() // past the window → back to the durable ladder
    expect(emitted).toEqual([
      deriveState(countsFetch([["a", 1]]), "/proj", [mark("a", "applying")]),
      deriveState(countsFetch([["a", 1]]), "/proj"),
    ])
    poller.stop()
  })

  test("a restored mark bound to a vanished change is dropped on the first fetch", async () => {
    const clock = fakeClock()
    const fetches = [okFetch("a"), okFetch("a", "gone")]
    let calls = 0
    const emitted: Snapshot[] = []
    const poller = startPoller({ directory: "/proj",
      fetch: () => {
        const result = fetches[Math.min(calls, fetches.length - 1)]
        calls++
        return Promise.resolve(result)
      },
      schedule: clock.schedule,
      loadMarks: () => Promise.resolve(storedBlob({ "ses-1": storedMark("applying", "gone") })),
      onSnapshot: (snapshot) => emitted.push(snapshot),
    })
    await poller.ready
    clock.fire()
    await flush() // the bound name reappears later: a recreated change starts unmarked
    expect(emitted).toEqual([deriveState(okFetch("a"), "/proj"), deriveState(okFetch("a", "gone"), "/proj")])
    poller.stop()
  })
})

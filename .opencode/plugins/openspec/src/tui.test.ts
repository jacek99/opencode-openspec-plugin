import { describe, expect, test } from "bun:test"
import type { LocationRef } from "@opencode/client"
import { createSnapshotStore, footerParts, progressBar, stateLabel, truncateName } from "./tui.tsx"
import type { ProposalView, Snapshot } from "./state.ts"

const view = (overrides: Partial<ProposalView>): ProposalView => ({
  name: "add-ci",
  lastModified: "2026-12-14T00:00:00.000Z",
  state: "ready-to-apply",
  completedTasks: 2,
  totalTasks: 7,
  mostCurrent: false,
  ...overrides,
})

const okSnapshot = (name: string): Snapshot => ({
  kind: "ok",
  proposals: [view({ name, mostCurrent: true })],
})

describe("createSnapshotStore", () => {
  function fakeRpc() {
    const handlers: Array<(event: { data: Record<string, unknown> }) => void> = []
    let pending: ((value: unknown) => void) | null = null
    return {
      get: () =>
        new Promise<unknown>((resolve) => {
          pending = resolve
        }),
      resolveGet: (value: unknown) => {
        const resolve = pending
        pending = null
        resolve?.(value)
      },
      emit: (snapshot: Snapshot) => {
        for (const handler of handlers) handler({ data: { snapshot } })
      },
      events: {
        on: (_name: "updated", handler: (event: { data: Record<string, unknown> }) => void) => {
          handlers.push(handler)
          return () => {
            handlers.splice(handlers.indexOf(handler), 1)
          }
        },
      },
    }
  }

  test("an update landing while get() is pending wins over its result", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc)
    rpc.emit(okSnapshot("newer"))
    rpc.resolveGet(okSnapshot("older"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("newer"))
  })

  test("without a competing update, the get() result initializes the signal", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc)
    rpc.resolveGet(okSnapshot("only"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("only"))
  })

  test("passes the location ref to get so dispatch resolves the project scope", async () => {
    const location = { directory: "/tmp/opencode/project" as LocationRef["directory"] }
    const calls: Array<{ location?: LocationRef }> = []
    const store = createSnapshotStore(
      {
        get: (_input: unknown, options?: { location?: LocationRef }) => {
          calls.push({ location: options?.location })
          return Promise.resolve(okSnapshot("located"))
        },
        events: { on: () => () => {} },
      },
      { location },
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls).toEqual([{ location }])
    expect(store.snapshot()).toEqual(okSnapshot("located"))
  })

  test("a malformed get result never reaches the signal", async () => {
    const store = createSnapshotStore({
      get: () => Promise.resolve({ kind: "ok" }),
      events: { on: () => () => {} },
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toBeNull()
  })

  test("a malformed event payload is ignored; a later valid event still populates", () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc)
    rpc.emit({ kind: "ok" } as Snapshot)
    expect(store.snapshot()).toBeNull()
    rpc.emit(okSnapshot("good"))
    expect(store.snapshot()).toEqual(okSnapshot("good"))
  })

  test("a malformed event leaves the in-flight get alive to populate", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc)
    rpc.emit({ kind: "ok" } as Snapshot)
    rpc.resolveGet(okSnapshot("from-get"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("from-get"))
  })

  test("a rejected get retries until it resolves, covering the host's lazy-load race", async () => {
    let calls = 0
    const store = createSnapshotStore(
      {
        get: () => {
          calls++
          return calls === 1 ? Promise.reject(new Error("rpc.unavailable")) : Promise.resolve(okSnapshot("late"))
        },
        events: { on: () => () => {} },
      },
      { retryMs: 1 },
    )
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(store.snapshot()).toEqual(okSnapshot("late"))
    expect(calls).toBe(2)
  })

  test("cleanup stops the retry chain", async () => {
    let calls = 0
    const store = createSnapshotStore(
      {
        get: () => {
          calls++
          return Promise.reject(new Error("rpc.unavailable"))
        },
        events: { on: () => () => {} },
      },
      { retryMs: 1 },
    )
    store.unsubscribe()
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(calls).toBe(1)
  })

  test("unsubscribe stops further updates", () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc)
    store.unsubscribe()
    rpc.emit(okSnapshot("after"))
    expect(store.snapshot()).toBeNull()
  })
})

describe("stateLabel", () => {
  test("maps every state to its full label", () => {
    expect([
      stateLabel("drafting"),
      stateLabel("ready-to-apply"),
      stateLabel("proposing"),
      stateLabel("applying"),
      stateLabel("ready-for-verification"),
      stateLabel("verifying"),
      stateLabel("ready-to-archive"),
      stateLabel("archiving"),
      stateLabel("exploring"),
    ]).toEqual([
      "Drafting",
      "Ready to apply",
      "Proposing...",
      "Applying...",
      "Ready to verify",
      "Verifying...",
      "Ready to archive",
      "Archiving...",
      "Exploring...",
    ])
  })
})

describe("progressBar", () => {
  test("rounds fill proportionally to 10 cells", () => {
    expect(progressBar(view({ completedTasks: 2, totalTasks: 7 }))).toBe("▕███░░░░░░░▏ 2/7")
    expect(progressBar(view({ completedTasks: 7, totalTasks: 7, state: "ready-to-archive" }))).toBe("▕██████████▏ 7/7")
    expect(progressBar(view({ completedTasks: 0, totalTasks: 5 }))).toBe("▕░░░░░░░░░░▏ 0/5")
  })

  test("hidden when the proposal has no tasks", () => {
    expect(progressBar(view({ completedTasks: 0, totalTasks: 0 }))).toBeNull()
  })
})

describe("footerParts", () => {
  test("the counter rides only while tasks are in progress (ready-to-apply or applying), omitted at zero total tasks", () => {
    expect(footerParts(view({ state: "ready-to-apply" }))).toEqual({ name: "add-ci", counter: "2/7" })
    expect(footerParts(view({ state: "applying" }))).toEqual({ name: "add-ci", counter: "2/7" })
    expect(footerParts(view({ state: "drafting", completedTasks: 2, totalTasks: 7 }))).toEqual({ name: "add-ci", counter: null })
    expect(footerParts(view({ state: "proposing", completedTasks: 2, totalTasks: 7 }))).toEqual({ name: "add-ci", counter: null })
    expect(footerParts(view({ state: "exploring", completedTasks: 2, totalTasks: 7 }))).toEqual({ name: "add-ci", counter: null })
    expect(footerParts(view({ state: "ready-for-verification", completedTasks: 7, totalTasks: 7 }))).toEqual({
      name: "add-ci",
      counter: null,
    })
    expect(footerParts(view({ state: "verifying", completedTasks: 7, totalTasks: 7 }))).toEqual({ name: "add-ci", counter: null })
    expect(footerParts(view({ state: "ready-to-archive", completedTasks: 2, totalTasks: 7 }))).toEqual({
      name: "add-ci",
      counter: null,
    })
    expect(footerParts(view({ state: "archiving", completedTasks: 7, totalTasks: 7 }))).toEqual({ name: "add-ci", counter: null })
    expect(footerParts(view({ state: "ready-to-apply", completedTasks: 0, totalTasks: 0 }))).toEqual({
      name: "add-ci",
      counter: null,
    })
  })

  test("a message of exactly FOOTER_MAX_WIDTH columns is left alone; one more truncates the name only", () => {
    // `2/7` plus its separating space is 4 columns, so a 36-column name lands the message on exactly 40.
    expect(footerParts(view({ name: "x".repeat(36) })).name).toBe("x".repeat(36))
    expect(footerParts(view({ name: "x".repeat(37) })).name).toBe(`${"x".repeat(35)}…`)
  })

  test("without a counter the name gets the whole budget", () => {
    expect(footerParts(view({ name: "x".repeat(40), state: "proposing", completedTasks: 0, totalTasks: 0 })).name).toBe(
      "x".repeat(40),
    )
    expect(footerParts(view({ name: "x".repeat(41), state: "proposing", completedTasks: 0, totalTasks: 0 })).name).toBe(
      `${"x".repeat(39)}…`,
    )
  })

  test("astral-plane names never get a surrogate pair split by the cut", () => {
    expect(footerParts(view({ name: "𝕏".repeat(37) })).name).toBe(`${"𝕏".repeat(35)}…`)
  })
})

describe("truncateName", () => {
  test("within the budget the name is untouched; one past it gets a trailing ellipsis", () => {
    expect(truncateName("x".repeat(33), 33)).toBe("x".repeat(33))
    expect(truncateName("x".repeat(34), 33)).toBe(`${"x".repeat(32)}…`)
    expect(truncateName("x", 33)).toBe("x")
  })
})

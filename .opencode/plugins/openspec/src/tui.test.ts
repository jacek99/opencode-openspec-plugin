import { describe, expect, test } from "bun:test"
import type { LocationRef } from "@opencode/client"
import { collapsedSummary, createSnapshotStore, progressBar, stateLabel } from "./tui.tsx"
import type { ProposalView, Snapshot } from "./state.ts"

const view = (overrides: Partial<ProposalView>): ProposalView => ({
  name: "add-ci",
  lastModified: "2026-12-14T00:00:00.000Z",
  state: "apply",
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
  test("maps every ladder state to its full label", () => {
    expect([
      stateLabel("explore"),
      stateLabel("propose"),
      stateLabel("apply"),
      stateLabel("ready-to-archive"),
    ]).toEqual(["Explore", "Propose", "Apply", "Ready to archive"])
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

describe("collapsedSummary", () => {
  test("newest proposal with its task count", () => {
    expect(collapsedSummary([view({ name: "add-ci", mostCurrent: true })])).toBe("OpenSpec ▸ add-ci 2/7")
  })

  test("omits the count when the newest proposal has no tasks", () => {
    expect(collapsedSummary([view({ completedTasks: 0, totalTasks: 0 })])).toBe("OpenSpec ▸ add-ci")
  })

  test("nothing to summarize with zero active proposals", () => {
    expect(collapsedSummary([])).toBeNull()
  })
})

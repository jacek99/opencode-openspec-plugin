import { describe, expect, test } from "bun:test"
import type { LocationRef } from "@opencode/client"
import TuiPlugin, { closingLabel, createPanelLauncher, createSnapshotStore, createWorktrunkRemoval, footerParts, progressBar, spinnerChar, stateLabel, truncateName, type RemovalActivity } from "./tui.tsx"
import type { ProposalView, Snapshot } from "./state.ts"
import type { LauncherPromptInput, ModelCommit, ReadyAction } from "./launcher.ts"
import type { RemovalResult } from "./worktrunk.ts"

type Context = Parameters<typeof TuiPlugin.setup>[0]

const view = (overrides: Partial<ProposalView>): ProposalView => ({
  name: "add-ci",
  lastModified: "2026-12-14T00:00:00.000Z",
  state: "ready-to-apply",
  completedTasks: 2,
  totalTasks: 7,
  mostCurrent: false,
  ...overrides,
})

const okSnapshot = (name: string, directory: string = "/tmp/opencode/project"): Snapshot => ({
  kind: "ok",
  directory,
  proposals: [view({ name, mostCurrent: true })],
})

describe("createSnapshotStore", () => {
  const ownLocation = { directory: "/tmp/opencode/project" as LocationRef["directory"] }
  const foreignLocation = { directory: "/tmp/opencode/other" as LocationRef["directory"] }

  function fakeRpc() {
    const handlers: Array<(event: { data: Record<string, unknown>; location?: LocationRef }) => void> = []
    let pending: { resolve: (value: unknown) => void; reject: (reason?: unknown) => void } | null = null
    return {
      get: () =>
        new Promise<unknown>((resolve, reject) => {
          pending = { resolve, reject }
        }),
      resolveGet: (value: unknown) => {
        const current = pending
        pending = null
        current?.resolve(value)
      },
      rejectGet: (reason: unknown) => {
        const current = pending
        pending = null
        current?.reject(reason)
      },
      emit: (snapshot: Snapshot, location?: LocationRef) => {
        for (const handler of handlers) handler({ data: { snapshot }, location })
      },
      emitToast: (folder: string, location?: LocationRef) => {
        for (const handler of handlers) handler({ data: { folder }, location })
      },
      events: {
        on: (
          _name: "updated" | "worktrunk-toast",
          handler: (event: { data: Record<string, unknown>; location?: LocationRef }) => void,
        ) => {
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
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    rpc.emit(okSnapshot("newer"), ownLocation)
    rpc.resolveGet(okSnapshot("older"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("newer"))
  })
  describe("worktrunk toast", () => {
    test("a toast event on the store's own location reaches the callback", () => {
      const rpc = fakeRpc()
      const folders: string[] = []
      createSnapshotStore(rpc, { getLocation: () => ownLocation, onWorktrunkToast: (folder) => folders.push(folder) })
      rpc.emitToast("x-1", ownLocation)
      expect(folders).toEqual(["x-1"])
    })
    test("a toast event from another directory is ignored", () => {
      const rpc = fakeRpc()
      const folders: string[] = []
      createSnapshotStore(rpc, { getLocation: () => ownLocation, onWorktrunkToast: (folder) => folders.push(folder) })
      rpc.emitToast("foreign", foreignLocation)
      expect(folders).toEqual([])
    })
    test("a toast event without a folder payload is ignored", () => {
      const rpc = fakeRpc()
      const folders: string[] = []
      createSnapshotStore(rpc, { getLocation: () => ownLocation, onWorktrunkToast: (folder) => folders.push(folder) })
      rpc.emit(okSnapshot("unrelated"), ownLocation)
      expect(folders).toEqual([])
    })
  })
  test("an event from the store's own directory is applied", () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    rpc.emit(okSnapshot("own"), ownLocation)
    expect(store.snapshot()).toEqual(okSnapshot("own"))
  })
  test("an event from another directory is ignored while get() is pending", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    rpc.emit(okSnapshot("foreign"), foreignLocation)
    rpc.resolveGet(okSnapshot("own"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("own"))
  })
  test("an event without a location is ignored", () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    rpc.emit(okSnapshot("unknown"))
    expect(store.snapshot()).toBeNull()
  })
  test("a store without a location ignores events that carry a location", () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc)
    rpc.emit(okSnapshot("located"), ownLocation)
    expect(store.snapshot()).toBeNull()
  })

  test("a location change re-binds the store: the next event for the new directory applies", () => {
    const rpc = fakeRpc()
    let current = ownLocation
    const store = createSnapshotStore(rpc, { getLocation: () => current })
    rpc.emit(okSnapshot("pre-move"), ownLocation)
    expect(store.snapshot()).toEqual(okSnapshot("pre-move"))
    current = { directory: "/tmp/opencode/project.worktree" as LocationRef["directory"] }
    const moved = { ...okSnapshot("post-move", "/tmp/opencode/project.worktree"), worktrunk: "tier-2" as const }
    rpc.emit(moved, current)
    expect(store.snapshot()).toEqual(moved)
    rpc.emit(okSnapshot("foreign"), foreignLocation)
    rpc.emit(okSnapshot("unlocated"))
    expect(store.snapshot()).toEqual(moved)
  })

  test("get() dispatches to the current directory after the location changes", async () => {
    let current = ownLocation
    const seen: Array<LocationRef | undefined> = []
    const moved = { ...okSnapshot("moved", "/tmp/opencode/project.worktree"), worktrunk: "tier-2" as const }
    let gate = false
    const store = createSnapshotStore(
      {
        get: (_input: unknown, options?: { location?: LocationRef }) => {
          seen.push(options?.location)
          return gate ? Promise.resolve(moved) : Promise.reject(new Error("rpc.unavailable"))
        },
        events: { on: () => () => {} },
      },
      { getLocation: () => current, retryMs: 1 },
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(seen[0]).toEqual(ownLocation)
    current = { directory: "/tmp/opencode/project.worktree" as LocationRef["directory"] }
    gate = true
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(seen[seen.length - 1]).toEqual(current)
    expect(store.snapshot()).toEqual(moved)
  })

  test("refresh() re-fetches the current location after a move back home cleared no event", async () => {
    const rpc = fakeRpc()
    let current = { directory: "/tmp/opencode/project.feature-x" as LocationRef["directory"] }
    const store = createSnapshotStore(rpc, { getLocation: () => current })
    // The worktree's snapshot legitimately opened the gate; its event superseded the initial get.
    const worktreeSnapshot = { ...okSnapshot("feature-x", "/tmp/opencode/project.feature-x"), worktrunk: "tier-2" as const, worktrunkRemove: true as const }
    rpc.emit(worktreeSnapshot, current)
    expect(store.snapshot()).toEqual(worktreeSnapshot)
    // Session moved home: the post-removal event comes from the OLD location's instance
    // (rejected below), and the stable home snapshot emits nothing — only a fresh get
    // can clear the label.
    current = ownLocation
    rpc.emit({ ...okSnapshot("worktree-gone", "/tmp/opencode/project.feature-x"), worktrunk: "tier-2" as const, worktrunkRemove: true as const }, { directory: "/tmp/opencode/project.feature-x" as LocationRef["directory"] })
    expect(store.snapshot()).toEqual(worktreeSnapshot)
    store.refresh()
    rpc.resolveGet(okSnapshot("home"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("home"))
  })

  test("a get dispatched before a refresh cannot apply its result afterwards", async () => {
    const resolvers: Array<(value: unknown) => void> = []
    let current: LocationRef | undefined = ownLocation
    const store = createSnapshotStore(
      {
        get: () => new Promise<unknown>((resolve) => resolvers.push(resolve)),
        events: { on: () => () => {} },
      },
      { getLocation: () => current },
    )
    // Move first: with an applicable same-directory get in flight, refresh() skips.
    current = { directory: "/tmp/opencode/project.feature-x" as LocationRef["directory"] }
    store.refresh()
    expect(resolvers.length).toBe(2)
    resolvers[0]!(okSnapshot("stale"))
    resolvers[1]!(okSnapshot("fresh", "/tmp/opencode/project.feature-x"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("fresh", "/tmp/opencode/project.feature-x"))
  })

  test("refresh() while a same-directory get is in flight dispatches no duplicate get", async () => {
    const resolvers: Array<(value: unknown) => void> = []
    const store = createSnapshotStore(
      {
        get: () => new Promise<unknown>((resolve) => resolvers.push(resolve)),
        events: { on: () => () => {} },
      },
      { getLocation: () => ownLocation },
    )
    // First sidebar mount: the setup get is already on its way and will apply.
    store.refresh()
    expect(resolvers.length).toBe(1)
    resolvers[0]!(okSnapshot("home"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("home"))
    // Once it settled, the next re-mount fetches again.
    store.refresh()
    expect(resolvers.length).toBe(2)
  })

  test("refresh() after unsubscribe dispatches no further get", () => {
    let getCalls = 0
    const store = createSnapshotStore(
      {
        get: () => {
          getCalls++
          return Promise.reject(new Error("rpc.unavailable"))
        },
        events: { on: () => () => {} },
      },
      { getLocation: () => ownLocation },
    )
    store.unsubscribe()
    const afterUnsubscribe = getCalls
    store.refresh()
    expect(getCalls).toBe(afterUnsubscribe)
  })

  test("without a competing update, the get() result initializes the signal", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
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
      { getLocation: () => location },
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls).toEqual([{ location }])
    expect(store.snapshot()).toEqual(okSnapshot("located"))
  })

  test("a malformed get result never reaches the signal and is retried", async () => {
    const values = [{ kind: "ok" }, okSnapshot("good")]
    let calls = 0
    const store = createSnapshotStore(
      {
        get: () => {
          const value = values[Math.min(calls, values.length - 1)]
          calls++
          return Promise.resolve(value)
        },
        events: { on: () => () => {} },
      },
      { getLocation: () => ownLocation, retryMs: 1 },
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(calls).toBe(2)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("good"))
  })

  test("a get result from another directory is discarded and retried", async () => {
    const resolvers: Array<(value: unknown) => void> = []
    let current: LocationRef = { directory: "/tmp/opencode/project.worktree" as LocationRef["directory"] }
    const store = createSnapshotStore(
      {
        get: () => new Promise<unknown>((resolve) => resolvers.push(resolve)),
        events: { on: () => () => {} },
      },
      { getLocation: () => current, retryMs: 1 },
    )
    resolvers[0]!(okSnapshot("stale-home"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(resolvers.length).toBe(2)
    resolvers[1]!(okSnapshot("moved-in", "/tmp/opencode/project.worktree"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("moved-in", "/tmp/opencode/project.worktree"))
  })

  test("a matching updated event ends the retry cycle after a discarded get, and a later mismatched get does not replace it", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation, retryMs: 1 })
    rpc.resolveGet(okSnapshot("other-project", "/tmp/opencode/other"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toBeNull()
    rpc.emit(okSnapshot("from-event"), ownLocation)
    expect(store.snapshot()).toEqual(okSnapshot("from-event"))
    // A sidebar re-mount refreshes: a mismatched get must not replace the event's data.
    store.refresh()
    rpc.resolveGet(okSnapshot("other-project", "/tmp/opencode/other"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("from-event"))
    store.unsubscribe()
  })

  test("a get resolving while the panel's directory is unknown applies as before", async () => {
    const rpc = fakeRpc()
    let current: LocationRef | undefined
    const store = createSnapshotStore(rpc, { getLocation: () => current })
    rpc.resolveGet(okSnapshot("located"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("located"))
    store.unsubscribe()
  })

  test("a snapshot without provenance applies; the panel cannot compare it", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    const legacy: Snapshot = { kind: "ok", proposals: [view({ name: "legacy", mostCurrent: true })] }
    rpc.resolveGet(legacy)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(legacy)
    store.unsubscribe()
  })

  test("a malformed event payload is ignored; a later valid event still populates", () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    rpc.emit({ kind: "ok" } as Snapshot, ownLocation)
    expect(store.snapshot()).toBeNull()
    rpc.emit(okSnapshot("good"), ownLocation)
    expect(store.snapshot()).toEqual(okSnapshot("good"))
  })

  test("a malformed event leaves the in-flight get alive to populate", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    rpc.emit({ kind: "ok" } as Snapshot, ownLocation)
    rpc.resolveGet(okSnapshot("from-get"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("from-get"))
  })

  test("a foreign event during retry backoff leaves the retry alive", async () => {
    const rpc = fakeRpc()
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation, retryMs: 1 })
    rpc.rejectGet(new Error("rpc.unavailable"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    rpc.emit(okSnapshot("foreign"), foreignLocation)
    await new Promise((resolve) => setTimeout(resolve, 10))
    rpc.resolveGet(okSnapshot("late"))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.snapshot()).toEqual(okSnapshot("late"))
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
      { getLocation: () => ownLocation, retryMs: 1 },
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
    const store = createSnapshotStore(rpc, { getLocation: () => ownLocation })
    store.unsubscribe()
    rpc.emit(okSnapshot("after"), ownLocation)
    expect(store.snapshot()).toBeNull()
  })
})

describe("removal animation labels", () => {
  test("cycles all ten braille frames and wraps", () => {
    const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
    expect(frames.map((_, frame) => spinnerChar(frame))).toEqual(frames)
    expect(spinnerChar(10)).toBe(frames[0])
    expect(spinnerChar(17)).toBe(frames[7])
  })

  test("cycles the closing dots from one through four", () => {
    expect([0, 1, 2, 3, 4, 5].map(closingLabel)).toEqual([
      "Closing session.",
      "Closing session..",
      "Closing session...",
      "Closing session....",
      "Closing session.",
      "Closing session..",
    ])
  })
})

describe("createWorktrunkRemoval", () => {
// The ordered call log is exhaustive: any session-removal call would show up here,
// and no session API is a dependency at all — the moved session's history is
// preserved by construction.
function fakeActivities(initial: Record<string, RemovalActivity> = {}) {
const activities = { ...initial }
const changes: string[] = []
return {
activities,
changes,
getActivity: (sessionID: string) => activities[sessionID],
setActivity: (sessionID: string, activity: RemovalActivity | undefined) => {
changes.push(activity === undefined ? `${sessionID}:clear` : `${sessionID}:${activity.phase}`)
if (activity === undefined) delete activities[sessionID]
else activities[sessionID] = activity
},
}
}

function fakeDeps(
removeWorktrunk: () => Promise<RemovalResult>,
closeReturns = true,
sessionID = "ses_1",
activityStore = fakeActivities(),
) {
const calls: string[] = []
const onRemove = createWorktrunkRemoval({
sessionID,
getActivity: activityStore.getActivity,
setActivity: activityStore.setActivity,
removeWorktrunk,
toast: (message) => calls.push(`toast:${message}`),
closeTab: () => {
calls.push("close")
return closeReturns
},
navigateHome: (directory) => calls.push(`home:${directory}`),
closeDelayMs: 5,
})
return { onRemove, calls, activities: activityStore.activities, activityChanges: activityStore.changes }
}
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

test("success animates, toasts, waits, closes the tab, and lands on home", async () => {
const { onRemove, calls, activities, activityChanges } = fakeDeps(() =>
Promise.resolve({ ok: true, message: "Removed worktree repo.x", pull: { status: "pulled" }, home: "/repo" }),
)
onRemove()
expect(activities.ses_1).toEqual({ phase: "in-flight" })
await tick()
expect(calls).toEqual(["toast:Removed worktree repo.x"])
expect(activities.ses_1).toEqual({ phase: "closing" })
await tick(10)
expect(calls).toEqual(["toast:Removed worktree repo.x", "close", "home:/repo"])
expect(activities.ses_1).toBeUndefined()
expect(activityChanges).toEqual(["ses_1:in-flight", "ses_1:closing", "ses_1:clear"])
})

test("a skipped pull runs the closing sequence and home navigation even when close returns false", async () => {
const { onRemove, calls } = fakeDeps(
() => Promise.resolve({ ok: true, message: "Removed worktree repo.x", pull: { status: "skipped" }, home: "/repo" }),
false,
)
onRemove()
await tick(10)
expect(calls).toEqual(["toast:Removed worktree repo.x", "close", "home:/repo"])
})

test("a legacy success without a pull outcome still closes", async () => {
const { onRemove, calls } = fakeDeps(() => Promise.resolve({ ok: true, message: "Removed worktree repo.x", home: "/repo" }))
onRemove()
await tick(10)
expect(calls).toEqual(["toast:Removed worktree repo.x", "close", "home:/repo"])
})

test("a refused removal only toasts, clears activity, and keeps the view", async () => {
const { onRemove, calls, activities } = fakeDeps(() => Promise.resolve({ ok: false, message: "wt remove refused: dirty" }))
onRemove()
await tick(10)
expect(calls).toEqual(["toast:wt remove refused: dirty"])
expect(activities.ses_1).toBeUndefined()
})

test("an RPC rejection only toasts the failure and clears activity", async () => {
const { onRemove, calls, activities } = fakeDeps(() => Promise.reject(new Error("boom")))
onRemove()
await tick(10)
expect(calls).toEqual(["toast:Worktree removal failed: boom"])
expect(activities.ses_1).toBeUndefined()
})

test("a failed pull holds the exact error row and never closes", async () => {
const { onRemove, calls, activities } = fakeDeps(() =>
Promise.resolve({
ok: true,
message: "Removed worktree repo.x",
pull: { status: "failed", error: "git pull failed: fast-forward refused" },
home: "/repo",
}),
)
onRemove()
await tick(10)
expect(calls).toEqual(["toast:Removed worktree repo.x"])
expect(activities.ses_1).toEqual({ phase: "failed", error: "git pull failed: fast-forward refused" })
})

test("repeat clicks while in flight send only one removal request", async () => {
let requests = 0
let resolveRemoval: (result: RemovalResult) => void = () => {}
const pending = new Promise<RemovalResult>((resolve) => {
resolveRemoval = resolve
})
const { onRemove, activities } = fakeDeps(() => {
requests += 1
return pending
})
onRemove()
onRemove()
expect(requests).toBe(1)
expect(activities.ses_1).toEqual({ phase: "in-flight" })
resolveRemoval({ ok: true, message: "done", pull: { status: "skipped" }, home: "/repo" })
await tick(10)
})

test("closing one session preserves another session's activity", async () => {
const store = fakeActivities({ ses_other: { phase: "failed", error: "keep this" } })
const { onRemove, activities } = fakeDeps(
() => Promise.resolve({ ok: true, message: "done", pull: { status: "pulled" }, home: "/repo" }),
true,
"ses_1",
store,
)
onRemove()
await tick(10)
expect(activities.ses_1).toBeUndefined()
expect(activities.ses_other).toEqual({ phase: "failed", error: "keep this" })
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

const fakeHost = () => {
  const prompts: LauncherPromptInput[] = []
  const commits: ModelCommit[] = []
  const toasts: { message: string; duration?: number }[] = []
  const context = {
    client: {
      session: {
        prompt: (input: LauncherPromptInput) => {
          prompts.push(input)
          return Promise.resolve({})
        },
        switchModel: (input: ModelCommit) => {
          commits.push(input)
          return Promise.resolve()
        },
      },
    },
    data: { session: { status: () => "idle" as const } },
    ui: {
      model: { current: () => ({ providerID: "anthropic", modelID: "claude-haiku", variant: "fast" }) },
      toast: { show: (options: { message: string; duration?: number }) => { toasts.push(options) } },
    },
  } as unknown as Context
  return { context, prompts, commits, toasts }
}

describe("panel launcher wiring", () => {
  const APPLY: ReadyAction = { verb: "apply", skillId: "openspec-apply-change" }

  test("a click commits the prompt's model, then sends the turn", async () => {
    const { context, prompts, commits } = fakeHost()
    const launcher = createPanelLauncher(context, "ses-1")
    launcher(APPLY, "add-ci")
    expect(commits).toEqual([
      { sessionID: "ses-1", model: { id: "claude-haiku", providerID: "anthropic", variant: "fast" } },
    ])
    expect(prompts).toEqual([])
    await Bun.sleep(0)
    expect(prompts).toEqual([
      { sessionID: "ses-1", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] },
    ])
  })

  test("a host without the model selection starts no turn and points at /update", async () => {
    const { context, prompts, commits, toasts } = fakeHost()
    const stripped = { ...context, ui: { toast: context.ui.toast } } as unknown as Context
    const launcher = createPanelLauncher(stripped, "ses-1")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(commits).toEqual([])
    expect(toasts).toHaveLength(1)
    expect(toasts[0].message).toContain("/update")
  })

  test("a host without the model commit starts no turn and points at /update", async () => {
    const { context, prompts, commits, toasts } = fakeHost()
    const stripped = {
      ...context,
      client: { session: { prompt: context.client.session.prompt } },
    } as unknown as Context
    const launcher = createPanelLauncher(stripped, "ses-1")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(commits).toEqual([])
    expect(toasts).toHaveLength(1)
    expect(toasts[0].message).toContain("/update")
  })
})

import { describe, expect, test } from "bun:test"
import { deriveState } from "./state.ts"
import type { ProposalView, Snapshot } from "./state.ts"
import { openspecRunner } from "./runner.ts"
import type { ArtifactStatus, FetchResult, Proposal } from "./runner.ts"
import type { Exec } from "./cli.ts"

const proposal = (overrides: Partial<Proposal> = {}): Proposal => ({
  name: "add-rate-limit",
  lastModified: "2026-12-12T15:30:00.000Z",
  completedTasks: 2,
  totalTasks: 4,
  taskStatus: "in-progress",
  artifacts: [],
  ...overrides,
})

const artifacts = (...entries: [string, ArtifactStatus][]): Proposal["artifacts"] =>
  entries.map(([id, status]) => ({ id, status }))

const fetchOk = (...proposals: Proposal[]): FetchResult => ({ kind: "ok", proposals })

const okViews = (snapshot: Snapshot): ProposalView[] => {
  if (snapshot.kind !== "ok") throw new Error(`expected ok snapshot, got ${snapshot.kind}`)
  return snapshot.proposals
}

describe("deriveState", () => {
  test("derives the full view model: ladder, most-current head only, counts verbatim", () => {
    const result = deriveState(
      fetchOk(
        proposal({ taskStatus: "complete" }),
        proposal({
          name: "beta",
          lastModified: "2026-12-11T09:00:00.000Z",
          completedTasks: 1,
          totalTasks: 9,
          taskStatus: "in-progress",
          artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "ready"]),
        }),
      ),
    )
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "add-rate-limit",
          lastModified: "2026-12-12T15:30:00.000Z",
          state: "ready-to-archive",
          completedTasks: 2,
          totalTasks: 4,
          mostCurrent: true,
        },
        {
          name: "beta",
          lastModified: "2026-12-11T09:00:00.000Z",
          state: "apply",
          completedTasks: 1,
          totalTasks: 9,
          mostCurrent: false,
        },
      ],
    })
  })

  test("complete tasks are ready-to-archive regardless of artifact statuses", () => {
    const done = proposal({ taskStatus: "complete", artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "blocked"]) })
    const bare = proposal({ name: "bare", taskStatus: "complete", artifacts: [] })
    expect(okViews(deriveState(fetchOk(done, bare))).map((view) => view.state)).toEqual(["ready-to-archive", "ready-to-archive"])
  })

  test("a mark overrides the state ladder for its change", () => {
    const result = deriveState(fetchOk(proposal({ taskStatus: "complete" })), new Set(["add-rate-limit"]))
    expect(okViews(result)[0].state).toBe("archiving")
  })

  test("fallback marks cover every ready-to-archive row and leave other states alone", () => {
    const result = deriveState(
      fetchOk(
        proposal({ taskStatus: "complete" }),
        proposal({ name: "beta", taskStatus: "complete" }),
        proposal({ name: "wip", taskStatus: "in-progress" }),
      ),
      new Set(["add-rate-limit", "beta"]),
    )
    expect(okViews(result).map((view) => view.state)).toEqual(["archiving", "archiving", "apply"])
  })

  test("a live heartbeat mark upgrades in-progress apply to applying", () => {
  const result = deriveState(fetchOk(proposal()), new Set(), new Set(["add-rate-limit"]))
  expect(okViews(result)[0].state).toBe("applying")
})

test("a heartbeat mark never upgrades completed tasks", () => {
  const result = deriveState(fetchOk(proposal({ taskStatus: "complete" })), new Set(), new Set(["add-rate-limit"]))
  expect(okViews(result)[0].state).toBe("ready-to-archive")
})

test("an archive mark outranks a live heartbeat", () => {
  const result = deriveState(fetchOk(proposal()), new Set(["add-rate-limit"]), new Set(["add-rate-limit"]))
  expect(okViews(result)[0].state).toBe("archiving")
})

test("a mark for a change absent from the fetch adds no row", () => {
    const result = deriveState(fetchOk(proposal()), new Set(["ghost-change"]))
    expect(okViews(result)).toHaveLength(1)
    expect(okViews(result)[0].name).toBe("add-rate-limit")
  })

  test("error snapshots ignore marks entirely", () => {
    const marks = new Set(["add-rate-limit"])
    expect(deriveState({ kind: "no-root" }, marks)).toEqual({ kind: "no-root" })
    expect(deriveState({ kind: "cli-unavailable" }, marks)).toEqual({ kind: "cli-unavailable" })
  })

  test("in-progress tasks win over incomplete artifacts → apply (MVP edge 2)", () => {
    const checked = proposal({
      taskStatus: "in-progress",
      artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "ready"]),
    })
    expect(okViews(deriveState(fetchOk(checked)))[0].state).toBe("apply")
  })

  test("zero-checkbox tasks with core artifacts done → propose (MVP edge 1)", () => {
    const bare = proposal({
      name: "bare-minimum",
      taskStatus: "no-tasks",
      completedTasks: 0,
      totalTasks: 0,
      artifacts: artifacts(["proposal", "done"], ["specs", "done"], ["tasks", "done"], ["design", "ready"]),
    })
    expect(okViews(deriveState(fetchOk(bare)))[0].state).toBe("propose")
  })

  test("no tasks with partially ready core artifacts → explore (MVP edge 3)", () => {
    const partial = proposal({
      taskStatus: "no-tasks",
      artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "done"]),
    })
    expect(okViews(deriveState(fetchOk(partial)))[0].state).toBe("explore")
  })

  test("the design artifact never affects the state", () => {
    const coreDone = artifacts(["proposal", "done"], ["specs", "done"], ["tasks", "done"])
    expect(okViews(deriveState(fetchOk(proposal({ taskStatus: "no-tasks", artifacts: [...coreDone, { id: "design", status: "blocked" }] }))))[0].state).toBe("propose")
    expect(okViews(deriveState(fetchOk(proposal({ taskStatus: "no-tasks", artifacts: [{ id: "design", status: "done" }] }))))[0].state).toBe("explore")
  })

  test("a change missing from the status envelope has no artifacts and reads explore", () => {
    expect(okViews(deriveState(fetchOk(proposal({ taskStatus: "no-tasks", artifacts: [] }))))[0].state).toBe("explore")
  })

  test("carries counts and lastModified verbatim", () => {
    const result = deriveState(
      fetchOk(proposal({ completedTasks: 3, totalTasks: 7, lastModified: "2021-01-01T00:00:00.000Z", taskStatus: "in-progress" })),
    )
    expect(okViews(result)[0]).toEqual({
      name: "add-rate-limit",
      lastModified: "2021-01-01T00:00:00.000Z",
      state: "apply",
      completedTasks: 3,
      totalTasks: 7,
      mostCurrent: true,
    })
  })

  test("an empty fetch is a valid snapshot flagging nothing", () => {
    expect(deriveState(fetchOk())).toEqual({ kind: "ok", proposals: [] })
  })

  test("error fetches pass through as the snapshot", () => {
    expect(deriveState({ kind: "no-root" })).toEqual({ kind: "no-root" })
    expect(deriveState({ kind: "cli-unavailable" })).toEqual({ kind: "cli-unavailable" })
  })
})

// Pipeline rows: real research-doc payloads through openspecRunner, then deriveState — proving the
// 1.x and 2.x envelope spellings produce the same derivation (design risk: nothing to gate).

const stubCli = (list: string, status: string, listExit = 0): Exec => async (args) =>
  args[0] === "list" ? { stdout: list, exitCode: listExit } : { stdout: status, exitCode: 0 }

// 1.17.0 payloads quoted verbatim from research/openspec-cli-1.17.0-contracts.md, as in runner.test.ts.
const LIST_1_17 = JSON.stringify({
  changes: [
    { name: "bare-minimum", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-14T01:19:08.323Z", status: "no-tasks" },
    { name: "add-rate-limit", completedTasks: 2, totalTasks: 4, lastModified: "2026-12-14T01:19:08.321Z", status: "in-progress" },
  ],
  root: { path: "/tmp/opencode/openspec-1x/scratch", source: "nearest" },
})
const STATUS_1_17 = JSON.stringify({
  changes: [
    {
      changeName: "bare-minimum",
      artifacts: [
        { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
        { id: "specs", outputPath: "specs/**/*.md", status: "ready", requires: ["proposal"] },
        { id: "design", outputPath: "design.md", status: "ready", requires: ["proposal"] },
        { id: "tasks", outputPath: "tasks.md", status: "blocked", requires: ["specs", "design"], missingDeps: ["specs", "design"] },
      ],
      isPlanningComplete: false,
      isComplete: false,
      applyRequires: ["tasks"],
      nextSteps: ['Run openspec instructions specs --change "bare-minimum" --json before writing that artifact.'],
    },
  ],
  root: { path: "/tmp/opencode/openspec-1x/scratch", source: "nearest" },
})

// 2.0.0 payloads quoted verbatim from research/openspec-cli-2.0.0-contracts.md, as in runner.test.ts.
const LIST_2_0 = JSON.stringify({
  changes: [
    { name: "add-search", completedTasks: 1, totalTasks: 1, lastModified: "2026-12-13T21:55:01.943Z", status: "complete" },
  ],
  root: { path: "/tmp/openspec-scratch", source: "nearest" },
})
const STATUS_2_0 = JSON.stringify({
  changes: [
    {
      changeName: "bare-minimum",
      artifacts: [
        { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
        { id: "specs", outputPath: "specs/**/*.md", status: "ready", requires: ["proposal"] },
        { id: "design", outputPath: "design.md", status: "ready", requires: ["proposal"] },
        { id: "tasks", outputPath: "tasks.md", status: "blocked", requires: ["specs", "design"] },
      ],
      isPlanningComplete: false,
      isComplete: false,
      applyRequires: ["tasks"],
      nextSteps: ['Run openspec instructions specs --change "bare-minimum" --json before writing that artifact.'],
    },
  ],
  root: { path: "/tmp/openspec-scratch", source: "nearest" },
})

describe("deriveState over the runner", () => {
  test("1.17.0 payloads derive through the join", async () => {
    const result = deriveState(await openspecRunner({ exec: stubCli(LIST_1_17, STATUS_1_17) }))
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "bare-minimum",
          lastModified: "2026-12-14T01:19:08.323Z",
          state: "explore",
          completedTasks: 0,
          totalTasks: 0,
          mostCurrent: true,
        },
        {
          name: "add-rate-limit",
          lastModified: "2026-12-14T01:19:08.321Z",
          state: "apply",
          completedTasks: 2,
          totalTasks: 4,
          mostCurrent: false,
        },
      ],
    })
  })

  test("2.0.0 payloads derive through the join", async () => {
    const result = deriveState(await openspecRunner({ exec: stubCli(LIST_2_0, STATUS_2_0) }))
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "add-search",
          lastModified: "2026-12-13T21:55:01.943Z",
          state: "ready-to-archive",
          completedTasks: 1,
          totalTasks: 1,
          mostCurrent: true,
        },
      ],
    })
  })
})

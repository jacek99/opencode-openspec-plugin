import { describe, expect, test } from "bun:test"
import { deriveState, isSnapshot } from "./state.ts"
import type { LiveMark, ProposalView, Snapshot } from "./state.ts"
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

const mark = (name: string, phase: LiveMark["phase"], at = 0): LiveMark => ({ name, phase, at })

const fourDocs = artifacts(["proposal", "done"], ["design", "done"], ["specs", "done"], ["tasks", "done"])

describe("deriveState durable ladder", () => {
  test("complete tasks are ready-to-archive regardless of artifact statuses", () => {
    const done = proposal({
      taskStatus: "complete",
      artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "blocked"]),
    })
    const bare = proposal({ name: "bare", taskStatus: "complete", artifacts: [] })
    expect(okViews(deriveState(fetchOk(done, bare), "/proj")).map((view) => view.state)).toEqual([
      "ready-to-archive",
      "ready-to-archive",
    ])
  })

  test("in-progress tasks are ready-to-apply even with incomplete artifacts", () => {
    const checked = proposal({
      taskStatus: "in-progress",
      artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "ready"]),
    })
    expect(okViews(deriveState(fetchOk(checked), "/proj"))[0]!.state).toBe("ready-to-apply")
  })

  test("zero-checkbox tasks with all four documents done are ready-to-apply", () => {
    const four = proposal({
      name: "four-docs",
      taskStatus: "no-tasks",
      completedTasks: 0,
      totalTasks: 0,
      artifacts: fourDocs,
    })
    expect(okViews(deriveState(fetchOk(four), "/proj"))[0]!.state).toBe("ready-to-apply")
  })

  test("a skipped artifact counts as satisfied for the planning gate", () => {
    const skipSpecs = proposal({
      name: "skip-specs-change",
      taskStatus: "no-tasks",
      completedTasks: 0,
      totalTasks: 0,
      artifacts: artifacts(["proposal", "done"], ["design", "done"], ["specs", "skipped"], ["tasks", "done"]),
    })
    expect(okViews(deriveState(fetchOk(skipSpecs), "/proj"))[0]!.state).toBe("ready-to-apply")
  })

  test("a pending or missing design document pins the change at drafting", () => {
    const pending = proposal({
      taskStatus: "no-tasks",
      artifacts: artifacts(["proposal", "done"], ["specs", "done"], ["tasks", "done"], ["design", "ready"]),
    })
    const absent = proposal({
      name: "absent-design",
      taskStatus: "no-tasks",
      artifacts: artifacts(["proposal", "done"], ["specs", "done"], ["tasks", "done"]),
    })
    expect(okViews(deriveState(fetchOk(pending, absent), "/proj")).map((view) => view.state)).toEqual(["drafting", "drafting"])
  })

  test("no tasks with scattered artifacts drafts; a status-less envelope drafts too", () => {
    const partial = proposal({
      taskStatus: "no-tasks",
      artifacts: artifacts(["proposal", "done"], ["specs", "ready"], ["tasks", "done"]),
    })
    expect(okViews(deriveState(fetchOk(partial), "/proj"))[0]!.state).toBe("drafting")
    expect(okViews(deriveState(fetchOk(proposal({ taskStatus: "no-tasks", artifacts: [] })), "/proj"))[0]!.state).toBe("drafting")
  })

  test("carries counts and lastModified verbatim", () => {
    const result = deriveState(fetchOk(proposal({ completedTasks: 3, totalTasks: 7, lastModified: "2021-01-01T00:00:00.000Z" })), "/proj")
    expect(okViews(result)[0]).toEqual({
      name: "add-rate-limit",
      lastModified: "2021-01-01T00:00:00.000Z",
      state: "ready-to-apply",
      completedTasks: 3,
      totalTasks: 7,
      mostCurrent: true,
    })
  })

  test("an empty fetch is a valid snapshot flagging nothing and carrying no activity", () => {
    expect(deriveState(fetchOk(), "/proj")).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
  })

  test("error fetches pass through as the snapshot, ignoring marks and activity", () => {
    expect(deriveState({ kind: "no-root" }, "/proj", [mark("add-rate-limit", "archiving")], "exploring")).toEqual({
      kind: "no-root",
      directory: "/proj",
    })
    expect(deriveState({ kind: "cli-unavailable" }, "/proj", [mark("add-rate-limit", "archiving")])).toEqual({
      kind: "cli-unavailable",
      directory: "/proj",
    })
  })
})

describe("deriveState mark overlays", () => {
  test("an archiving mark overrides the ladder for its change", () => {
    const result = deriveState(fetchOk(proposal({ taskStatus: "complete" })), "/proj", [mark("add-rate-limit", "archiving")])
    expect(okViews(result)[0]!.state).toBe("archiving")
  })

  test("an applying mark upgrades in-progress work to applying", () => {
    const result = deriveState(fetchOk(proposal()), "/proj", [mark("add-rate-limit", "applying")])
    expect(okViews(result)[0]!.state).toBe("applying")
  })

  test("an applying mark over completed tasks reads ready-for-verification", () => {
    const result = deriveState(fetchOk(proposal({ taskStatus: "complete" })), "/proj", [mark("add-rate-limit", "applying")])
    expect(okViews(result)[0]!.state).toBe("ready-for-verification")
  })

  test("a verifying mark reads verifying", () => {
    const result = deriveState(fetchOk(proposal({ taskStatus: "complete" })), "/proj", [mark("add-rate-limit", "verifying")])
    expect(okViews(result)[0]!.state).toBe("verifying")
  })

  test("planning marks hold only drafting rows", () => {
    const drafting = proposal({ taskStatus: "no-tasks", artifacts: [] })
    expect(okViews(deriveState(fetchOk(drafting), "/proj", [mark("add-rate-limit", "exploring")]))[0]!.state).toBe("exploring")
    expect(okViews(deriveState(fetchOk(drafting), "/proj", [mark("add-rate-limit", "proposing")]))[0]!.state).toBe("proposing")
  })

  test("planning marks yield at ready-to-apply, on both rungs and both phases", () => {
    // in-progress tasks
    for (const phase of ["exploring", "proposing"] as const) {
      expect(okViews(deriveState(fetchOk(proposal()), "/proj", [mark("add-rate-limit", phase)]))[0]!.state).toBe("ready-to-apply")
    }
    // all four planning artifacts done
    const four = proposal({ taskStatus: "no-tasks", artifacts: fourDocs })
    for (const phase of ["exploring", "proposing"] as const) {
      expect(okViews(deriveState(fetchOk(four), "/proj", [mark("add-rate-limit", phase)]))[0]!.state).toBe("ready-to-apply")
    }
  })

  test("planning marks yield at ready-to-archive", () => {
    const complete = proposal({ taskStatus: "complete" })
    for (const phase of ["exploring", "proposing"] as const) {
      expect(okViews(deriveState(fetchOk(complete), "/proj", [mark("add-rate-limit", phase)]))[0]!.state).toBe("ready-to-archive")
    }
  })

  test("the newest mark wins a same-proposal conflict, across mark kinds", () => {
    const complete = fetchOk(proposal({ taskStatus: "complete" }))
    const older = deriveState(complete, "/proj", [mark("add-rate-limit", "verifying", 10), mark("add-rate-limit", "archiving", 5)])
    expect(okViews(older)[0]!.state).toBe("verifying")
    const newer = deriveState(complete, "/proj", [mark("add-rate-limit", "verifying", 5), mark("add-rate-limit", "archiving", 10)])
    expect(okViews(newer)[0]!.state).toBe("archiving")
  })

  test("only absent marks fall back to the first proposal", () => {
    const result = deriveState(fetchOk(proposal()), "/proj", [mark("ghost-change", "archiving")])
    expect(okViews(result)).toHaveLength(1)
    expect(okViews(result)[0]!.name).toBe("add-rate-limit")
    expect(okViews(result)[0]!.mostCurrent).toBe(true)
  })
})

describe("deriveState most-current and activity", () => {
  test("with no marks the CLI's newest-first row is flagged", () => {
    const result = deriveState(fetchOk(proposal({ taskStatus: "complete" }), proposal({ name: "beta", taskStatus: "complete" })), "/proj")
    expect(okViews(result).map((view) => view.mostCurrent)).toEqual([true, false])
  })

  test("the flag follows the newest live bound mark wherever it sits in CLI order", () => {
    const result = deriveState(fetchOk(proposal({ taskStatus: "complete" }), proposal({ name: "beta", taskStatus: "complete" })), "/proj", [mark("beta", "verifying")])
    expect(okViews(result).map((view) => view.mostCurrent)).toEqual([false, true])
  })

  test("a newer absent mark does not hide an older matching mark", () => {
    const result = deriveState(fetchOk(proposal({ name: "add-ci" }), proposal({ name: "add-auth" })), "/proj", [mark("add-ci", "verifying", 10), mark("ghost-change", "archiving", 20)])
    expect(okViews(result).map((view) => view.mostCurrent)).toEqual([true, false])
  })

  test("an empty fetch with an absent mark flags nothing", () => {
    expect(deriveState(fetchOk(), "/proj", [mark("ghost-change", "archiving")])).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
  })

  test("a detached activity rides the snapshot once, when given", () => {
    expect(deriveState(fetchOk(), "/proj", [], "exploring")).toEqual({ kind: "ok", directory: "/proj", proposals: [], activity: "exploring" })
    const withRows = deriveState(fetchOk(proposal()), "/proj", [], "proposing")
    expect(withRows).toMatchObject({ kind: "ok", activity: "proposing" })
    expect(okViews(withRows)[0]!.state).toBe("ready-to-apply")
    expect(deriveState(fetchOk(proposal()), "/proj")).not.toHaveProperty("activity")
  })
})

describe("isSnapshot", () => {
  test("accepts ok snapshots with or without activity, and both error envelopes", () => {
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [] })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], activity: "exploring" })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], activity: "proposing" })).toBe(true)
    expect(isSnapshot({ kind: "no-root", directory: "/proj" })).toBe(true)
    expect(isSnapshot({ kind: "cli-unavailable", directory: "/proj" })).toBe(true)
  })

  test("accepts every snapshot variant with or without a worktrunk tier, rejects tier-3", () => {
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-1" })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-2" })).toBe(true)
    expect(isSnapshot({ kind: "no-root", directory: "/proj", worktrunk: "tier-1" })).toBe(true)
    expect(isSnapshot({ kind: "cli-unavailable", directory: "/proj", worktrunk: "tier-2" })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-3" })).toBe(false)
  })

  test("accepts the removal gate flag only as true or absent", () => {
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-2", worktrunkRemove: true })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [] })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunkRemove: false })).toBe(false)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunkRemove: "yes" })).toBe(false)
  })

  test("accepts the blocked-removal hint flag only as true or absent", () => {
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-2", worktrunkBlocked: true })).toBe(true)
    expect(isSnapshot({ kind: "no-root", directory: "/proj", worktrunk: "tier-1", worktrunkBlocked: true })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunkBlocked: false })).toBe(false)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], worktrunkBlocked: "yes" })).toBe(false)
  })

  test("rejects integration flags and tiers without detection on every snapshot variant", () => {
    const bases: object[] = [
      { kind: "ok", directory: "/proj", proposals: [] },
      { kind: "no-root", directory: "/proj" },
      { kind: "cli-unavailable", directory: "/proj" },
    ]
    for (const base of bases) {
      expect(isSnapshot({ ...base, worktrunk: "tier-3" })).toBe(false)
      expect(isSnapshot({ ...base, worktrunkRemove: true })).toBe(false)
      expect(isSnapshot({ ...base, worktrunkBlocked: true })).toBe(false)
      expect(isSnapshot({ ...base, worktrunkRemove: false })).toBe(false)
    }
  })

  test("rejects malformed kinds, proposals, and activity values", () => {
    expect(isSnapshot(null)).toBe(false)
    expect(isSnapshot({ kind: "ok", directory: "/proj" })).toBe(false)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], activity: "applying" })).toBe(false)
    expect(isSnapshot({ kind: "ok", directory: "/proj", proposals: [], activity: "verifying" })).toBe(false)
  })

  test("provenance is optional, but must be a string when present", () => {
    // A server predating the stamp omits it; the panel cannot compare such data.
    expect(isSnapshot({ kind: "ok", proposals: [] })).toBe(true)
    expect(isSnapshot({ kind: "no-root" })).toBe(true)
    expect(isSnapshot({ kind: "ok", directory: 7, proposals: [] })).toBe(false)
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
    const result = deriveState(await openspecRunner({ exec: stubCli(LIST_1_17, STATUS_1_17) }), "/proj")
    expect(result).toEqual({
      kind: "ok",
      directory: "/proj",
      proposals: [
        {
          name: "bare-minimum",
          lastModified: "2026-12-14T01:19:08.323Z",
          state: "drafting",
          completedTasks: 0,
          totalTasks: 0,
          mostCurrent: true,
        },
        {
          name: "add-rate-limit",
          lastModified: "2026-12-14T01:19:08.321Z",
          state: "ready-to-apply",
          completedTasks: 2,
          totalTasks: 4,
          mostCurrent: false,
        },
      ],
    })
  })

  test("2.0.0 payloads derive through the join", async () => {
    const result = deriveState(await openspecRunner({ exec: stubCli(LIST_2_0, STATUS_2_0) }), "/proj")
    expect(result).toEqual({
      kind: "ok",
      directory: "/proj",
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

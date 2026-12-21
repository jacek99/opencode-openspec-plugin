import { describe, expect, test } from "bun:test"
import type { Snapshot } from "./state.ts"
import {
 branchFor,
 classify,
 createTier1,
 createTier2,
 createWorktrunkTrigger,
 folderName,
 parseWtDirectory,
 scanIssueId,
 underCanonical,
 type CreateDeps,
 type WorktrunkTriggerDeps,
} from "./worktrunk.ts"

describe("branchFor", () => {
 test("feature/ is the default prefix", () => {
  expect(branchFor("sidebar-tweak")).toBe("feature/sidebar-tweak")
 })

 test("fix keywords switch to bug/", () => {
  expect(branchFor("fix-sidebar-crash")).toBe("bug/fix-sidebar-crash")
  expect(branchFor("hotfix-login-loop")).toBe("bug/hotfix-login-loop")
  expect(branchFor("sidebar-bug-on-empty")).toBe("bug/sidebar-bug-on-empty")
 })

 test("inflected fix keywords count, lookalikes do not", () => {
  expect(branchFor("fixed-crash-on-apply")).toBe("bug/fixed-crash-on-apply")
  expect(branchFor("budget-tweak")).toBe("feature/budget-tweak")
  expect(branchFor("prefix-lint")).toBe("feature/prefix-lint")
 })

 test("an issue id is prepended to the name", () => {
  expect(branchFor("sidebar-tweak", "JIRA-12345")).toBe("feature/JIRA-12345-sidebar-tweak")
  expect(branchFor("fix-crash", "#42")).toBe("bug/#42-fix-crash")
 })
})

describe("scanIssueId", () => {
 test("finds a JIRA-style id", () => {
  expect(scanIssueId(["see JIRA-12345 before merging"])).toBe("JIRA-12345")
 })

 test("finds a GitHub-style id", () => {
  expect(scanIssueId(["tracked in #123"])).toBe("#123")
 })

 test("the first match in text order wins", () => {
  expect(scanIssueId(["none here", "opens ABC-7 then #9"])).toBe("ABC-7")
  expect(scanIssueId(["#9 then ABC-7"])).toBe("#9")
 })

 test("no id yields undefined", () => {
  expect(scanIssueId(["no tracker mention", "still nothing"])).toBeUndefined()
  expect(scanIssueId([])).toBeUndefined()
 })

 test("accepted noise is pinned", () => {
  // Lowercase prefixes are not JIRA ids.
  expect(scanIssueId(["abc-12 lowercase"])).toBeUndefined()
  // A version string yields its integer part (documented, accepted).
  expect(scanIssueId(["runs on GLM-5.3 today"])).toBe("GLM-5")
 })
})

describe("classify", () => {
 const no = { worktreeStrategies: [], pluginIds: [], wtOnPath: false } as const

 test("tier 1 via a worktrunk strategy in the inventory", () => {
  expect(classify({ ...no, worktreeStrategies: [undefined, "Worktrunk"] })).toBe("tier-1")
  expect(classify({ ...no, worktreeStrategies: ["worktrunk"] })).toBe("tier-1")
 })

 test("tier 1 via the worktrunk plugin id (fresh install fallback)", () => {
  expect(classify({ ...no, pluginIds: ["worktrunk"] })).toBe("tier-1")
  expect(classify({ ...no, pluginIds: [undefined, "opencode-worktrunk"] })).toBe("tier-1")
 })

 test("tier 2 when wt is on PATH without any registration", () => {
  expect(classify({ ...no, wtOnPath: true })).toBe("tier-2")
 })

 test("tier 3 with neither", () => {
  expect(classify(no)).toBe("tier-3")
 })

 test("lookalike strategies and plugins do not register", () => {
  expect(classify({ ...no, worktreeStrategies: ["built-in"], wtOnPath: true })).toBe("tier-2")
  expect(classify({ ...no, pluginIds: ["crg-plugin"] })).toBe("tier-3")
 })
})

// ---------------------------------------------------------------------------
// Creation pipeline fakes

const CANONICAL = "/repo"
const baseCreateDeps: CreateDeps = {
 projectID: "proj_1",
 projectCanonical: CANONICAL,
 directory: "/repo",
 sessionDirectory: () => Promise.resolve(CANONICAL),
 sessionMessages: () => Promise.resolve([]),
 sessionMove: () => Promise.resolve(undefined),
 worktreeCreate: () => Promise.resolve({ directory: "/repo/.wt/feature/x" }),
 worktreeRefresh: () => Promise.resolve(undefined),
 wtExec: () => Promise.resolve({ stdout: "", exitCode: 0 }),
 logWarning: () => undefined,
 emitToast: () => undefined,
}

describe("createTier1", () => {
 test("creates through the host API with the branch as name", async () => {
  const calls: unknown[] = []
  const deps = {
   ...baseCreateDeps,
   worktreeCreate: (input: { projectID: string; name: string }) => {
    calls.push(input)
    return Promise.resolve({ directory: "/repo/.wt/feature/JIRA-1-x" })
   },
  }
  const created = await createTier1(deps, "feature/JIRA-1-x")
  expect(created).toEqual({ directory: "/repo/.wt/feature/JIRA-1-x" })
  expect(calls).toEqual([{ projectID: "proj_1", name: "feature/JIRA-1-x" }])
 })
})

describe("createTier2", () => {
 test("spawns the pinned wt command shape and refreshes the inventory", async () => {
  const calls: { args: string[]; options?: { cwd?: string } }[] = []
  let refreshes = 0
  const deps = {
   ...baseCreateDeps,
   wtExec: (args: string[], options?: { cwd?: string }) => {
    calls.push({ args, options })
    return Promise.resolve({ stdout: '{"dir":"/repo/.wt/feature/JIRA-1-x"}', exitCode: 0 })
   },
   worktreeRefresh: () => {
    refreshes++
    return Promise.resolve(undefined)
   },
  }
  const created = await createTier2(deps, "feature/JIRA-1-x")
  expect(created).toEqual({ directory: "/repo/.wt/feature/JIRA-1-x" })
  expect(calls).toEqual([
   {
    args: ["switch", "--create", "--no-cd", "-y", "--format", "json", "feature/JIRA-1-x"],
    options: { cwd: "/repo" },
   },
  ])
  expect(refreshes).toBe(1)
 })

 test("parses stdout even on a nonzero exit", async () => {
  const deps = {
   ...baseCreateDeps,
   wtExec: () => Promise.resolve({ stdout: '{"path":"/repo/.wt/bug/x"}', exitCode: 1 }),
  }
  expect(await createTier2(deps, "bug/x")).toEqual({ directory: "/repo/.wt/bug/x" })
 })

 test("abandons when the output carries no directory", async () => {
  const deps = {
   ...baseCreateDeps,
   wtExec: () => Promise.resolve({ stdout: 'not json at all', exitCode: 3 }),
  }
  expect(createTier2(deps, "feature/x")).rejects.toThrow("no worktree directory")
 })
})

describe("parseWtDirectory", () => {
 test("reads the known keys, one nested level, arrays unwrapped", () => {
  expect(parseWtDirectory('{"directory":"/w/x"}')).toBe("/w/x")
  expect(parseWtDirectory('{"worktree":{"path":"/w/y"}}')).toBe("/w/y")
  expect(parseWtDirectory('[{"dir":"/w/z"}]')).toBe("/w/z")
 })
 test("non-JSON and empty objects abandon", () => {
  expect(parseWtDirectory("oops")).toBeUndefined()
  expect(parseWtDirectory('{"name":"feature/x"}')).toBeUndefined()
 })
})

describe("folderName", () => {
 test("last path segment", () => {
  expect(folderName("/repo/.wt/feature/JIRA-1-x")).toBe("JIRA-1-x")
  expect(folderName("relative/dir/")).toBe("dir")
 })
})

describe("underCanonical", () => {
 test("the canonical root and its subdirectories create", () => {
  expect(underCanonical("/repo", "/repo")).toBe(true)
  expect(underCanonical("/repo/src/deep", "/repo")).toBe(true)
 })
 test("a linked worktree or foreign checkout skips", () => {
  expect(underCanonical("/repo-feature/other-x", "/repo")).toBe(false)
  expect(underCanonical("/other/project", "/repo")).toBe(false)
  expect(underCanonical("/repo-x", "/repo")).toBe(false)
 })
})

// ---------------------------------------------------------------------------
// Trigger flow fakes (D1, D6, D9)

type TriggerHarness = {
 deps: WorktrunkTriggerDeps
 moved: { sessionID: string; directory: string }[]
 toasts: string[]
 creates: { projectID: string; name: string }[]
 spawns: string[]
 warns: [string, unknown][]
 saved: [string, string][]
}

const makeTriggerHarness = (overrides: Partial<WorktrunkTriggerDeps> = {}): TriggerHarness => {
 const harness: TriggerHarness = {
  moved: [],
  toasts: [],
  creates: [],
  spawns: [],
  warns: [],
  saved: [],
  deps: {
   ...baseCreateDeps,
   sessionDirectory: () => Promise.resolve(CANONICAL),
   sessionMessages: () => Promise.resolve(["please handle JIRA-99"]),
   sessionMove: (input) => {
    harness.moved.push(input)
    return Promise.resolve(undefined)
   },
   worktreeCreate: (input) => {
    harness.creates.push(input)
    return Promise.resolve({ directory: "/repo/.wt/feature/JIRA-99-x" })
   },
   wtExec: (args) => {
    harness.spawns.push(args.join(" "))
    return Promise.resolve({ stdout: '{"dir":"/repo/.wt/feature/JIRA-99-x"}', exitCode: 0 })
   },
   logWarning: (message, error) => {
    harness.warns.push([message, error])
   },
   emitToast: (folder) => {
    harness.toasts.push(folder)
   },
   worktreeList: () => Promise.resolve([{ directory: CANONICAL }]),
   pluginIds: () => Promise.resolve([]),
   wtOnPath: () => true,
   storageGet: () => Promise.resolve(undefined),
   storageSet: (key, value) => {
    harness.saved.push([key, value])
    return Promise.resolve()
   },
   reclassifyMs: 0,
   ...overrides,
  },
 }
 return harness
}

const newChangeCommand = "openspec new change sidebar-tweak"

describe("createWorktrunkTrigger", () => {
 test("a new change command creates, toasts, and moves (tier 2)", async () => {
  const harness = makeTriggerHarness()
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.spawns.join(" ")).toContain("--no-cd")
  expect(harness.toasts).toEqual(["JIRA-99-x"])
  expect(harness.moved).toEqual([{ sessionID: "ses_1", directory: "/repo/.wt/feature/JIRA-99-x" }])
 })

 test("tier 1 routes through the host create", async () => {
  const harness = makeTriggerHarness({
   worktreeList: () => Promise.resolve([{ directory: CANONICAL, strategy: "worktrunk" }]),
   wtOnPath: () => false,
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.creates).toEqual([{ projectID: "proj_1", name: "feature/JIRA-99-sidebar-tweak" }])
  expect(harness.spawns).toEqual([])
 })

 test("a --change command on an existing change does not create", async () => {
  const harness = makeTriggerHarness()
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", "openspec status --change sidebar-tweak --json")
  await Bun.sleep(0)
  expect(harness.creates).toEqual([])
  expect(harness.spawns).toEqual([])
  expect(harness.moved).toEqual([])
 })

 test("a session inside a linked worktree is skipped (no creation, no move, row stays)", async () => {
  const harness = makeTriggerHarness({
   // wt worktrees are typically siblings of the canonical checkout.
   sessionDirectory: () => Promise.resolve("/repo-feature/other-x"),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.creates).toEqual([])
  expect(harness.moved).toEqual([])
 })

 test("a session inside a worktree laid out inside the repo skips too", async () => {
  const harness = makeTriggerHarness({
   sessionDirectory: () => Promise.resolve("/repo/.wt/other-x"),
   worktreeList: () => Promise.resolve([{ directory: CANONICAL }, { directory: "/repo/.wt/other-x" }]),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.moved).toEqual([])
 })

 test("a session in a root subdirectory does NOT skip", async () => {
  const harness = makeTriggerHarness({
   sessionDirectory: () => Promise.resolve("/repo/docs/deep"),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.moved).toEqual([{ sessionID: "ses_1", directory: "/repo/.wt/feature/JIRA-99-x" }])
 })

 test("tier 3 does nothing", async () => {
  const harness = makeTriggerHarness({ wtOnPath: () => false })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.creates).toEqual([])
  expect(harness.spawns).toEqual([])
 })

 test.each([
  { name: "in-memory-off", stored: undefined, disable: true },
  { name: "persisted-off", stored: '{"enabled":false}', disable: false },
 ])("$name trigger has no side effects", async ({ stored, disable }) => {
  let lookups = 0
  let classifications = 0
  const harness = makeTriggerHarness({
   storageGet: () => Promise.resolve(stored),
   sessionDirectory: () => {
    lookups++
    return Promise.resolve(CANONICAL)
   },
   worktreeList: () => {
    classifications++
    return Promise.resolve([{ directory: CANONICAL }])
   },
  })
  const service = createWorktrunkTrigger(harness.deps)
  if (disable) expect(await service.toggle()).toBe(false)
  service.trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(lookups).toBe(0)
  expect(classifications).toBe(0)
  expect(harness.creates).toEqual([])
  expect(harness.spawns).toEqual([])
  expect(harness.toasts).toEqual([])
  expect(harness.moved).toEqual([])
 })

 test("creation failure degrades silently for the project: no move, logged, inactive after", async () => {
  const harness = makeTriggerHarness({
   worktreeList: () => Promise.resolve([{ directory: CANONICAL, strategy: "worktrunk" }]),
   wtOnPath: () => false,
   worktreeCreate: () => Promise.reject(new Error("branch exists")),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.moved).toEqual([])
  expect(harness.warns.length).toBe(1)
  // Degraded: a later trigger with wt back does nothing at all.
  harness.warns.length = 0
  trigger("ses_2", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.creates).toEqual([])
  expect(harness.warns).toEqual([])
 })

 test("wt missing mid-flight (tier 2 spawn fails) degrades the same way", async () => {
  const harness = makeTriggerHarness({
   wtExec: () => Promise.resolve({ stdout: "", exitCode: 127 }),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.moved).toEqual([])
  expect(harness.warns.length).toBe(1)
 })
})

// ---------------------------------------------------------------------------
// Snapshot stamping and the persisted toggle (D3, D8)

describe("stamp", () => {
  test("an active tier stamps the field and a stale field is kept fresh", async () => {
    const harness = makeTriggerHarness()
    let list: readonly { directory: string; strategy?: string }[] = [{ directory: CANONICAL }]
    const service = createWorktrunkTrigger({ ...harness.deps, worktreeList: () => Promise.resolve(list) })
    const stamped: Snapshot = await service.stamp({ kind: "ok", proposals: [] })
    expect(stamped).toEqual({ kind: "ok", proposals: [], worktrunk: "tier-2" })
    // A tier change between stamps flows through (task 4.1).
    list = [{ directory: CANONICAL, strategy: "worktrunk" }]
    const reTier = await service.stamp({ kind: "no-root", worktrunk: "tier-2" })
    expect(reTier).toEqual({ kind: "no-root", worktrunk: "tier-1" })
  })
  test("tier 3 and toggle-off omit the field and strip a stale one", async () => {
    const harness = makeTriggerHarness({ wtOnPath: () => false })
    const service = createWorktrunkTrigger(harness.deps)
    expect(await service.stamp({ kind: "no-root", worktrunk: "tier-2" })).toEqual<Snapshot>({ kind: "no-root" })
    const enabled = await service.toggle()
    expect(enabled).toBe(false)
    expect(await service.stamp({ kind: "ok", proposals: [] })).toEqual({ kind: "ok", proposals: [] })
  })
  test("toggling back on restores the field without a restart", async () => {
    const harness = makeTriggerHarness()
    const service = createWorktrunkTrigger(harness.deps)
    await service.toggle()
    await service.toggle()
    expect(await service.stamp({ kind: "cli-unavailable" })).toEqual<Snapshot>({
      kind: "cli-unavailable",
      worktrunk: "tier-2",
    })
  })
  test("the cache window holds across stamps without re-listing", async () => {
    const harness = makeTriggerHarness()
    let listCalls = 0
    const service = createWorktrunkTrigger({
      ...harness.deps,
      reclassifyMs: 5000,
      worktreeList: () => {
        listCalls++
        return Promise.resolve([{ directory: CANONICAL }])
      },
    })
    await service.stamp({ kind: "ok", proposals: [] })
    await service.stamp({ kind: "ok", proposals: [] })
    expect(listCalls).toBe(1)
  })
})

describe("toggle persistence", () => {
  test("a seeded off state stays off and the flip persists", async () => {
    const harness = makeTriggerHarness({
      storageGet: () => Promise.resolve('{"enabled":false}'),
    })
    const service = createWorktrunkTrigger(harness.deps)
    // priming reads the stored value; stamps never re-read (seed-once)
    await service.prime()
    expect(await service.stamp({ kind: "ok", proposals: [] })).toEqual({ kind: "ok", proposals: [] })
    expect(await service.toggle()).toBe(true)
    expect(harness.saved).toEqual([["worktrunk:/repo", '{"enabled":true}']])
    expect(await service.stamp({ kind: "ok", proposals: [] })).toEqual<Snapshot>({
      kind: "ok",
      proposals: [],
      worktrunk: "tier-2",
    })
  })
  test("a failed save logs and keeps the in-memory state", async () => {
    const harness = makeTriggerHarness({
      storageSet: () => Promise.reject(new Error("storage full")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    expect(await service.toggle()).toBe(false)
    expect(harness.warns).toEqual([["OpenSpec worktrunk toggle save failed", expect.any(Error)]])
    expect(await service.stamp({ kind: "ok", proposals: [] })).toEqual({ kind: "ok", proposals: [] })
  })
  test("an unreadable seed keeps the default enabled", async () => {
    const harness = makeTriggerHarness({
      storageGet: () => Promise.reject(new Error("seed failed")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    await service.prime()
    expect(await service.stamp({ kind: "ok", proposals: [] })).toEqual<Snapshot>({
      kind: "ok",
      proposals: [],
      worktrunk: "tier-2",
    })
  })
})

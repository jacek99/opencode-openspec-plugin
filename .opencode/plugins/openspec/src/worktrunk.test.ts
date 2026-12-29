import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, test } from "bun:test"
import { spawnGit, type Exec } from "./cli.ts"
import type { Snapshot } from "./state.ts"
import {
 branchFor,
 classify,
 createViaWt,
 createWorktrunkTrigger,
 folderName,
 originalPromptTexts,
 parseWtDirectory,
 removalSafe,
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
  expect(branchFor("fix-crash", "OPS-42")).toBe("bug/OPS-42-fix-crash")
 })
})

describe("scanIssueId", () => {
 test("finds a JIRA-style id", () => {
  expect(scanIssueId(["see JIRA-12345 before merging"])).toBe("JIRA-12345")
 })

 test("GitHub-style ids are not recognized", () => {
  expect(scanIssueId(["tracked in #123"])).toBeUndefined()
  expect(scanIssueId(["see #8080 too"])).toBeUndefined()
 })

 test("the first match in text order wins", () => {
  expect(scanIssueId(["none here", "opens ABC-7 then DEF-9"])).toBe("ABC-7")
  expect(scanIssueId(["still nothing", "DEF-9 then ABC-7"])).toBe("DEF-9")
 })

 test("no id yields undefined", () => {
  expect(scanIssueId(["no tracker mention", "still nothing"])).toBeUndefined()
  expect(scanIssueId([])).toBeUndefined()
 })

 test("rejected noise is pinned", () => {
  // Lowercase prefixes are not JIRA ids.
  expect(scanIssueId(["abc-12 lowercase"])).toBeUndefined()
  // A version string is rejected, not truncated to its integer part.
  expect(scanIssueId(["runs on GLM-5.3 today"])).toBeUndefined()
  // Digits in the project key are valid JIRA.
  expect(scanIssueId(["the A5-1 key works"])).toBe("A5-1")
 })
})

describe("originalPromptTexts", () => {
 test("extracts the first user message's text", () => {
  expect(originalPromptTexts([{ type: "assistant", text: "ABC-1 noise" }, { type: "user", text: "please fix ABC-9" }])).toEqual([
   "please fix ABC-9",
  ])
 })

 test("later user messages are ignored", () => {
  expect(originalPromptTexts([{ type: "user", text: "first" }, { type: "user", text: "second" }])).toEqual(["first"])
 })

 test("no user message yields no texts", () => {
  expect(originalPromptTexts([{ type: "assistant", text: "hi" }])).toEqual([])
  expect(originalPromptTexts([])).toEqual([])
 })

 test("a user message without text yields no texts", () => {
  expect(originalPromptTexts([{ type: "user" }])).toEqual([])
 })
})

describe("classify", () => {
 const no = { worktreeStrategies: [], pluginIds: [], wtOnPath: false } as const

 test("tier 1 via a worktrunk strategy in the inventory", () => {
  expect(classify({ ...no, wtOnPath: true, worktreeStrategies: [undefined, "Worktrunk"] })).toBe("tier-1")
  expect(classify({ ...no, wtOnPath: true, worktreeStrategies: ["worktrunk"] })).toBe("tier-1")
 })

 test("tier 1 via the worktrunk plugin id (fresh install fallback)", () => {
  expect(classify({ ...no, wtOnPath: true, pluginIds: ["worktrunk"] })).toBe("tier-1")
  expect(classify({ ...no, wtOnPath: true, pluginIds: [undefined, "opencode-worktrunk"] })).toBe("tier-1")
 })

 test("wt missing means tier 3 even with host registration", () => {
  expect(classify({ ...no, worktreeStrategies: ["worktrunk"] })).toBe("tier-3")
  expect(classify({ ...no, pluginIds: ["opencode-worktrunk"] })).toBe("tier-3")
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
 sessionPromptTexts: () => Promise.resolve([]),
 sessionMove: () => Promise.resolve(undefined),
 worktreeRefresh: () => Promise.resolve(undefined),
  realpath: (directory) => Promise.resolve(directory),
 wtExec: () => Promise.resolve({ stdout: "", exitCode: 0 }),
 logWarning: () => undefined,
 emitToast: () => undefined,
}

describe("createViaWt", () => {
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
  const created = await createViaWt(deps, "feature/JIRA-1-x")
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
  expect(await createViaWt(deps, "bug/x")).toEqual({ directory: "/repo/.wt/bug/x" })
 })

 test("abandons when the output carries no directory", async () => {
  const deps = {
   ...baseCreateDeps,
   wtExec: () => Promise.resolve({ stdout: 'not json at all', exitCode: 3 }),
  }
  expect(createViaWt(deps, "feature/x")).rejects.toThrow("no worktree directory")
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

// Verbatim `git status --porcelain=v1 --branch --untracked-files=normal` output; git ends
// every line with a newline and the exec returns stdout untrimmed.
const CLEAN_PUSHED = "## feature/x...origin/feature/x\n"

type TriggerHarness = {
 deps: WorktrunkTriggerDeps
 moved: { sessionID: string; directory: string }[]
 toasts: string[]
 spawns: string[]
 warns: [string, unknown][]
 saved: [string, string][]
 removed: { directory: string; force: boolean }[]
 synthetics: { sessionID: string; text: string; description: string }[]
 cleared: string[]
 carried: [string, string][]
}

const makeTriggerHarness = (overrides: Partial<WorktrunkTriggerDeps> = {}): TriggerHarness => {
 const harness: TriggerHarness = {
  moved: [],
  toasts: [],
  spawns: [],
  warns: [],
  saved: [],
  removed: [],
  synthetics: [],
  cleared: [],
  carried: [],
  deps: {
   ...baseCreateDeps,
   sessionDirectory: () => Promise.resolve(CANONICAL),
   sessionPromptTexts: () => Promise.resolve(["please handle JIRA-99"]),
   sessionMove: (input) => {
    harness.moved.push(input)
    return Promise.resolve(undefined)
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
   storageRemove: (key) => {
    harness.cleared.push(key)
    return Promise.resolve()
   },
   worktreeRemove: (input) => {
    harness.removed.push(input)
    return Promise.resolve()
   },
   directoryExists: () => true,
   moveDirectory: (source, target) => {
    harness.carried.push([source, target])
    return Promise.resolve()
   },
   directoryEntries: () => Promise.resolve([".openspec.yaml"]),
   gitStatus: () => Promise.resolve({ stdout: CLEAN_PUSHED, exitCode: 0 }),
   sessionSynthetic: (input) => {
    harness.synthetics.push(input)
    return Promise.resolve(undefined)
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

  test("tier 1 spawns the same wt command (no host worktree API)", async () => {
    const harness = makeTriggerHarness({
      worktreeList: () => Promise.resolve([{ directory: CANONICAL, strategy: "worktrunk" }]),
    })
    const { trigger } = createWorktrunkTrigger(harness.deps)
    trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    expect(harness.spawns.join(" ")).toContain("switch --create")
    expect(harness.spawns.join(" ")).toContain("feature/JIRA-99-sidebar-tweak")
    expect(harness.moved).toEqual([{ sessionID: "ses_1", directory: "/repo/.wt/feature/JIRA-99-x" }])
  })

  test("no id in the original prompt omits the issue segment", async () => {
    const harness = makeTriggerHarness({ sessionPromptTexts: () => Promise.resolve([]) })
    const { trigger } = createWorktrunkTrigger(harness.deps)
    trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    expect(harness.spawns[0]).toContain("feature/sidebar-tweak")
    expect(harness.spawns[0]).not.toContain("JIRA-99")
  })

  test("a prompt-texts lookup failure logs and creates without an id", async () => {
    const harness = makeTriggerHarness({ sessionPromptTexts: () => Promise.reject(new Error("context down")) })
    const { trigger } = createWorktrunkTrigger(harness.deps)
    trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    expect(harness.warns.map(([message]) => message)).toContain("OpenSpec worktrunk message scan failed")
    expect(harness.spawns[0]).toContain("feature/sidebar-tweak")
  })

 test("a --change command on an existing change does not create", async () => {
  const harness = makeTriggerHarness()
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", "openspec status --change sidebar-tweak --json")
  await Bun.sleep(0)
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
  expect(harness.spawns).toEqual([])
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
  expect(harness.spawns).toEqual([])
  expect(harness.carried).toEqual([])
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
  expect(harness.spawns).toEqual([])
  expect(harness.toasts).toEqual([])
  expect(harness.moved).toEqual([])
 })

  test("creation failure degrades silently for the project: no move, logged, inactive after", async () => {
    const harness = makeTriggerHarness({
      worktreeList: () => Promise.resolve([{ directory: CANONICAL, strategy: "worktrunk" }]),
      wtExec: (args) => {
        harness.spawns.push(args.join(" "))
        return Promise.reject(new Error("branch exists"))
      },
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
    expect(harness.spawns.length).toBe(1)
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

 test("a new change command carries the scaffold before record, toast, and move", async () => {
  const order: string[] = []
  const harness = makeTriggerHarness({
   storageSet: (key, value) => {
    order.push("record")
    harness.saved.push([key, value])
    return Promise.resolve()
   },
   emitToast: (folder) => {
    order.push("toast")
    harness.toasts.push(folder)
   },
   sessionMove: (input) => {
    order.push("move")
    harness.moved.push(input)
    return Promise.resolve(undefined)
   },
   moveDirectory: (source, target) => {
    order.push("carry")
    harness.carried.push([source, target])
    return Promise.resolve()
   },
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.carried).toEqual([
   ["/repo/openspec/changes/sidebar-tweak", "/repo/.wt/feature/JIRA-99-x/openspec/changes/sidebar-tweak"],
  ])
  expect(order).toEqual(["carry", "record", "toast", "move"])
 })

 test("a scaffold that appears during the wait is carried", async () => {
  let scaffold = false
  const harness = makeTriggerHarness({
   scaffoldWaitMs: 50,
   directoryExists: (path) => (path === "/repo/openspec/changes/sidebar-tweak/.openspec.yaml" ? scaffold : true),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(10)
  scaffold = true
  await Bun.sleep(120)
  expect(harness.carried).toEqual([
   ["/repo/openspec/changes/sidebar-tweak", "/repo/.wt/feature/JIRA-99-x/openspec/changes/sidebar-tweak"],
  ])
  expect(harness.moved.length).toBe(1)
 })

 test("a scaffold that never appears proceeds silently with no carry call", async () => {
  const harness = makeTriggerHarness({
   scaffoldWaitMs: 20,
   directoryExists: () => false,
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(150)
  expect(harness.carried).toEqual([])
  expect(harness.warns).toEqual([])
  expect(harness.saved.length).toBe(1)
  expect(harness.toasts).toEqual(["JIRA-99-x"])
  expect(harness.moved.length).toBe(1)
 })

 test("an unsafe change name performs no filesystem call and logs the skip", async () => {
  let lookups = 0
  const harness = makeTriggerHarness({
   directoryExists: () => {
    lookups++
    return true
   },
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", "openspec new change ../escape")
  await Bun.sleep(0)
  expect(lookups).toBe(0)
  expect(harness.carried).toEqual([])
  expect(harness.warns.map(([message]) => message)).toContain(
   "OpenSpec worktrunk scaffold carry skipped: unsafe change name",
  )
  expect(harness.saved.length).toBe(1)
  expect(harness.moved.length).toBe(1)
 })

 test("a carry error degrades creation: no record, no toast, no move, orphan left", async () => {
  const harness = makeTriggerHarness({
   moveDirectory: () => Promise.reject(new Error("disk full")),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.saved).toEqual([])
  expect(harness.toasts).toEqual([])
  expect(harness.moved).toEqual([])
  expect(harness.removed).toEqual([])
  expect(harness.warns.length).toBe(1)
  expect(harness.warns[0]?.[0]).toBe("OpenSpec worktrunk creation failed")
 })

 test("a second trigger for the same creation carries nothing", async () => {
  const harness = makeTriggerHarness()
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.spawns.length).toBe(1)
  expect(harness.carried.length).toBe(1)
  expect(harness.saved.length).toBe(1)
  expect(harness.toasts).toEqual(["JIRA-99-x"])
  expect(harness.moved).toEqual([{ sessionID: "ses_1", directory: "/repo/.wt/feature/JIRA-99-x" }])
 })

 test("a scaffold above the session directory is carried", async () => {
  const harness = makeTriggerHarness({
   sessionDirectory: () => Promise.resolve("/repo/sub"),
   directoryExists: (path) => path !== "/repo/sub/openspec",
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.carried).toEqual([
   ["/repo/openspec/changes/sidebar-tweak", "/repo/.wt/feature/JIRA-99-x/openspec/changes/sidebar-tweak"],
  ])
  expect(harness.moved.length).toBe(1)
 })

 test("a source that already holds artifacts is left in place", async () => {
  const harness = makeTriggerHarness({
   directoryEntries: () => Promise.resolve([".openspec.yaml", "proposal.md"]),
  })
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.carried).toEqual([])
  expect(harness.saved.length).toBe(1)
  expect(harness.toasts).toEqual(["JIRA-99-x"])
  expect(harness.moved.length).toBe(1)
  expect(
   harness.warns.some(([message]) => message === "OpenSpec worktrunk scaffold carry skipped: source is not a fresh scaffold"),
  ).toBe(true)
 })
})

describe("creation guard (guard-worktree-creation)", () => {
 const rejects = async (harness: ReturnType<typeof makeTriggerHarness>) => {
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.saved).toEqual([])
  expect(harness.toasts).toEqual([])
  expect(harness.moved).toEqual([])
  expect(harness.warns.length).toBe(1)
  expect(harness.warns[0]?.[0]).toBe("OpenSpec worktrunk creation failed")
 }

 test("rejects the canonical main checkout as the returned directory", async () => {
  await rejects(makeTriggerHarness({
   wtExec: () => Promise.resolve({ stdout: `{"dir":"${CANONICAL}"}`, exitCode: 0 }),
  }))
 })

 test("rejects the session's current directory as the returned directory", async () => {
  await rejects(makeTriggerHarness({
   sessionDirectory: () => Promise.resolve("/repo/docs/deep"),
   wtExec: () => Promise.resolve({ stdout: '{"dir":"/repo/docs/deep"}', exitCode: 0 }),
  }))
 })

 test("rejects a symlinked alias of the canonical checkout (realpath)", async () => {
  await rejects(makeTriggerHarness({
   realpath: (directory: string) => Promise.resolve(directory === "/alias/repo" ? CANONICAL : directory),
   wtExec: () => Promise.resolve({ stdout: '{"dir":"/alias/repo"}', exitCode: 0 }),
  }))
 })

 test("accepts a reused feature worktree and moves the session", async () => {
  const harness = makeTriggerHarness()
  const { trigger } = createWorktrunkTrigger(harness.deps)
  trigger("ses_1", newChangeCommand)
  await Bun.sleep(0)
  expect(harness.saved.length).toBe(1)
  expect(harness.toasts).toEqual(["JIRA-99-x"])
  expect(harness.moved).toEqual([{ sessionID: "ses_1", directory: "/repo/.wt/feature/JIRA-99-x" }])
  expect(harness.warns).toEqual([])
 })

 test("a wt result with no directory degrades with no side effects", async () => {
  await rejects(makeTriggerHarness({
   wtExec: () => Promise.resolve({ stdout: "{}", exitCode: 0 }),
  }))
 })
})

// ---------------------------------------------------------------------------
// Snapshot stamping and the persisted toggle (D3, D8)

describe("stamp", () => {
  test("an active tier stamps the field and a stale field is kept fresh", async () => {
    const harness = makeTriggerHarness()
    let list: readonly { directory: string; strategy?: string }[] = [{ directory: CANONICAL }]
    const service = createWorktrunkTrigger({ ...harness.deps, worktreeList: () => Promise.resolve(list) })
    const stamped: Snapshot = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(stamped).toEqual({ kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-2" })
    // A tier change between stamps flows through (task 4.1).
    list = [{ directory: CANONICAL, strategy: "worktrunk" }]
    const reTier = await service.stamp({ kind: "no-root", directory: "/proj", worktrunk: "tier-2" })
    expect(reTier).toEqual({ kind: "no-root", directory: "/proj", worktrunk: "tier-1" })
  })
  test("tier 3 and toggle-off omit the field and strip a stale one", async () => {
    const harness = makeTriggerHarness({ wtOnPath: () => false })
    const service = createWorktrunkTrigger(harness.deps)
    expect(await service.stamp({ kind: "no-root", directory: "/proj", worktrunk: "tier-2" })).toEqual<Snapshot>({ kind: "no-root", directory: "/proj" })
    const enabled = await service.toggle()
    expect(enabled).toBe(false)
    expect(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
  })
  test("toggling back on restores the field without a restart", async () => {
    const harness = makeTriggerHarness()
    const service = createWorktrunkTrigger(harness.deps)
    await service.toggle()
    await service.toggle()
    expect(await service.stamp({ kind: "cli-unavailable", directory: "/proj" })).toEqual<Snapshot>({
      kind: "cli-unavailable",
      directory: "/proj",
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
    await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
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
    expect(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
    expect(await service.toggle()).toBe(true)
    expect(harness.saved).toEqual([["worktrunk:/repo", '{"enabled":true}']])
    expect(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).toEqual<Snapshot>({
      kind: "ok",
      directory: "/proj",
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
    expect(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
  })
  test("an unreadable seed keeps the default enabled", async () => {
    const harness = makeTriggerHarness({
      storageGet: () => Promise.reject(new Error("seed failed")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    await service.prime()
    expect(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).toEqual<Snapshot>({
      kind: "ok",
      directory: "/proj",
      proposals: [],
      worktrunk: "tier-2",
    })
  })
})

// ---------------------------------------------------------------------------
// Removal record, gate, and explicit removal (add-worktree-remove-label)
const WT_DIR = "/repo/.wt/feature/JIRA-99-x"
const WT_BRANCH = "feature/JIRA-99-sidebar-tweak"
const recordJson = (homeDirectory = CANONICAL) =>
  JSON.stringify({ branch: WT_BRANCH, directory: WT_DIR, changeName: "sidebar-tweak", homeDirectory })
/** A harness for a session already living in the worktree, with its record persisted. */
const worktreeHarness = (overrides: Partial<WorktrunkTriggerDeps> = {}, homeDirectory = CANONICAL) =>
  makeTriggerHarness({
    directory: WT_DIR,
    storageGet: (key) =>
      Promise.resolve(key === `worktrunk:record:${WT_DIR}` ? recordJson(homeDirectory) : undefined),
    ...overrides,
  })
const gateFields = (snapshot: object) => snapshot as { worktrunk?: string; worktrunkRemove?: boolean; worktrunkBlocked?: boolean }

describe("no wt fallback", () => {
  test("every service entry point is inert and performs no integration I/O", async () => {
    const reads: string[] = []
    const calls: string[] = []
    const harness = worktreeHarness({
      wtOnPath: () => false,
      worktreeList: () => {
        calls.push("worktree list")
        return Promise.resolve([])
      },
      pluginIds: () => {
        calls.push("plugin list")
        return Promise.resolve([])
      },
      storageGet: (key) => {
        reads.push(key)
        return Promise.resolve(key === `worktrunk:record:${WT_DIR}` ? recordJson() : undefined)
      },
      sessionDirectory: () => {
        calls.push("session lookup")
        return Promise.resolve(CANONICAL)
      },
      sessionPromptTexts: () => {
        calls.push("prompt lookup")
        return Promise.resolve([])
      },
      directoryExists: () => {
        calls.push("directory check")
        return true
      },
      gitStatus: () => {
        calls.push("git")
        return Promise.resolve({ stdout: CLEAN_PUSHED, exitCode: 0 })
      },
    })
    const service = createWorktrunkTrigger(harness.deps)

    await service.prime()
    const stale: Snapshot = { kind: "ok", directory: "/proj", proposals: [], worktrunk: "tier-2", worktrunkRemove: true, worktrunkBlocked: true }
    expect(await service.stamp(stale)).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
    expect(await service.toggle()).toBe(false)
    service.trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    const inactive = await service.remove("ses_1")
    expect(inactive).toEqual({ ok: false, message: "Worktrunk integration is inactive; worktree kept" })
    expect(inactive).not.toHaveProperty("home")

    expect(reads).toEqual([])
    expect(calls).toEqual([])
    expect(harness.spawns).toEqual([])
    expect(harness.moved).toEqual([])
    expect(harness.toasts).toEqual([])
    expect(harness.saved).toEqual([])
    expect(harness.cleared).toEqual([])
    expect(harness.removed).toEqual([])
    expect(harness.synthetics).toEqual([])
  })

  test("a cached active tier is revoked as soon as wt disappears", async () => {
    let detected = true
    const harness = makeTriggerHarness({ wtOnPath: () => detected, reclassifyMs: 60000 })
    const service = createWorktrunkTrigger(harness.deps)
    await service.prime()
    expect(gateFields(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).worktrunk).toBe("tier-2")

    detected = false
    expect(await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })).toEqual({ kind: "ok", directory: "/proj", proposals: [] })
    service.trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    expect(harness.spawns).toEqual([])
    expect(harness.moved).toEqual([])
  })
})

/** A gitStatus fake that records every call; it answers one fixed output. */
const gitFake = (stdout = CLEAN_PUSHED, exitCode = 0) => {
  const calls: { args: string[]; cwd?: string }[] = []
  const exec: Exec = (args, options) => {
    calls.push({ args, cwd: options?.cwd })
    return Promise.resolve({ stdout, exitCode })
  }
  return { calls, exec }
}

/** A gitStatus fake for the awaited refresh: it answers the home status header,
 * origin's HEAD ref, and the pull — recording every call. */
const jobGit = (
  status: { stdout: string; exitCode: number } = { stdout: "## develop...origin/develop\n", exitCode: 0 },
  headRef: { stdout: string; exitCode: number } = { stdout: "origin/develop\n", exitCode: 0 },
  pull: { stdout: string; stderr?: string; exitCode: number } = { stdout: "Already up to date.\n", exitCode: 0 },
) => {
  const calls: { args: string[]; cwd?: string; timeoutMs?: number }[] = []
  const exec: Exec = (args, options) => {
    calls.push({ args, cwd: options?.cwd, timeoutMs: options?.timeoutMs })
    if (args[0] === "symbolic-ref") return Promise.resolve(headRef)
    if (args[0] === "pull") return Promise.resolve(pull)
    return Promise.resolve(status)
  }
  return { calls, exec }
}

describe("removalSafe", () => {
  test("clean and pushed headers pass: gone and behind count as pushed, `ahead` only in the suffix", () => {
    expect(removalSafe(CLEAN_PUSHED)).toBe(true)
    expect(removalSafe("## feature/x...origin/feature/x [gone]\n")).toBe(true)
    expect(removalSafe("## feature/x...origin/feature/x [behind 2]\n")).toBe(true)
    // A branch may be named `ahead` — only the bracket suffix decides.
    expect(removalSafe("## ahead-x...origin/ahead-x\n")).toBe(true)
  })

  test("never-pushed, ahead, dirty, detached, and unusable output fail", () => {
    expect(removalSafe("## feature/x\n")).toBe(false)
    expect(removalSafe("## feature/x...origin/feature/x [ahead 1]\n")).toBe(false)
    expect(removalSafe("## feature/x...origin/feature/x [ahead 1, behind 2]\n")).toBe(false)
    expect(removalSafe(`${CLEAN_PUSHED} M a\n`)).toBe(false)
    expect(removalSafe(`${CLEAN_PUSHED}M  a\n`)).toBe(false)
    expect(removalSafe(`${CLEAN_PUSHED}?? b\n`)).toBe(false)
    expect(removalSafe("## HEAD (no branch)\n")).toBe(false)
    expect(removalSafe("")).toBe(false)
    expect(removalSafe("fatal: not a git repository\n")).toBe(false)
  })

  test("real git through spawnGit: ignored files keep the gate open, untracked files close it", async () => {
    const git = async (cwd: string, args: string[]): Promise<string> => {
      const proc = Bun.spawn(["git", "-C", cwd, ...args], { stdout: "pipe", stderr: "pipe" })
      const stdout = await new Response(proc.stdout).text()
      expect(await proc.exited).toBe(0)
      return stdout
    }
    const remote = mkdtempSync(join(tmpdir(), "wt-gate-remote-"))
    const worktree = mkdtempSync(join(tmpdir(), "wt-gate-worktree-"))
    await git(remote, ["init", "--bare"])
    await git(worktree, ["init", "-b", "feature/x"])
    mkdirSync(join(worktree, "node_modules"))
    writeFileSync(join(worktree, "node_modules", "dep.js"), "")
    writeFileSync(join(worktree, ".gitignore"), "node_modules/\n")
    await git(worktree, ["add", "."])
    await git(worktree, ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-m", "init"])
    await git(worktree, ["remote", "add", "origin", remote])
    await git(worktree, ["push", "-q", "-u", "origin", "feature/x"])
    // A local config must not hide untracked work: the explicit flag wins over it.
    await git(worktree, ["config", "status.showUntrackedFiles", "no"])
    // The production exec, pinned to the worktree — the call stamp() makes.
    const status = async () => {
      const out = await spawnGit(["status", "--porcelain=v1", "--branch", "--untracked-files=normal"], { cwd: worktree })
      expect(out.exitCode).toBe(0)
      return out.stdout
    }
    expect(removalSafe(await status())).toBe(true)
    writeFileSync(join(worktree, "untracked.txt"), "")
    expect(removalSafe(await status())).toBe(false)
    rmSync(remote, { recursive: true, force: true })
    rmSync(worktree, { recursive: true, force: true })
  })
})

describe("worktree record", () => {
  test("creation persists branch, directory, change name, and home", async () => {
    const harness = makeTriggerHarness()
    const { trigger } = createWorktrunkTrigger(harness.deps)
    trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    const record = harness.saved.find(([key]) => key === `worktrunk:record:${WT_DIR}`)
    expect(record).toBeDefined()
    expect(JSON.parse(record?.[1] ?? "{}")).toEqual({
      branch: WT_BRANCH,
      directory: WT_DIR,
      changeName: "sidebar-tweak",
      homeDirectory: CANONICAL,
    })
  })
  test("a failed record save still moves the session and logs", async () => {
    const harness = makeTriggerHarness({
      storageSet: (key) =>
        key.startsWith("worktrunk:record:") ? Promise.reject(new Error("disk full")) : Promise.resolve(),
    })
    const { trigger } = createWorktrunkTrigger(harness.deps)
    trigger("ses_1", newChangeCommand)
    await Bun.sleep(0)
    expect(harness.moved).toHaveLength(1)
    expect(harness.warns.map(([message]) => message)).toContain("OpenSpec worktrunk record save failed")
  })
})

describe("removal gate", () => {
  test("opens when the recorded change is absent from the active list", async () => {
    const harness = worktreeHarness()
    const service = createWorktrunkTrigger(harness.deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(gateFields(stamped).worktrunkRemove).toBe(true)
    expect(gateFields(stamped).worktrunk).toBe("tier-2")
  })
  test("stays closed while the change is active", async () => {
    const harness = worktreeHarness()
    const service = createWorktrunkTrigger(harness.deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [{ name: "sidebar-tweak" }] })
    expect(gateFields(stamped).worktrunkRemove).toBeUndefined()
    expect(gateFields(stamped).worktrunkBlocked).toBeUndefined()
    expect(gateFields(stamped).worktrunk).toBe("tier-2")
  })
  test("never opens without a record", async () => {
    const harness = makeTriggerHarness({ directory: WT_DIR })
    const service = createWorktrunkTrigger(harness.deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(gateFields(stamped).worktrunkRemove).toBeUndefined()
  })
  test("a corrupt record reads as unrecorded", async () => {
    const harness = worktreeHarness({ storageGet: () => Promise.resolve("not json") })
    const service = createWorktrunkTrigger(harness.deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(gateFields(stamped).worktrunkRemove).toBeUndefined()
  })
  test("a record whose directory is gone is cleared and never gates", async () => {
    const harness = worktreeHarness({ directoryExists: () => false })
    const service = createWorktrunkTrigger(harness.deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(gateFields(stamped).worktrunkRemove).toBeUndefined()
    expect(harness.cleared).toEqual([`worktrunk:record:${WT_DIR}`])
  })
  test("uncommitted or unpushed work keeps the gate closed and raises the blocked hint", async () => {
    const outputs = [
      `${CLEAN_PUSHED}?? notes.md\n`,
      `${CLEAN_PUSHED} M a\n`,
      `${CLEAN_PUSHED}M  a\n`,
      "## feature/x...origin/feature/x [ahead 1]\n",
      "## feature/x\n",
    ]
    for (const stdout of outputs) {
      const service = createWorktrunkTrigger(worktreeHarness({ gitStatus: gitFake(stdout).exec }).deps)
      const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
      expect(gateFields(stamped).worktrunkRemove).toBeUndefined()
      expect(gateFields(stamped).worktrunkBlocked).toBe(true)
    }
  })
  test("a deleted remote branch counts as pushed and opens the gate", async () => {
    const service = createWorktrunkTrigger(worktreeHarness({ gitStatus: gitFake("## feature/x...origin/feature/x [gone]\n").exec }).deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(gateFields(stamped).worktrunkRemove).toBe(true)
    expect(gateFields(stamped).worktrunkBlocked).toBeUndefined()
  })
  test("git status runs in the recorded worktree once the change is archived", async () => {
    const git = gitFake()
    await createWorktrunkTrigger(worktreeHarness({ gitStatus: git.exec }).deps).stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(git.calls).toEqual([{ args: ["status", "--porcelain=v1", "--branch", "--untracked-files=normal"], cwd: WT_DIR }])
  })
  test("git status never runs while the change is active, unrecorded, or the directory is gone", async () => {
    const git = gitFake()
    const cases = [
      [worktreeHarness({ gitStatus: git.exec }), { kind: "ok", proposals: [{ name: "sidebar-tweak" }] }],
      [makeTriggerHarness({ directory: WT_DIR, gitStatus: git.exec }), { kind: "ok", proposals: [] }],
      [worktreeHarness({ directoryExists: () => false, gitStatus: git.exec }), { kind: "ok", proposals: [] }],
    ] as const
    for (const [harness, snapshot] of cases) {
      const stamped = await createWorktrunkTrigger(harness.deps).stamp(snapshot)
      expect(gateFields(stamped).worktrunkRemove).toBeUndefined()
    }
    expect(git.calls).toEqual([])
  })
  test("a nonzero or rejected git status keeps the gate closed; a rejection also logs", async () => {
    const failing = createWorktrunkTrigger(worktreeHarness({ gitStatus: gitFake("", 128).exec }).deps)
    expect(gateFields(await failing.stamp({ kind: "ok", directory: "/proj", proposals: [] })).worktrunkBlocked).toBe(true)
    const rejecting = worktreeHarness({ gitStatus: () => Promise.reject(new Error("git not found")) })
    const stamped = await createWorktrunkTrigger(rejecting.deps).stamp({ kind: "ok", directory: "/proj", proposals: [] })
    expect(gateFields(stamped).worktrunkBlocked).toBe(true)
    expect(rejecting.warns.map(([message]) => message)).toContain("OpenSpec worktrunk git status failed")
  })
  test("a stale blocked hint is stripped once the gate opens", async () => {
    const stamped = await createWorktrunkTrigger(worktreeHarness().deps).stamp({ kind: "ok", directory: "/proj", proposals: [], worktrunkBlocked: true })
    expect(gateFields(stamped).worktrunkRemove).toBe(true)
    expect("worktrunkBlocked" in stamped).toBe(false)
  })
  test("an inactive integration strips every gate field", async () => {
    const harness = worktreeHarness({ wtOnPath: () => false })
    const service = createWorktrunkTrigger(harness.deps)
    const stamped = await service.stamp({ kind: "ok", directory: "/proj", proposals: [], worktrunkRemove: true, worktrunkBlocked: true })
    expect("worktrunkRemove" in stamped).toBe(false)
    expect("worktrunkBlocked" in stamped).toBe(false)
    expect("worktrunk" in stamped).toBe(false)
  })
})

describe("remove", () => {
  test("refuses when no record exists and never moves", async () => {
    const harness = makeTriggerHarness({ directory: WT_DIR })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(false)
    expect(harness.moved).toHaveLength(0)
  })
  test("tier 2 moves home, runs wt remove, refreshes, and clears the record", async () => {
    const order: string[] = []
    const spawns: { args: string[]; cwd?: string }[] = []
    const harness = worktreeHarness({
      sessionMove: (input) => {
        order.push(`move:${input.directory}`)
        return Promise.resolve(undefined)
      },
      wtExec: (args, options) => {
        order.push("wt")
        spawns.push({ args, cwd: options?.cwd })
        return Promise.resolve({ stdout: '{"branch_outcome":"deleted"}', exitCode: 0 })
      },
      worktreeRefresh: () => {
        order.push("refresh")
        return Promise.resolve()
      },
      storageRemove: (key) => {
        order.push(`clear:${key}`)
        return Promise.resolve()
      },
    })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result).toEqual({ ok: true, message: "Removed worktree JIRA-99-x; branch deleted", pull: { status: "skipped" }, home: CANONICAL })
    expect(order).toEqual([`move:${CANONICAL}`, "wt", "refresh", `clear:worktrunk:record:${WT_DIR}`])
    expect(spawns).toEqual([{ args: ["remove", WT_BRANCH, "-y", "--format", "json"], cwd: CANONICAL }])
  })
  test("tier 1 removes through the host without force", async () => {
    const order: string[] = []
    const harness = worktreeHarness(
      {
        pluginIds: () => Promise.resolve(["worktrunk"]),
        sessionMove: () => {
          order.push("move")
          return Promise.resolve(undefined)
        },
        worktreeRemove: (input) => {
          order.push(`host:${input.directory}:${input.force}`)
          return Promise.resolve()
        },
        storageRemove: (key) => {
          order.push(`clear:${key}`)
          return Promise.resolve()
        },
      },
      "/session/home",
    )
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result).toEqual({ ok: true, message: "Removed worktree JIRA-99-x", pull: { status: "skipped" }, home: "/session/home" })
    expect(order).toEqual(["move", `host:${WT_DIR}:false`, `clear:worktrunk:record:${WT_DIR}`])
    expect(harness.spawns).toHaveLength(0)
  })
  test("an unmerged branch is reported as kept", async () => {
    const harness = worktreeHarness({
      wtExec: () => Promise.resolve({ stdout: '{"branch_outcome":"retained_unmerged"}', exitCode: 0 }),
    })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(true)
    expect(result.message).toBe("Removed worktree JIRA-99-x; branch kept (unmerged commits)")
  })
  test("a missing home directory falls back to the canonical checkout", async () => {
    const harness = worktreeHarness(
      { directoryExists: (directory) => directory !== "/gone" },
      "/gone",
    )
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    if (!result.ok) throw new Error(result.message)
    expect(result.home).toBe(CANONICAL)
    expect(harness.moved).toEqual([{ sessionID: "ses_1", directory: CANONICAL }])
  })
  test("a failed move aborts before any removal and keeps the record", async () => {
    const harness = worktreeHarness({
      sessionMove: () => Promise.reject(new Error("no such session")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(false)
    expect(result.message).toContain("no such session")
    expect(result).not.toHaveProperty("home")
    expect(harness.spawns).toHaveLength(0)
    expect(harness.removed).toHaveLength(0)
    expect(harness.cleared).toHaveLength(0)
  })
  test("wt's dirty refusal keeps the worktree and the record", async () => {
    const harness = worktreeHarness({
      wtExec: () =>
        Promise.resolve({ stdout: "", stderr: "✗ Cannot remove worktree: uncommitted changes", exitCode: 1 }),
    })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(false)
    expect(result.message).toContain("wt remove refused:")
    expect(result.message).toContain("uncommitted changes")
    expect(result).not.toHaveProperty("home")
    expect(harness.cleared).toHaveLength(0)
  })
  test("a missing wt binary surfaces as a failure, not a crash", async () => {
    const harness = worktreeHarness({
      wtExec: () => Promise.reject(new Error("spawn wt ENOENT")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(false)
    expect(result.message).toContain("Worktree removal failed:")
    expect(result.message).toContain("ENOENT")
    expect(result).not.toHaveProperty("home")
    expect(harness.cleared).toHaveLength(0)
  })
  test("an inactive integration refuses removal before reading or moving anything", async () => {
    const harness = worktreeHarness({ wtOnPath: () => false })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(false)
    expect(result.message).toContain("inactive")
    expect(harness.moved).toHaveLength(0)
    expect(harness.spawns).toHaveLength(0)
    expect(harness.removed).toHaveLength(0)
    expect(harness.cleared).toHaveLength(0)
    expect(harness.synthetics).toHaveLength(0)
  })
  test("a failed record cleanup still reports the successful removal", async () => {
    const harness = worktreeHarness({
      storageRemove: () => Promise.reject(new Error("storage gone")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    expect(result.ok).toBe(true)
    expect(harness.warns.map(([message]) => message)).toContain("OpenSpec worktrunk record removal failed")
  })
  test("a home checkout on the default branch announces the pull and runs it in the canonical checkout", async () => {
    const git = jobGit()
    const harness = worktreeHarness({ gitStatus: git.exec }, "/home/jacek/src/repo-main")
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    if (!result.ok) throw new Error(result.message)
    expect(result.pull).toEqual({ status: "pulled" })
    expect(harness.synthetics).toEqual([
      {
        sessionID: "ses_1",
        text: "Executing git pull to refresh upstream changes...",
        description: "Executing git pull to refresh upstream changes...",
      },
    ])
    expect(git.calls).toContainEqual({ args: ["pull", "--no-rebase", "--ff-only"], cwd: CANONICAL, timeoutMs: 30000 })
  })
  test("the removal waits for the pull before resolving", async () => {
    const git = jobGit()
    let finishPull: (value: { stdout: string; exitCode: number }) => void = () => {}
    const pendingPull = new Promise<{ stdout: string; exitCode: number }>((resolve) => {
      finishPull = resolve
    })
    const exec: Exec = (args, options) => (args[0] === "pull" ? pendingPull : git.exec(args, options))
    const service = createWorktrunkTrigger(worktreeHarness({ gitStatus: exec }).deps)
    let settled = false
    const removal = service.remove("ses_1").then((result) => {
      settled = true
      return result
    })
    await Bun.sleep(0)
    expect(settled).toBe(false)
    finishPull({ stdout: "Already up to date.\n", exitCode: 0 })
    const result = await removal
    if (!result.ok) throw new Error(result.message)
    expect(result.pull).toEqual({ status: "pulled" })
  })
  test("a home checkout on any other branch logs and skips", async () => {
    const git = jobGit({ stdout: "## feature/x...origin/feature/x\n", exitCode: 0 })
    const harness = worktreeHarness({ gitStatus: git.exec })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    if (!result.ok) throw new Error(result.message)
    expect(result.pull).toEqual({ status: "skipped" })
    expect(harness.synthetics).toHaveLength(0)
    expect(git.calls.filter((call) => call.args[0] === "pull")).toHaveLength(0)
    expect(harness.warns).toEqual([["OpenSpec worktrunk upstream refresh skipped", expect.any(Error)]])
  })
  test("an undetectable default branch logs and never pulls", async () => {
    const cases = [
      jobGit({ stdout: "## develop...origin/develop\n", exitCode: 0 }, { stdout: "", exitCode: 1 }),
      jobGit({ stdout: "## develop...origin/develop\n", exitCode: 0 }, { stdout: "\n", exitCode: 0 }),
      jobGit({ stdout: "fatal: not a git repository\n", exitCode: 128 }),
      jobGit({ stdout: "", exitCode: 0 }),
    ]
    for (const git of cases) {
      const harness = worktreeHarness({ gitStatus: git.exec })
      const service = createWorktrunkTrigger(harness.deps)
      const result = await service.remove("ses_1")
      if (!result.ok) throw new Error(result.message)
      expect(result.pull).toEqual({ status: "skipped" })
      expect(harness.synthetics).toHaveLength(0)
      expect(git.calls.filter((call) => call.args[0] === "pull")).toHaveLength(0)
      expect(harness.warns.map(([message]) => message)).toContain("OpenSpec worktrunk upstream refresh failed")
    }
  })
  test("thrown gate checks log, skip, and never reject a successful removal", async () => {
    for (const failingCall of ["status", "symbolic-ref"]) {
      const git = jobGit()
      const exec: Exec = (args, options) =>
        args[0] === failingCall ? Promise.reject(new Error(`${failingCall} failed`)) : git.exec(args, options)
      const harness = worktreeHarness({ gitStatus: exec })
      const result = await createWorktrunkTrigger(harness.deps).remove("ses_1")
      if (!result.ok) throw new Error(result.message)
      expect(result.pull).toEqual({ status: "skipped" })
      expect(git.calls.filter((call) => call.args[0] === "pull")).toHaveLength(0)
      expect(harness.warns.map(([message]) => message)).toContain("OpenSpec worktrunk upstream refresh failed")
    }
  })
  test("a failed pull posts a follow-up carrying the first stderr line", async () => {
    const git = jobGit(undefined, undefined, {
      stdout: "",
      stderr: "fatal: Not possible to fast-forward, aborting.\nhint: Pull anyway",
      exitCode: 128,
    })
    const harness = worktreeHarness({ gitStatus: git.exec })
    const service = createWorktrunkTrigger(harness.deps)
    const result = await service.remove("ses_1")
    if (!result.ok) throw new Error(result.message)
    expect(result.pull).toEqual({
      status: "failed",
      error: "git pull failed: fatal: Not possible to fast-forward, aborting.",
    })
    expect(harness.synthetics).toHaveLength(2)
    expect(harness.synthetics[1]).toEqual({
      sessionID: "ses_1",
      text: "git pull failed: fatal: Not possible to fast-forward, aborting.",
      description: "git pull failed",
    })
  })
  test("a timed-out pull returns and announces the exact timeout error", async () => {
    const git = jobGit(undefined, undefined, { stdout: "", stderr: "timed out", exitCode: -1 })
    const harness = worktreeHarness({ gitStatus: git.exec })
    const result = await createWorktrunkTrigger(harness.deps).remove("ses_1")
    if (!result.ok) throw new Error(result.message)
    expect(result.pull).toEqual({ status: "failed", error: "git pull timed out after 30s" })
    expect(harness.synthetics[1]).toEqual({
      sessionID: "ses_1",
      text: "git pull timed out after 30s",
      description: "git pull failed",
    })
  })
  test("a thrown pull execution returns and announces a failed outcome", async () => {
    const git = jobGit()
    const exec: Exec = (args, options) =>
      args[0] === "pull" ? Promise.reject(new Error("spawn git ENOENT")) : git.exec(args, options)
    const harness = worktreeHarness({ gitStatus: exec })
    const result = await createWorktrunkTrigger(harness.deps).remove("ses_1")
    if (!result.ok) throw new Error(result.message)
    expect(result.pull).toEqual({ status: "failed", error: "git pull failed: spawn git ENOENT" })
    expect(harness.synthetics[1]).toEqual({
      sessionID: "ses_1",
      text: "git pull failed: spawn git ENOENT",
      description: "git pull failed",
    })
  })
  test("a tier-1 removal refreshes too", async () => {
    const git = jobGit()
    const harness = worktreeHarness({ pluginIds: () => Promise.resolve(["worktrunk"]), gitStatus: git.exec })
    const service = createWorktrunkTrigger(harness.deps)
    expect((await service.remove("ses_1")).ok).toBe(true)
    await Bun.sleep(0)
    expect(harness.synthetics).toHaveLength(1)
    expect(git.calls.filter((call) => call.args[0] === "pull")).toHaveLength(1)
  })
  test("a refused removal never starts the refresh job", async () => {
    const git = jobGit()
    const harness = worktreeHarness({
      gitStatus: git.exec,
      wtExec: () => Promise.resolve({ stdout: "", stderr: "uncommitted changes", exitCode: 1 }),
    })
    const service = createWorktrunkTrigger(harness.deps)
    expect((await service.remove("ses_1")).ok).toBe(false)
    await Bun.sleep(0)
    expect(git.calls).toHaveLength(0)
    expect(harness.synthetics).toHaveLength(0)
  })
  test("a failed notice still pulls and logs", async () => {
    const git = jobGit()
    const harness = worktreeHarness({
      gitStatus: git.exec,
      sessionSynthetic: () => Promise.reject(new Error("inbox down")),
    })
    const service = createWorktrunkTrigger(harness.deps)
    expect((await service.remove("ses_1")).ok).toBe(true)
    await Bun.sleep(0)
    expect(git.calls.filter((call) => call.args[0] === "pull")).toHaveLength(1)
    expect(harness.warns.map(([message]) => message)).toContain("OpenSpec worktrunk pull notice failed")
  })
})

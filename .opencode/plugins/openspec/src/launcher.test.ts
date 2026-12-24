import { describe, expect, test } from "bun:test"
import { createReadyActionLauncher, launchAction, promptPayload } from "./launcher.ts"
import type { LauncherDeps, LauncherPromptInput, ModelCommit, ReadyAction } from "./launcher.ts"

const APPLY: ReadyAction = { verb: "apply", skillId: "openspec-apply-change" }
const ARCHIVE: ReadyAction = { verb: "archive", skillId: "openspec-archive-change" }

// Spec scenarios: openspec/changes/fix-ready-click-model/specs/proposal-sidebar/spec.md —
// the pure mapping/payload, the queue/dedupe discipline and the model commit, spy-driven
// (AGENTS.md rule).

describe("launchAction", () => {
  test("the three ready states map to their verb and bundled skill", () => {
    expect(launchAction("ready-to-apply")).toEqual({ verb: "apply", skillId: "openspec-apply-change" })
    expect(launchAction("ready-for-verification")).toEqual({ verb: "verify", skillId: "openspec-verify-change" })
    expect(launchAction("ready-to-archive")).toEqual({ verb: "archive", skillId: "openspec-archive-change" })
  })

  test("every other state launches nothing", () => {
    for (const state of ["drafting", "proposing", "applying", "verifying", "archiving", "exploring"] as const) {
      expect(launchAction(state)).toBeUndefined()
    }
  })
})

describe("promptPayload", () => {
  test("text names the change; the bundled skill rides as the attachment", () => {
    expect(promptPayload({ verb: "archive", skillId: "openspec-archive-change" }, "add-ci")).toEqual({
      text: "openspec archive add-ci",
      skills: [{ id: "openspec-archive-change" }],
    })
  })
})

const harness = (respond: (input: LauncherPromptInput) => Promise<unknown> = () => Promise.resolve({})) => {
  const prompts: LauncherPromptInput[] = []
  const commits: ModelCommit[] = []
  const notices: string[] = []
  let sessionStatus: "idle" | "running" = "idle"
  const deps = (): LauncherDeps => ({
    sessionID: "ses-1",
    prompt: (input) => {
      prompts.push(input)
      return respond(input)
    },
    status: () => sessionStatus,
    model: () => ({ providerID: "anthropic", modelID: "claude-haiku", variant: "fast" }),
    switchModel: (input) => {
      commits.push(input)
      return Promise.resolve()
    },
    notify: (message) => {
      notices.push(message)
    },
  })
  return { prompts, commits, notices, deps, setStatus: (status: "idle" | "running") => { sessionStatus = status } }
}

describe("createReadyActionLauncher", () => {
  test("idle and unqueued sends immediately, without a delivery mode", async () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("idle")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([
      { sessionID: "ses-1", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] },
    ])
  })

  test("running queues once per (verb, change) pair, including after acceptance", async () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([
      {
        sessionID: "ses-1",
        text: "openspec apply add-ci",
        skills: [{ id: "openspec-apply-change" }],
        delivery: "queue",
      },
    ])
  })

  test("a rejected queued launch retries on the next idle click", async () => {
    let rejectQueue!: (reason?: unknown) => void
    const queuedRequest = new Promise<unknown>((_, reject) => { rejectQueue = reject })
    let calls = 0
    const { prompts, notices, deps, setStatus } = harness(() => {
      calls++
      return calls === 1 ? queuedRequest : Promise.resolve({})
    })
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    rejectQueue(new Error("queue rejected"))
    await expect(queuedRequest).rejects.toThrow("queue rejected")
    await Bun.sleep(0)
    setStatus("idle")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toEqual({ sessionID: "ses-1", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] })
    expect(notices).toEqual([])
  })

  test("a stale rejection preserves a newer queued launch", async () => {
    const requests: Promise<unknown>[] = []
    const rejections: ((reason?: unknown) => void)[] = []
    const { prompts, deps, setStatus } = harness(() => {
      const request = new Promise<unknown>((_, reject) => { rejections.push(reject) })
      requests.push(request)
      return request
    })
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    setStatus("idle")
    launcher(APPLY, "add-ci") // expire the older request without launching
    setStatus("running")
    launcher(APPLY, "add-ci") // queue a newer request for the same pair
    rejections[0](new Error("stale rejection"))
    await expect(requests[0]).rejects.toThrow("stale rejection")
    await Bun.sleep(0)
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toHaveLength(2)
  })

  test("an idle click on a still-keyed pair no-ops and expires the key", async () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    setStatus("idle")
    launcher(APPLY, "add-ci") // the queued launch survives the idle reading
    expect(prompts).toHaveLength(1)
    launcher(APPLY, "add-ci") // the key was stale: the next click sends
    await Bun.sleep(0)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toEqual({ sessionID: "ses-1", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] })
  })

  test("a different pair still queues while one is queued", async () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    launcher(ARCHIVE, "add-auth")
    await Bun.sleep(0)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toEqual({
      sessionID: "ses-1",
      text: "openspec archive add-auth",
      skills: [{ id: "openspec-archive-change" }],
      delivery: "queue",
    })
  })

  test("no-op when the session is missing", async () => {
    const { prompts, commits, notices, deps } = harness()
    const missing = createReadyActionLauncher({ ...deps(), sessionID: undefined })
    const empty = createReadyActionLauncher({ ...deps(), sessionID: "" })
    missing(APPLY, "add-ci")
    empty(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(commits).toEqual([])
    expect(notices).toEqual([])
  })

  test("no-op when the host has no session prompt (older than the devDep contract)", async () => {
    const { prompts, commits, notices, deps } = harness()
    const launcher = createReadyActionLauncher({ ...deps(), prompt: undefined })
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(commits).toEqual([])
    expect(notices).toEqual([])
  })

  test("the selected model is committed before the turn starts", async () => {
    const { prompts, commits, deps } = harness()
    const launcher = createReadyActionLauncher(deps())
    launcher(APPLY, "add-ci")
    expect(commits).toEqual([
      { sessionID: "ses-1", model: { id: "claude-haiku", providerID: "anthropic", variant: "fast" } },
    ])
    expect(prompts).toEqual([])
    await Bun.sleep(0)
    expect(prompts).toHaveLength(1)
  })

  test("a queued launch commits at click time", async () => {
    const { prompts, commits, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    expect(commits).toHaveLength(1)
    expect(prompts).toEqual([])
    await Bun.sleep(0)
    expect(prompts).toEqual([
      {
        sessionID: "ses-1",
        text: "openspec apply add-ci",
        skills: [{ id: "openspec-apply-change" }],
        delivery: "queue",
      },
    ])
  })

  test("no selected model launches without a commit", async () => {
    const { prompts, commits, notices, deps } = harness()
    const launcher = createReadyActionLauncher({ ...deps(), model: () => undefined })
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(commits).toEqual([])
    expect(prompts).toHaveLength(1)
    expect(notices).toEqual([])
  })

  test("a host without the model selection refuses the launch", async () => {
    const { prompts, commits, notices, deps } = harness()
    const launcher = createReadyActionLauncher({ ...deps(), model: undefined })
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(commits).toEqual([])
    expect(notices).toHaveLength(1)
    expect(notices[0]).toContain("/update")
  })

  test("a host without the model commit refuses the launch", async () => {
    const { prompts, commits, notices, deps } = harness()
    const launcher = createReadyActionLauncher({ ...deps(), switchModel: undefined })
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(commits).toEqual([])
    expect(notices).toHaveLength(1)
    expect(notices[0]).toContain("/update")
  })

  test("a failing commit refuses the launch and surfaces the error", async () => {
    const { prompts, notices, deps } = harness()
    const launcher = createReadyActionLauncher({
      ...deps(),
      switchModel: () => Promise.reject(new Error("commit failed")),
    })
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(notices).toEqual(["commit failed"])
  })

  test("the next click retries a failed commit", async () => {
    let calls = 0
    const { prompts, commits, notices, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher({
      ...deps(),
      switchModel: (input) => {
        commits.push(input)
        calls++
        return calls === 1 ? Promise.reject(new Error("commit failed")) : Promise.resolve()
      },
    })
    setStatus("running")
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(prompts).toEqual([])
    expect(notices).toEqual(["commit failed"])
    launcher(APPLY, "add-ci")
    await Bun.sleep(0)
    expect(calls).toBe(2)
    expect(prompts).toHaveLength(1)
  })
})

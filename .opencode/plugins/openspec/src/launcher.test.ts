import { describe, expect, test } from "bun:test"
import { createReadyActionLauncher, launchAction, promptPayload } from "./launcher.ts"
import type { LauncherDeps, LauncherPromptInput, ReadyAction } from "./launcher.ts"

const APPLY: ReadyAction = { verb: "apply", skillId: "openspec-apply-change" }
const ARCHIVE: ReadyAction = { verb: "archive", skillId: "openspec-archive-change" }

// Spec scenarios: openspec/changes/click-on-ready-action/specs/proposal-sidebar/spec.md —
// the pure mapping/payload and the queue/dedupe discipline, spy-driven (AGENTS.md rule).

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
  let sessionStatus: "idle" | "running" = "idle"
  const deps = (): LauncherDeps => ({
    sessionID: "ses-1",
    prompt: (input) => {
      prompts.push(input)
      return respond(input)
    },
    status: () => sessionStatus,
  })
  return { prompts, deps, setStatus: (status: "idle" | "running") => { sessionStatus = status } }
}

describe("createReadyActionLauncher", () => {
  test("idle and unqueued sends immediately, without a delivery mode", () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("idle")
    launcher(APPLY, "add-ci")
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
    const { prompts, deps, setStatus } = harness(() => {
      calls++
      return calls === 1 ? queuedRequest : Promise.resolve({})
    })
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    rejectQueue(new Error("queue rejected"))
    await expect(queuedRequest).rejects.toThrow("queue rejected")
    setStatus("idle")
    launcher(APPLY, "add-ci")
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toEqual({ sessionID: "ses-1", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] })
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
    setStatus("idle")
    launcher(APPLY, "add-ci") // expire the older request without launching
    setStatus("running")
    launcher(APPLY, "add-ci") // queue a newer request for the same pair
    rejections[0](new Error("stale rejection"))
    await expect(requests[0]).rejects.toThrow("stale rejection")
    launcher(APPLY, "add-ci")
    expect(prompts).toHaveLength(2)
  })

  test("an idle click on a still-keyed pair no-ops and expires the key", () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    setStatus("idle")
    launcher(APPLY, "add-ci") // the queued launch survives the idle reading
    expect(prompts).toHaveLength(1)
    launcher(APPLY, "add-ci") // the key was stale: the next click sends
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toEqual({ sessionID: "ses-1", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] })
  })

  test("a different pair still queues while one is queued", () => {
    const { prompts, deps, setStatus } = harness()
    const launcher = createReadyActionLauncher(deps())
    setStatus("running")
    launcher(APPLY, "add-ci")
    launcher(ARCHIVE, "add-auth")
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toEqual({
      sessionID: "ses-1",
      text: "openspec archive add-auth",
      skills: [{ id: "openspec-archive-change" }],
      delivery: "queue",
    })
  })

  test("no-op when the session is missing", () => {
    const { prompts, deps } = harness()
    const missing = createReadyActionLauncher({ ...deps(), sessionID: undefined })
    const empty = createReadyActionLauncher({ ...deps(), sessionID: "" })
    missing(APPLY, "add-ci")
    empty(APPLY, "add-ci")
    expect(prompts).toEqual([])
  })

  test("no-op when the host has no session prompt (older than the devDep contract)", () => {
    const { deps } = harness()
    const launcher = createReadyActionLauncher({ ...deps(), prompt: undefined })
    launcher(APPLY, "add-ci")
  })
})

import { describe, expect, test } from "bun:test"
import { APPLY_SKILL_NAME, createApplyBinder, createSessionEventRouter, createSkillEventHandler, matchChangeArg } from "./apply.ts"
import type { SkillEvent } from "./apply.ts"

// Observed live payload from the runtime verification (task 2.1): this repo's absolute
// path and the session the skill was activated in.
const DIRECTORY = "/home/jacek/src/opencode-openspec-plugin.feature-8-wrap-up"
const SESSION_ID = "ses_d7e97a081ffeHXCMOFSbx7YjEp"

describe("matchChangeArg", () => {
  test("a status command yields the --change name, quotes stripped", () => {
    expect(matchChangeArg('openspec status --change "simplify-apply-label" --json')).toBe("simplify-apply-label")
  })

  test("an instructions apply command accepts --change=value", () => {
    expect(matchChangeArg("openspec instructions apply --change=simplify-apply-label --json")).toBe(
      "simplify-apply-label",
    )
  })

  test("the first openspec --change in a compound command wins", () => {
    expect(matchChangeArg("git status && openspec status --change first --json && openspec status --change second")).toBe(
      "first",
    )
  })

  test("openspec commands without --change do not bind", () => {
    expect(matchChangeArg("openspec list --json")).toBeUndefined()
  })

  test("non-openspec commands do not bind", () => {
    expect(matchChangeArg("git status --change simplify-apply-label")).toBeUndefined()
  })

  test("a flag-looking --change value does not bind", () => {
    expect(matchChangeArg("openspec status --change --json")).toBeUndefined()
  })
})

describe("createSkillEventHandler", () => {
  const harness = (resolve: (sessionID: string) => Promise<string> = () => Promise.resolve(DIRECTORY)) => {
    const marked: string[] = []
    const errors: unknown[] = []
    const sessionIDs: string[] = []
    return {
      marked,
      errors,
      sessionIDs,
      handler: createSkillEventHandler({
        directory: DIRECTORY,
        sessionDirectory: (sessionID) => {
          sessionIDs.push(sessionID)
          return resolve(sessionID)
        },
        markApply: (sessionID) => marked.push(sessionID),
        onError: (error) => errors.push(error),
      }),
    }
  }

  const activation = (name: string = APPLY_SKILL_NAME): SkillEvent => ({
    type: "session.skill.activated",
    data: { sessionID: SESSION_ID, id: name, name, text: "# skill" },
  })

  test("an openspec-apply-change activation in the project directory marks the session", async () => {
    const { handler, marked, sessionIDs } = harness()
    await handler({ ...activation(), location: { directory: DIRECTORY } })
    expect(marked).toEqual([SESSION_ID])
    expect(sessionIDs).toEqual([])
  })

  test("another skill's activation is ignored", async () => {
    const { handler, marked } = harness()
    await handler({ ...activation("openspec-propose"), location: { directory: DIRECTORY } })
    expect(marked).toEqual([])
  })

  test("an activation in another project directory is ignored", async () => {
    const { handler, marked, sessionIDs } = harness()
    await handler({ ...activation(), location: { directory: "/somewhere/else" } })
    expect(marked).toEqual([])
    expect(sessionIDs).toEqual([])
  })

  test("a missing location falls back to the owning session's directory", async () => {
    const { handler, marked, sessionIDs } = harness()
    await handler(activation())
    expect(marked).toEqual([SESSION_ID])
    expect(sessionIDs).toEqual([SESSION_ID])
  })

  test("a fallback outside the project is ignored", async () => {
    const { handler, marked } = harness(() => Promise.resolve("/somewhere/else"))
    await handler(activation())
    expect(marked).toEqual([])
  })

  test("a session lookup failure is reported and never blocks the activation", async () => {
    const failure = new Error("session unavailable")
    const { handler, marked, errors } = harness(() => Promise.reject(failure))
    await handler(activation())
    expect(errors).toEqual([failure])
    expect(marked).toEqual([])
  })

  test("a re-activation marks again, letting the poller reset the binding", async () => {
    const { handler, marked } = harness()
    await handler({ ...activation(), location: { directory: DIRECTORY } })
    await handler({ ...activation(), location: { directory: DIRECTORY } })
    expect(marked).toEqual([SESSION_ID, SESSION_ID])
  })
})

describe("createApplyBinder", () => {
  test("binds the session to the --change name it sees", () => {
    const bound: Array<[string, string]> = []
    const binder = createApplyBinder({ bindApply: (sessionID, name) => bound.push([sessionID, name]) })
    binder("ses-1", 'openspec instructions apply --change "simplify-apply-label" --json')
    expect(bound).toEqual([["ses-1", "simplify-apply-label"]])
  })

  test("non-openspec or change-less commands never bind", () => {
    const bound: Array<[string, string]> = []
    const binder = createApplyBinder({ bindApply: (sessionID, name) => bound.push([sessionID, name]) })
    binder("ses-1", "git status --change simplify-apply-label")
    binder("ses-1", "openspec list --json")
    expect(bound).toEqual([])
  })
})

describe("createSessionEventRouter", () => {
  test("routes activations to the skill handler and execution outcomes to liveness", () => {
    const skills: string[] = []
    const started: string[] = []
    const ended: string[] = []
    const router = createSessionEventRouter({
      onSkillEvent: async (event) => {
        skills.push(event.data.sessionID)
      },
      onExecutionStarted: (sessionID) => started.push(sessionID),
      onExecutionEnded: (sessionID) => ended.push(sessionID),
    })
    router({
      type: "session.skill.activated",
      data: { sessionID: SESSION_ID, id: APPLY_SKILL_NAME, name: APPLY_SKILL_NAME, text: "" },
    })
    router({ type: "session.execution.started", data: { sessionID: "ses-1" } })
    router({ type: "session.execution.succeeded", data: { sessionID: "ses-2" } })
    router({ type: "session.execution.failed", data: { sessionID: "ses-3" } })
    router({ type: "session.execution.interrupted", data: { sessionID: "ses-4" } })
    expect(skills).toEqual([SESSION_ID])
    expect(started).toEqual(["ses-1"])
    expect(ended).toEqual(["ses-2", "ses-3", "ses-4"])
  })
})

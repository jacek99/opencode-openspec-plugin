// Sidebar click-to-prompt: maps a row's ready state to the bundled lifecycle skill a
// click should run, and owns the click handler's queue discipline. The panel stays a
// launcher — it never mutates OpenSpec data itself, it starts a session turn.

import type { ProposalState } from "./state.ts"

/** The lifecycle action a ready row launches: the verb names the turn's text, the skill
 * id is the bundled lifecycle skill attached to it. */
export type ReadyAction = {
  readonly verb: "apply" | "verify" | "archive"
  readonly skillId: string
}

const READY_ACTIONS: Partial<Record<ProposalState, ReadyAction>> = {
  "ready-to-apply": { verb: "apply", skillId: "openspec-apply-change" },
  "ready-for-verification": { verb: "verify", skillId: "openspec-verify-change" },
  "ready-to-archive": { verb: "archive", skillId: "openspec-archive-change" },
}

/** The action a ready row launches, or undefined for every other state. */
export function launchAction(state: ProposalState): ReadyAction | undefined {
  return READY_ACTIONS[state]
}

/** The subset of the host's SessionPromptInput a click sends: the session, text naming
 * the clicked row's change, the bundled skill attached, and the queue mode only when
 * the session is mid-turn. */
export type LauncherPromptInput = {
  readonly sessionID: string
  readonly text: string
  readonly skills: ReadonlyArray<{ readonly id: string }>
  readonly delivery?: "queue"
}

/** The prompt's selected model; mirrors the host's `ui.model.current()` result. */
export type PromptModel = {
  readonly providerID: string
  readonly modelID: string
  readonly variant?: string
}

/** The model commit; mirrors the host's `session.switchModel` input. */
export type ModelCommit = {
  readonly sessionID: string
  readonly model: {
    readonly id: string
    readonly providerID: string
    readonly variant?: string
  }
}

/** The turn payload a click sends: `openspec <verb> <name>` with the skill attached. */
export function promptPayload(action: ReadyAction, changeName: string) {
  return { text: `openspec ${action.verb} ${changeName}`, skills: [{ id: action.skillId }] }
}

/** What the launcher needs from the slot closure: the session the turn runs in, the
 * host prompt call (absent on a host older than the devDep contract), the click-time
 * session status read, the prompt's model selection (absent on a host that cannot
 * carry it), the session model commit (absent on the same hosts) and the sink for the
 * refusal notice. Structural so spy tests drive it without a host. */
export type LauncherDeps = {
  readonly sessionID: string | undefined
  readonly prompt: ((input: LauncherPromptInput) => Promise<unknown>) | undefined
  readonly status: (sessionID: string) => "idle" | "running"
  readonly model: (() => PromptModel | undefined) | undefined
  readonly switchModel: ((input: ModelCommit) => Promise<unknown>) | undefined
  readonly notify: (message: string) => void
}

/** The panel's click handler for a resolved ready action: sends immediately when idle
 * and the pair has no queued launch; queues (delivery: "queue") once per
 * (verb, change) pair while running; an idle click on a still-keyed pair no-ops and
 * expires just that key — an idle reading can precede the host's queue flush, so a
 * keyed pair is treated as still queued. The turn runs on the model selected in the
 * prompt: the click commits that model to the session before the prompt goes out, and
 * a host that cannot carry the selection starts no turn at all. */
export function createReadyActionLauncher(deps: LauncherDeps) {
  const queued = new Map<string, Promise<unknown>>()
  return (action: ReadyAction, changeName: string): void => {
    const prompt = deps.prompt
    const model = deps.model
    const switchModel = deps.switchModel
    if (deps.sessionID === undefined || deps.sessionID === "" || prompt === undefined) return
    // A host that cannot carry the selection starts no turn: the launch would run on
    // the previous turn's model, which is the waste this guards against.
    if (model === undefined || switchModel === undefined) {
      deps.notify("This OpenCode build cannot carry the prompt's model selection. Run /update to update OpenCode.")
      return
    }
    const sessionID = deps.sessionID
    const key = `${action.verb}:${changeName}`
    // The commit is awaited before the prompt: the server reads the session's model
    // when the turn starts, so a commit racing the prompt could lose.
    const launch = async (input: LauncherPromptInput): Promise<unknown> => {
      const selection = model()
      if (selection !== undefined) {
        try {
          await switchModel({
            sessionID,
            model: { id: selection.modelID, providerID: selection.providerID, variant: selection.variant },
          })
        } catch (error) {
          deps.notify(error instanceof Error ? error.message : String(error))
          throw error
        }
      }
      return prompt(input)
    }
    if (deps.status(sessionID) === "running") {
      if (queued.has(key)) return
      const request = launch({ sessionID, ...promptPayload(action, changeName), delivery: "queue" })
      queued.set(key, request)
      // A failed launch deliberately shows nothing (no click-feedback surface is a
      // non-goal); the next click retries. Identity protects a newer request for this key.
      void request.catch(() => {
        if (queued.get(key) === request) queued.delete(key)
      })
      return
    }
    if (queued.has(key)) {
      queued.delete(key)
      return
    }
    void launch({ sessionID, ...promptPayload(action, changeName) }).catch(() => {})
  }
}

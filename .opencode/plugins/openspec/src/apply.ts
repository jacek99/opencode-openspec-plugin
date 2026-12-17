// Apply-skill detection. Routes openspec-apply-change activations and session execution
// events, and extracts the first `--change` name from openspec commands; the poller owns
// the per-session mark state.
// shortcut: host-shell commands never bind (that path has no sessionID); wrapped or
// full-path invocations (npx/bunx//usr/bin/openspec) never bind either. Such sessions
// rest at "Ready to apply" and never show a false "Applying...".

import { commandSegments, tokens } from "./archive.ts"

export const APPLY_SKILL_NAME = "openspec-apply-change"

// Structural slice of the host's session.skill.activated event.
export type SkillEvent = {
  readonly type: "session.skill.activated"
  readonly location?: { readonly directory: string }
  readonly data: { readonly sessionID: string; readonly id: string; readonly name: string; readonly text: string }
}

/** First `--change <name>` value in an `openspec ...` command segment, else undefined. */
export function matchChangeArg(command: string): string | undefined {
  for (const segment of commandSegments(command)) {
    const parts = tokens(segment)
    if (parts[0] !== "openspec") continue
    const name = changeArgTokens(parts)
    if (name !== undefined) return name
  }
  return undefined
}

const changeArgTokens = (parts: string[]): string | undefined => {
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]
    if (part === "--change" || part.startsWith("--change=")) {
      const value = part === "--change" ? parts[i + 1] : part.slice("--change=".length)
      return value !== undefined && value !== "" && !value.startsWith("-") ? value : undefined
    }
  }
  return undefined
}

/** Bind an apply-marked session to the change named by its first `--change` command. */
export function createApplyBinder({ bindApply }: { bindApply: (sessionID: string, name: string) => void }) {
  return (sessionID: string, command: string): void => {
    const name = matchChangeArg(command)
    if (name !== undefined) bindApply(sessionID, name)
  }
}

// Structural slice of the host's session.execution.* events; every variant carries sessionID.
export type ExecutionEvent = {
  readonly type: "session.execution.started" | "session.execution.succeeded" | "session.execution.failed" | "session.execution.interrupted"
  readonly data: { readonly sessionID: string }
}

/**
 * Dispatch host session events: activations to the skill handler, execution events to the
 * poller's liveness tracking. Succeeded, failed, and interrupted all close the open execution.
 */
export function createSessionEventRouter({
  onSkillEvent,
  onExecutionStarted,
  onExecutionEnded,
}: {
  onSkillEvent: (event: SkillEvent) => void | Promise<void>
  onExecutionStarted: (sessionID: string) => void
  onExecutionEnded: (sessionID: string) => void
}) {
  return (event: SkillEvent | ExecutionEvent): void => {
    switch (event.type) {
      case "session.skill.activated":
        void onSkillEvent(event)
        break
      case "session.execution.started":
        onExecutionStarted(event.data.sessionID)
        break
      case "session.execution.succeeded":
      case "session.execution.failed":
      case "session.execution.interrupted":
        onExecutionEnded(event.data.sessionID)
        break
      default:
        event satisfies never
    }
  }
}

/**
 * Route openspec-apply-change activations into the poller's apply-mark state, ignoring
 * every other skill and other projects' activations. The callback never rejects: session
 * lookup failures go to onError, so the activation is observed regardless. A missing
 * location falls back to the owning session's directory.
 */
export function createSkillEventHandler({
  directory,
  sessionDirectory,
  markApply,
  onError,
}: {
  directory: string
  sessionDirectory: (sessionID: string) => Promise<string>
  markApply: (sessionID: string) => void
  onError: (error: unknown) => void
}) {
  return async (event: SkillEvent): Promise<void> => {
    try {
      if (event.data.name !== APPLY_SKILL_NAME) return
      const eventDirectory = event.location?.directory ?? (await sessionDirectory(event.data.sessionID))
      if (eventDirectory !== directory) return
      markApply(event.data.sessionID)
    } catch (error) {
      onError(error)
    }
  }
}

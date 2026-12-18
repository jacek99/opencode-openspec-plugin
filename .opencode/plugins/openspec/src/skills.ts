// Lifecycle-skill detection. Reads the lifecycle skills selected on each admitted prompt
// (session.hook("prompt")) and extracts the first change name from openspec commands
// (`new change` positional or `--change`); the poller owns the per-session mark state.
// shortcut: host-shell commands never bind (that path has no sessionID); wrapped or
// full-path invocations (npx/bunx//usr/bin/openspec) never bind either. Such sessions
// rest at their durable ladder state and never show a false live phase.

import { commandSegments, tokens } from "./archive.ts"

// The phase an activation drives. Archive skills are deliberately absent: they run
// `openspec instructions archive --change`, which matchArchiveStart (archive.ts)
// already turns into archiving marks.
export type Phase = "exploring" | "proposing" | "applying" | "verifying"

// Eight activation-driven skills map to four phases; openspec-sync-specs, -onboard,
// and the openspec router are maintenance flows with no lifecycle state and no entry.
export const SKILL_PHASES: Record<string, Phase> = {
  "openspec-explore": "exploring",
  "openspec-propose": "proposing",
  "openspec-new-change": "proposing",
  "openspec-ff-change": "proposing",
  "openspec-continue-change": "proposing",
  "openspec-update-change": "proposing",
  "openspec-apply-change": "applying",
  "openspec-verify-change": "verifying",
}

// Structural slice of the host's session.hook("prompt") event: just the session and the
// skills the user selected for this message. Hook events are location-scoped (they run
// after the session's location plugins are ready), so no directory check is needed.
export type PromptEvent = {
  readonly sessionID: string
  readonly prompt: { readonly skills?: ReadonlyArray<{ readonly id: string }> }
}

// The only `openspec new change` options that consume the following token as their value.
const NEW_VALUE_OPTIONS = new Set(["--schema", "--store"])

/** First change name in an `openspec ...` command segment: `new change <name>` positional
 * or `--change <name>` / `--change=<name>`, with whether the command creates the change. */
export function matchChangeArg(command: string): { name: string; created: boolean } | undefined {
  for (const segment of commandSegments(command)) {
    const parts = tokens(segment)
    if (parts[0] !== "openspec") continue
    const positional = newChangeNameTokens(parts)
    if (positional !== undefined) return { name: positional, created: true }
    const flagged = changeArgTokens(parts)
    if (flagged !== undefined) return { name: flagged, created: false }
  }
  return undefined
}

// `openspec new change <name> [flags]` — the name is positional; value-taking flags
// consume their argument so a schema id can never bind.
const newChangeNameTokens = (parts: string[]): string | undefined => {
  if (parts[1] !== "new" || parts[2] !== "change") return undefined
  for (let i = 3; i < parts.length; i++) {
    const part = parts[i]
    if (part.startsWith("-")) {
      if (NEW_VALUE_OPTIONS.has(part)) i++
      continue
    }
    return part === "" ? undefined : part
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

/** Bind a marked session to the change named by its first name-bearing openspec command;
 * a `new change` command first promotes the mark to proposing — creating a change is
 * proposing, whatever the session was doing before. */
export function createSessionBinder({
  bind,
  markSkill,
}: {
  bind: (sessionID: string, name: string) => void
  markSkill?: (sessionID: string, phase: Phase) => void
}) {
  return (sessionID: string, command: string): void => {
    const change = matchChangeArg(command)
    if (change === undefined) return
    if (change.created) markSkill?.(sessionID, "proposing")
    bind(sessionID, change.name)
  }
}

/**
 * Route a prompt's selected lifecycle skills into the poller's mark state: the last
 * lifecycle id in the message wins (the newest intent). Unknown, maintenance, and
 * archive skills leave the mark alone — archive phases come from archive commands
 * (matchArchiveStart in archive.ts), not from selections.
 */
export function createPromptHandler({ markSkill }: { markSkill: (sessionID: string, phase: Phase) => void }) {
  return (event: PromptEvent): void => {
    let phase: Phase | undefined
    for (const skill of event.prompt.skills ?? []) phase = SKILL_PHASES[skill.id] ?? phase
    if (phase !== undefined) markSkill(event.sessionID, phase)
  }
}

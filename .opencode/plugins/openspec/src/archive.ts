// Archive command detection. Pure string matching against shell command lines the
// openspec skills run. shortcut: only bare `openspec`/`mv` invocations are matched;
// wrapper-prefixed forms (npx/bunx) are missed and self-correct via the 10s poll.

export type ArchiveStart = { readonly kind: "named"; readonly name: string } | { readonly kind: "all" }
export type ArchiveEnd = { readonly kind: "classic" } | { readonly kind: "move" }

// The only openspec archive options that consume the following token as their value
// (verified against openspec 2.4.1 dist/cli/index.js; -y/--yes/--json/--skip-specs/--no-validate are boolean).
const VALUE_OPTIONS = new Set(["--store"])

const FD_DUPLICATION = /^\d*[<>]&(?:\d+|-)$/

export function tokens(command: string): string[] {
  return (command.match(/"[^"]*"|'[^']*'|\S+/g) ?? [])
    .filter((token) => !FD_DUPLICATION.test(token))
    .map((token) =>
      token.length > 1 && ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'")))
        ? token.slice(1, -1)
        : token,
    )
}

// Shell reserved words that can precede a command inside the compound forms the skills run.
const LEADING_RESERVED = /^(?:\s*(?:if|then|elif|else|while|until|do)(?=\s))+/

// Split on unquoted control operators, preserving quoted text and backslash escapes.
// Not a shell parser: substitution and wrappers stay poll-only by design.
export function commandSegments(command: string): string[] {
  const segments: string[] = []
  let current = ""
  const push = (): void => {
    const segment = current.trim().replace(LEADING_RESERVED, "")
    if (segment !== "") segments.push(segment)
    current = ""
  }
  let index = 0
  while (index < command.length) {
    const char = command[index]
    if (char === "\\") {
      current += command.slice(index, index + 2)
      index += 2
      continue
    }
    if (char === '"' || char === "'") {
      let end = index + 1
      while (end < command.length) {
        if (char === '"' && command[end] === "\\") end += 2
        else if (command[end] === char) break
        else end++
      }
      if (end < command.length) end++
      current += command.slice(index, end)
      index = end
      continue
    }
    const pair = command.slice(index, index + 2)
    // In 2>&1 and 0<&0, & belongs to the redirection rather than a background operator.
    const isFdDuplication = char === "&" && (command[index - 1] === ">" || command[index - 1] === "<")
    if (
      pair === "&&" ||
      pair === "||" ||
      char === "|" ||
      char === ";" ||
      (char === "&" && !isFdDuplication) ||
      char === "\n"
    ) {
      push()
      index += pair === "&&" || pair === "||" ? 2 : 1
      continue
    }
    current += char
    index++
  }
  push()
  return segments
}

const matchArchiveStartTokens = (parts: string[]): ArchiveStart | undefined => {
  if (parts[0] !== "openspec") return undefined
  if (parts[1] === "instructions" && parts[2] === "archive") {
    let name: string | undefined
    for (let i = 3; i < parts.length; i++) {
      const part = parts[i]
      if (part === "--change" || part.startsWith("--change=")) {
        const value = part === "--change" ? parts[i + 1] : part.slice("--change=".length)
        if (value !== undefined && value !== "" && !value.startsWith("-")) name = value
        break
      }
    }
    return name === undefined ? { kind: "all" } : { kind: "named", name }
  }
  if (parts[1] === "archive") {
    for (let i = 2; i < parts.length; i++) {
      const part = parts[i]
      if (part.startsWith("-")) {
        if (VALUE_OPTIONS.has(part)) i++
        continue
      }
      return { kind: "named", name: part }
    }
    return { kind: "all" }
  }
  return undefined
}

export function matchArchiveStart(command: string): ArchiveStart | undefined {
  for (const segment of commandSegments(command)) {
    const start = matchArchiveStartTokens(tokens(segment))
    if (start !== undefined) return start
  }
  return undefined
}

const matchArchiveEndTokens = (parts: string[]): ArchiveEnd | undefined => {
  if (parts[0] === "openspec" && parts[1] === "archive") return { kind: "classic" }
  if (parts[0] === "mv") {
    const destination = parts[parts.length - 1]
    if (destination !== undefined && destination.includes("changes/archive")) return { kind: "move" }
  }
  return undefined
}

export function matchArchiveEnd(command: string): ArchiveEnd | undefined {
  for (const segment of commandSegments(command)) {
    const end = matchArchiveEndTokens(tokens(segment))
    if (end !== undefined) return end
  }
  return undefined
}

// Structural slice of the host's session.shell.* events (payload: Shell.Info).
export type ShellEvent = {
  readonly type: "session.shell.started" | "session.shell.ended"
  readonly location?: { readonly directory: string }
  readonly data: { readonly shell: { readonly id: string; readonly command: string; readonly cwd: string } }
}

// Structural slice of the host's shell tool execute.before/after events.
export type ToolEvent = {
  readonly tool: string
  readonly id: string
  readonly sessionID: string
  readonly input: unknown
}
export type ToolPhase = "start" | "end"

/**
 * Route agent shell tool calls into the same mark lifecycle as host shell events. The callback
 * never rejects: lookup/observation failures go to `onError`, so the user's shell command runs
 * regardless. A missing `workdir` resolves the owning session's directory.
 */
export function createToolEventHandler({
  directory,
  sessionDirectory,
  markArchive,
  endArchive,
  onShellCommand,
  onError,
}: {
  directory: string
  sessionDirectory: (sessionID: string) => Promise<string>
  markArchive: (start: ArchiveStart, shellId: string) => void
  endArchive: (end: ArchiveEnd, shellId: string) => void
  onShellCommand?: (sessionID: string, command: string) => void
  onError: (error: unknown) => void
}) {
  return async (event: ToolEvent, phase: ToolPhase): Promise<void> => {
    try {
      if (event.tool !== "shell") return
      if (typeof event.input !== "object" || event.input === null) return
      const { command, workdir } = event.input as Record<string, unknown>
      if (typeof command !== "string") return
      if (workdir !== undefined && typeof workdir !== "string") return
      // Non-archive observers (the apply binder) must see non-archive commands too, so they
      // ride before the archive-shaped early return; bindApply keeps the first bind only.
      if (onShellCommand !== undefined) onShellCommand(event.sessionID, command)
      // Only archive-shaped commands pay the session lookup; every other shell call returns here.
      const action = phase === "start" ? matchArchiveStart(command) : matchArchiveEnd(command)
      if (action === undefined) return
      const eventDirectory = workdir ?? (await sessionDirectory(event.sessionID))
      if (eventDirectory !== directory) return
      if (action.kind === "classic" || action.kind === "move") endArchive(action, event.id)
      else markArchive(action, event.id)
    } catch (error) {
      onError(error)
    }
  }
}

/**
 * Route host shell events into mark lifecycle calls, ignoring every other project's events.
 * A missing `location` falls back to the shell's own cwd.
 */
export function createShellEventHandler({
  directory,
  markArchive,
  endArchive,
}: {
  directory: string
  markArchive: (start: ArchiveStart, shellId: string) => void
  endArchive: (end: ArchiveEnd, shellId: string) => void
}) {
  return (event: ShellEvent): void => {
    const shell = event.data.shell
    if ((event.location?.directory ?? shell.cwd) !== directory) return
    if (event.type === "session.shell.started") {
      const start = matchArchiveStart(shell.command)
      if (start !== undefined) markArchive(start, shell.id)
    } else {
      const end = matchArchiveEnd(shell.command)
      if (end !== undefined) endArchive(end, shell.id)
    }
  }
}

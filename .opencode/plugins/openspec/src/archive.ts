// Archive command detection. Pure string matching against shell command lines the
// openspec skills run. shortcut: only bare `openspec` invocations are matched;
// wrapper-prefixed forms (npx/bunx) are missed and self-correct via the 10s poll.

export type ArchiveStart = { readonly kind: "named"; readonly name: string } | { readonly kind: "all" }
export type ArchiveEnd = { readonly kind: "classic" } | { readonly kind: "move" }

// The only openspec archive options that consume the following token as their value
// (verified against openspec 2.4.1 dist/cli/index.js; -y/--yes/--json/--skip-specs/--no-validate are boolean).
const VALUE_OPTIONS = new Set(["--store"])

function tokens(command: string): string[] {
  return (command.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((token) =>
    token.length > 1 && ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'")))
      ? token.slice(1, -1)
      : token,
  )
}

export function matchArchiveStart(command: string): ArchiveStart | undefined {
  const parts = tokens(command)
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

export function matchArchiveEnd(command: string): ArchiveEnd | undefined {
  const parts = tokens(command)
  if (parts[0] === "openspec" && parts[1] === "archive") return { kind: "classic" }
  if (parts[0] === "mv") {
    const destination = parts[parts.length - 1]
    if (destination !== undefined && destination.includes("changes/archive")) return { kind: "move" }
  }
  return undefined
}

// Structural slice of the host's session.shell.* events (payload: Shell.Info).
export type ShellEvent = {
  readonly type: "session.shell.started" | "session.shell.ended"
  readonly location?: { readonly directory: string }
  readonly data: { readonly shell: { readonly id: string; readonly command: string; readonly cwd: string } }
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

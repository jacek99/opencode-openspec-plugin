export type Exec = (args: string[], options?: { cwd?: string }) => Promise<{ stdout: string; exitCode: number }>

export const spawnCli: Exec = async (args, options) => {
  // cwd pins the CLI to the requesting project; the service daemon's own cwd is $HOME.
  const proc = Bun.spawn(["openspec", ...args], { stdout: "pipe", stderr: "ignore", cwd: options?.cwd })
  const stdout = await new Response(proc.stdout).text()
  const exitCode = await proc.exited
  return { stdout, exitCode }
}

export type CliStatus = { kind: "ok"; version: string } | { kind: "cli-unavailable" }

let session: CliStatus | undefined

// Supported range >= 1.11.0 < 3: 1.11.0 added `status --all`, 2.x is current.
const isSupported = (major: number, minor: number): boolean =>
  major === 2 || (major === 1 && minor >= 11)

/** Probe the openspec CLI once and cache the result for the session. */
export async function initCli({ exec = spawnCli } = {}): Promise<CliStatus> {
  let status: CliStatus = { kind: "cli-unavailable" }
  try {
    const { stdout, exitCode } = await exec(["--version"])
    const match = stdout.trim().match(/^(\d+)\.(\d+)\.(\d+)$/)
    if (match && exitCode === 0 && isSupported(Number(match[1]), Number(match[2]))) {
      status = { kind: "ok", version: match[0] }
    }
  } catch {
    // spawn failure (openspec not on PATH) → unavailable
  }
  session = status
  return status
}

/** One init log line; emitted by the plugin effect via the host's structured log. */
export const cliLogLine = (status: CliStatus): string =>
  status.kind === "ok"
    ? `[openspec] openspec CLI ${status.version}`
    : "[openspec] openspec CLI unavailable"

/** Cached session status; unavailable until initCli succeeds. */
export function cliStatus(): CliStatus {
  return session ?? { kind: "cli-unavailable" }
}

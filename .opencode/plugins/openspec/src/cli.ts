export type Exec = (
  args: string[],
  options?: { cwd?: string; timeoutMs?: number },
) => Promise<{ stdout: string; exitCode: number; stderr?: string }>

export const spawnCli: Exec = async (args, options) => {
  // cwd pins the CLI to the requesting project; the service daemon's own cwd is $HOME.
  const proc = Bun.spawn(["openspec", ...args], { stdout: "pipe", stderr: "ignore", cwd: options?.cwd })
  const stdout = await new Response(proc.stdout).text()
  const exitCode = await proc.exited
  return { stdout, exitCode }
}

/** Same shape as spawnCli, for a CLI whose refusals matter (D4): pinned cwd, piped stdout
 * and stderr, exit code. */
export const spawnPiped = (command: string): Exec => async (args, options) => {
  const proc = Bun.spawn([command, ...args], { stdout: "pipe", stderr: "pipe", cwd: options?.cwd })
  const collect = async () => {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    return { stdout, stderr, exitCode }
  }
  const timeoutMs = options?.timeoutMs
  if (timeoutMs === undefined) return collect()

  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<{ stdout: string; exitCode: number; stderr: string }>((resolve) => {
    timer = setTimeout(() => {
      proc.kill()
      resolve({ stdout: "", exitCode: -1, stderr: "timed out" })
    }, timeoutMs)
  })
  try {
    return await Promise.race([collect(), timeout])
  } finally {
    clearTimeout(timer)
  }
}

export const spawnWt = spawnPiped("wt")
/** The removal gate's `git status` runs in the recorded worktree. */
export const spawnGit = spawnPiped("git")

export type CliStatus = { kind: "ok"; version: string } | { kind: "cli-unavailable" }

// Supported range >= 1.11.0 < 3: 1.11.0 added `status --all`, 2.x is current.
const isSupported = (major: number, minor: number): boolean =>
  major === 2 || (major === 1 && minor >= 11)

/** Probe the openspec CLI once per plugin load. */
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
  return status
}

/** One init log line; emitted by the plugin effect via the host's structured log. */
export const cliLogLine = (status: CliStatus): string =>
  status.kind === "ok"
    ? `[openspec] openspec CLI ${status.version}`
    : "[openspec] openspec CLI unavailable"

import { spawnCli } from "./cli.ts"
import type { Exec } from "./cli.ts"

export type TaskStatus = "no-tasks" | "in-progress" | "complete"
export type ArtifactStatus = "done" | "ready" | "blocked" | "skipped"

export type Proposal = {
  name: string
  lastModified: string
  completedTasks: number
  totalTasks: number
  taskStatus: TaskStatus
  artifacts: { id: string; status: ArtifactStatus }[]
}

export type FetchResult =
  | { kind: "ok"; proposals: Proposal[] }
  | { kind: "no-root" }
  | { kind: "cli-unavailable" }

type ListEnvelope = {
  changes: { name: string; completedTasks: number; totalTasks: number; lastModified: string; status: string }[]
  status?: { code?: string }[]
}
type StatusEnvelope = {
  changes: { changeName: string; artifacts: { id: string; status: string }[] }[]
}

const TASK_STATUSES: ReadonlySet<string> = new Set(["no-tasks", "in-progress", "complete"])
const ARTIFACT_STATUSES: ReadonlySet<string> = new Set(["done", "ready", "blocked", "skipped"])
const isTaskStatus = (status: string): status is TaskStatus => TASK_STATUSES.has(status)
const isArtifactStatus = (status: string): status is ArtifactStatus => ARTIFACT_STATUSES.has(status)

/** Fetch `list --json` + `status --all --json` in parallel and join them into proposals, most-current first (CLI sort kept). */
export async function openspecRunner(
  { exec = spawnCli, cwd }: { exec?: Exec; cwd?: string } = {},
): Promise<FetchResult> {
  try {
    const [listOut, statusOut] = await Promise.all([
      exec(["list", "--json"], { cwd }),
      exec(["status", "--all", "--json"], { cwd }),
    ])
    const list = JSON.parse(listOut.stdout) as ListEnvelope
    const statusAll = JSON.parse(statusOut.stdout) as StatusEnvelope

    // `status --all` never errors per contract; a non-zero exit means the CLI is unusable.
    if (statusOut.exitCode !== 0) return { kind: "cli-unavailable" }
    if (listOut.exitCode !== 0) {
      // Outside an openspec root only `list` reports no_openspec_root; any other failure is unusable.
      return list.status?.some((entry) => entry.code === "no_openspec_root")
        ? { kind: "no-root" }
        : { kind: "cli-unavailable" }
    }

    const artifactsByName = new Map(statusAll.changes.map((change) => [change.changeName, change.artifacts]))
    const proposals = list.changes.map((change) => {
      if (!isTaskStatus(change.status)) throw new Error(`unknown task status: ${change.status}`)
      // `list` drives the order; `status` may miss a change created between the two parallel calls.
      const artifacts = (artifactsByName.get(change.name) ?? []).map(({ id, status }) => {
        if (!isArtifactStatus(status)) throw new Error(`unknown artifact status: ${status}`)
        return { id, status }
      })
      return {
        name: change.name,
        lastModified: change.lastModified,
        completedTasks: change.completedTasks,
        totalTasks: change.totalTasks,
        taskStatus: change.status,
        artifacts,
      }
    })
    return { kind: "ok", proposals }
  } catch {
    // spawn failure or malformed JSON → CLI unusable
    return { kind: "cli-unavailable" }
  }
}

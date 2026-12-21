import { spawnCli } from "./cli.ts"
import type { CliStatus, Exec } from "./cli.ts"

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
const isTaskStatus = (status: unknown): status is TaskStatus => typeof status === "string" && TASK_STATUSES.has(status)
const isArtifactStatus = (status: unknown): status is ArtifactStatus => typeof status === "string" && ARTIFACT_STATUSES.has(status)
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

function isListEnvelope(value: unknown): value is ListEnvelope {
  if (!isRecord(value) || !Array.isArray(value.changes)) return false
  if (value.status !== undefined && (!Array.isArray(value.status) || !value.status.every((entry) =>
    isRecord(entry) && (entry.code === undefined || typeof entry.code === "string")))) return false
  return value.changes.every((change) =>
    isRecord(change) &&
    typeof change.name === "string" &&
    typeof change.lastModified === "string" &&
    isFiniteNumber(change.completedTasks) &&
    isFiniteNumber(change.totalTasks) &&
    isTaskStatus(change.status))
}

function isStatusEnvelope(value: unknown): value is StatusEnvelope {
  return isRecord(value) && Array.isArray(value.changes) && value.changes.every((change) =>
    isRecord(change) &&
    typeof change.changeName === "string" &&
    Array.isArray(change.artifacts) &&
    change.artifacts.every((artifact) =>
      isRecord(artifact) && typeof artifact.id === "string" && isArtifactStatus(artifact.status)))
}

/** Fetch `list --json` + `status --all --json` in parallel and join them into proposals, most-current first (CLI sort kept). */
export async function openspecRunner(
  { exec = spawnCli, cwd, status }: { exec?: Exec; cwd?: string; status?: CliStatus } = {},
): Promise<FetchResult> {
  if (status !== undefined && status.kind !== "ok") return { kind: "cli-unavailable" }
  try {
    const [listOut, statusOut] = await Promise.all([
      exec(["list", "--json"], { cwd }),
      exec(["status", "--all", "--json"], { cwd }),
    ])
    const listValue: unknown = JSON.parse(listOut.stdout)
    const statusValue: unknown = JSON.parse(statusOut.stdout)
    if (!isListEnvelope(listValue) || !isStatusEnvelope(statusValue)) throw new Error("malformed CLI JSON shape")
    const list = listValue
    const statusAll = statusValue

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

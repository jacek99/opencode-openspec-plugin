import type { FetchResult, Proposal } from "./runner.ts"

export type ProposalState = "explore" | "propose" | "apply" | "applying" | "ready-to-archive" | "archiving"

/** Names currently being archived; derived states override the ladder. */
export type ArchiveMarks = ReadonlySet<string>

export type ProposalView = {
  name: string
  lastModified: string
  state: ProposalState
  completedTasks: number
  totalTasks: number
  mostCurrent: boolean
}

export type Snapshot =
  | { kind: "ok"; proposals: ProposalView[] }
  | { kind: "no-root" }
  | { kind: "cli-unavailable" }

/** Runtime shape check at the RPC trust boundary, shared by the schema validators (rpc.ts)
 * and the TUI store: a malformed value must never reach `snapshot.proposals.length`.
 * Item-level fields are not re-validated — the server is the producer; this guards transport. */
export function isSnapshot(value: unknown): value is Snapshot {
  if (typeof value !== "object" || value === null) return false
  const kind = (value as { kind?: unknown }).kind
  if (kind === "no-root" || kind === "cli-unavailable") return true
  return kind === "ok" && Array.isArray((value as { proposals?: unknown }).proposals)
}

// The ladder reads only proposal/specs/tasks; the design artifact is deliberately ignored (MVP).
const CORE_ARTIFACTS: readonly string[] = ["proposal", "specs", "tasks"]

const coreArtifactsDone = (proposal: Proposal): boolean =>
  CORE_ARTIFACTS.every((id) => proposal.artifacts.some((artifact) => artifact.id === id && artifact.status === "done"))

// A live session apply mark (openspec-apply-change skill) upgrades only the in-progress rung.
const stateOf = (proposal: Proposal, applying: boolean): ProposalState => {
  switch (proposal.taskStatus) {
    case "complete":
      return "ready-to-archive"
    case "in-progress":
      return applying ? "applying" : "apply"
    case "no-tasks":
      return coreArtifactsDone(proposal) ? "propose" : "explore"
  }
}

/** Map a fetch to the render-ready snapshot: ladder state, most-current on the first (newest), counts verbatim. */
export function deriveState(
  fetch: FetchResult,
  archiveMarks: ArchiveMarks = new Set(),
  applyMarks: ReadonlySet<string> = new Set(),
): Snapshot {
  if (fetch.kind !== "ok") return fetch
  return {
    kind: "ok",
    proposals: fetch.proposals.map((proposal, index) => ({
      name: proposal.name,
      lastModified: proposal.lastModified,
      state: archiveMarks.has(proposal.name) ? "archiving" : stateOf(proposal, applyMarks.has(proposal.name)),
      completedTasks: proposal.completedTasks,
      totalTasks: proposal.totalTasks,
      // The runner keeps CLI order, which is most-recent-first.
      mostCurrent: index === 0,
    })),
  }
}

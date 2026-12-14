import type { FetchResult, Proposal } from "./runner.ts"

export type ProposalState = "explore" | "propose" | "apply" | "ready-to-archive"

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

// The ladder reads only proposal/specs/tasks; the design artifact is deliberately ignored (MVP).
const CORE_ARTIFACTS: readonly string[] = ["proposal", "specs", "tasks"]

const coreArtifactsDone = (proposal: Proposal): boolean =>
  CORE_ARTIFACTS.every((id) => proposal.artifacts.some((artifact) => artifact.id === id && artifact.status === "done"))

const stateOf = (proposal: Proposal): ProposalState => {
  switch (proposal.taskStatus) {
    case "complete":
      return "ready-to-archive"
    case "in-progress":
      return "apply"
    case "no-tasks":
      return coreArtifactsDone(proposal) ? "propose" : "explore"
  }
}

/** Map a fetch to the render-ready snapshot: ladder state, most-current on the first (newest), counts verbatim. */
export function deriveState(fetch: FetchResult): Snapshot {
  if (fetch.kind !== "ok") return fetch
  return {
    kind: "ok",
    proposals: fetch.proposals.map((proposal, index) => ({
      name: proposal.name,
      lastModified: proposal.lastModified,
      state: stateOf(proposal),
      completedTasks: proposal.completedTasks,
      totalTasks: proposal.totalTasks,
      // The runner keeps CLI order, which is most-recent-first.
      mostCurrent: index === 0,
    })),
  }
}

import type { FetchResult, Proposal } from "./runner.ts"
import type { Phase } from "./skills.ts"
import type { Tier } from "./worktrunk.ts"

/** The integration states the sidebar row can carry: tier 3 and toggle-off are
 * indistinguishable to the TUI — the field is simply absent (D3). */
export type WorktrunkTier = Exclude<Tier, "tier-3">

// exploring appears only as a bound mark's row state; the durable ladder never yields it.
export type ProposalState =
  | "drafting"
  | "ready-to-apply"
  | "proposing"
  | "applying"
  | "ready-for-verification"
  | "verifying"
  | "ready-to-archive"
  | "archiving"
  | "exploring"

/** Detached session activity with no proposal row: exploring starts unbound, and an
 * unbound proposing mark shows here only until its first name-bearing command. */
export type ActivityPhase = "exploring" | "proposing"

/** A live mark bound to a proposal: session marks carry their skill-activation time,
 * archive command marks their touch time; `at` resolves same-proposal conflicts. */
export type LiveMark = {
  readonly name: string
  readonly phase: Phase | "archiving"
  readonly at: number
}

export type ProposalView = {
  name: string
  lastModified: string
  state: ProposalState
  completedTasks: number
  totalTasks: number
  mostCurrent: boolean
}

// directory: the project directory the producing instance fetched in. Producers always stamp
// it (deriveState takes it); optional on the wire only for a server predating the stamp.
export type Snapshot =
  | { kind: "ok"; directory?: string; proposals: ProposalView[]; activity?: ActivityPhase; worktrunk?: WorktrunkTier; worktrunkRemove?: true; worktrunkBlocked?: true }
  | { kind: "no-root"; directory?: string; worktrunk?: WorktrunkTier; worktrunkRemove?: true; worktrunkBlocked?: true }
  | { kind: "cli-unavailable"; directory?: string; worktrunk?: WorktrunkTier; worktrunkRemove?: true; worktrunkBlocked?: true }

/** Runtime shape check at the RPC trust boundary, shared by the schema validators (rpc.ts)
 * and the TUI store: a malformed value must never reach `snapshot.proposals.length`.
 * Item-level fields are not re-validated — the server is the producer; this guards transport. */
export function isSnapshot(value: unknown): value is Snapshot {
  if (typeof value !== "object" || value === null) return false
  // Provenance: absent only from a server predating the stamp — such data cannot be compared,
  // so it stays valid; a present directory must be a string.
  const directory = (value as { directory?: unknown }).directory
  if (directory !== undefined && typeof directory !== "string") return false
  const worktrunk = (value as { worktrunk?: unknown }).worktrunk
  if (worktrunk !== undefined && worktrunk !== "tier-1" && worktrunk !== "tier-2") return false
  const worktrunkRemove = (value as { worktrunkRemove?: unknown }).worktrunkRemove
  if (worktrunkRemove !== undefined && worktrunkRemove !== true) return false
  const worktrunkBlocked = (value as { worktrunkBlocked?: unknown }).worktrunkBlocked
  if (worktrunkBlocked !== undefined && worktrunkBlocked !== true) return false
  if (worktrunk === undefined && (worktrunkRemove === true || worktrunkBlocked === true)) return false
  const kind = (value as { kind?: unknown }).kind
  if (kind === "no-root" || kind === "cli-unavailable") return true
  if (kind !== "ok" || !Array.isArray((value as { proposals?: unknown }).proposals)) return false
  const activity = (value as { activity?: unknown }).activity
  return activity === undefined || activity === "exploring" || activity === "proposing"
}

// All four planning documents gate the authoring rungs; a change without them drafts.
const CORE_ARTIFACTS: readonly string[] = ["proposal", "design", "specs", "tasks"]

// `skipped` (skip_specs) is the CLI's "intentionally absent" — a satisfied state, not an error.
const coreArtifactsSatisfied = (proposal: Proposal): boolean =>
  CORE_ARTIFACTS.every((id) =>
    proposal.artifacts.some((artifact) => artifact.id === id && (artifact.status === "done" || artifact.status === "skipped")))

// The durable ladder reads files alone; it survives restarts because marks are memory-only.
const durableState = (proposal: Proposal): ProposalState => {
  switch (proposal.taskStatus) {
    case "complete":
      return "ready-to-archive"
    case "in-progress":
      return "ready-to-apply"
    case "no-tasks":
      return coreArtifactsSatisfied(proposal) ? "ready-to-apply" : "drafting"
  }
}

// The newest live bound mark drives the row instead; a finished apply completes into
// a verification hint rather than flipping straight to ready-to-archive. Planning marks
// (exploring/proposing) hold only drafting rows — past the gate the durable ladder wins,
// so a live planning session can never pin a ready change below its files.
const markedState = (durable: ProposalState, phase: LiveMark["phase"]): ProposalState => {
  switch (phase) {
    case "archiving":
      return "archiving"
    case "exploring":
    case "proposing":
      return durable === "drafting" ? phase : durable
    case "applying":
      return durable === "ready-to-archive" ? "ready-for-verification" : "applying"
    case "verifying":
      return "verifying"
  }
}

/** Map a fetch to the render-ready snapshot: the newest live bound mark drives each row
 * (same-proposal conflicts resolve by `at`) — planning marks overlay only drafting rows,
 * elsewhere the durable ladder wins — ▸ follows that mark with the CLI's newest-first
 * order as fallback, counts verbatim, and at most one detached activity. */
export function deriveState(
  fetch: FetchResult,
  directory: string,
  marks: readonly LiveMark[] = [],
  activity?: ActivityPhase,
): Snapshot {
  if (fetch.kind !== "ok") return { ...fetch, directory }
  const newest = new Map<string, LiveMark>()
  const fetchedNames = new Set(fetch.proposals.map((proposal) => proposal.name))
  let head: LiveMark | undefined
  for (const mark of marks) {
    const seen = newest.get(mark.name)
    if (seen === undefined || mark.at > seen.at) newest.set(mark.name, mark)
    if (fetchedNames.has(mark.name) && (head === undefined || mark.at > head.at)) head = mark
  }
  return {
    kind: "ok",
    directory,
    proposals: fetch.proposals.map((proposal, index) => {
      const mark = newest.get(proposal.name)
      const durable = durableState(proposal)
      return {
        name: proposal.name,
        lastModified: proposal.lastModified,
        state: mark === undefined ? durable : markedState(durable, mark.phase),
        completedTasks: proposal.completedTasks,
        totalTasks: proposal.totalTasks,
        // ▸ follows the newest live bound mark; with none, the runner's CLI order is newest-first.
        mostCurrent: head === undefined ? index === 0 : proposal.name === head.name,
      }
    }),
    ...(activity !== undefined ? { activity } : {}),
  }
}

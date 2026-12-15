import { Plugin } from "@opencode/plugin/tui"
import type { LocationRef } from "@opencode/client"
import { createSignal, For, Show } from "solid-js"
import type { RGBA, TextNodeOptions } from "@opentui/core"
import { openspecRpc } from "./rpc.ts"
import { isSnapshot, type ProposalState, type ProposalView, type Snapshot } from "./state.ts"

const ERROR_ROW = "openspec CLI unavailable (requires >= 1.11.0 < 3)"
const EMPTY_ROW = "No active proposals"
const BAR_CELLS = 10

/** What the store needs from the RPC client: one method, one event. Structural so the
 * mocked-RPC tests can drive it without an OpenCode host. */
type SnapshotRpc = {
  get: (input: unknown, options?: { location?: LocationRef }) => Promise<unknown>
  events: { on: (name: "updated", handler: (event: { data: Record<string, unknown> }) => void) => () => void }
}

/** SolidJS signal fed by the server part: subscribe to `updated` FIRST, then a `get()` that
 * retries until it resolves — an update that lands meanwhile wins, being the newer truth.
 * RPC outputs arrive as unknown; Standard Schema validators (rpc.ts) plus isSnapshot guard the boundary. */
export function createSnapshotStore(
  rpc: SnapshotRpc,
  { retryMs = 2000, location }: { retryMs?: number; location?: LocationRef } = {},
) {
  const [snapshot, setSnapshot] = createSignal<Snapshot | null>(null)
  let superseded = false
  let stopped = false
  let retry: ReturnType<typeof setTimeout> | undefined
  const unsubscribe = rpc.events.on("updated", (event) => {
    superseded = true
    clearTimeout(retry)
    const value: unknown = event.data?.snapshot
    if (isSnapshot(value)) setSnapshot(value)
  })
  const fetchOnce = () => {
    // Dispatch is project-scoped: without the location ref the daemon resolves the call
    // under its own cwd and the RPC reads as unavailable forever.
    rpc
      .get({}, { location })
      .then((value) => {
        if (superseded) return
        if (isSnapshot(value)) setSnapshot(value)
      })
      .catch(() => {
        // The first call can race the host's lazy plugin load (rpc.unavailable), and a stable
        // snapshot emits no events — without a retry the panel would stay empty forever.
        if (!superseded && !stopped) retry = setTimeout(fetchOnce, retryMs)
      })
  }
  fetchOnce()
  return {
    snapshot,
    unsubscribe: () => {
      stopped = true
      clearTimeout(retry)
      unsubscribe()
    },
  }
}

export function stateLabel(state: ProposalState): string {
  const labels: Record<ProposalState, string> = {
    explore: "Explore",
    propose: "Propose",
    apply: "Apply",
    "ready-to-archive": "Ready to archive",
  }
  return labels[state]
}

/** `▕…▏ X/Y` progress bar; null when the proposal has no tasks — nothing renders then. */
export function progressBar(proposal: ProposalView): string | null {
  if (proposal.totalTasks === 0) return null
  const filled = Math.max(0, Math.min(BAR_CELLS, Math.round((proposal.completedTasks / proposal.totalTasks) * BAR_CELLS)))
  return `▕${"█".repeat(filled)}${"░".repeat(BAR_CELLS - filled)}▏ ${proposal.completedTasks}/${proposal.totalTasks}`
}

/** Quota's "regular status update" color, read from the live theme so it follows theme
 * and light/dark switches: their good-level bar is the success base. */
type BarTheme = { text: { feedback: { success: { base: string | RGBA } } } }

function barColor(theme: BarTheme): string | RGBA {
  return theme.text.feedback.success.base
}

/** The collapsed panel's single line: newest proposal (snapshot order = most-current first),
 * count omitted when it has no tasks; null when there is nothing to summarize. */
export function collapsedSummary(proposals: readonly ProposalView[]): string | null {
  const newest = proposals[0]
  if (!newest) return null
  const count = newest.totalTasks === 0 ? "" : ` ${newest.completedTasks}/${newest.totalTasks}`
  return `OpenSpec ▸ ${newest.name}${count}`
}

function proposalRow(proposal: ProposalView, theme: BarTheme) {
  const bar = progressBar(proposal)
  return (
    <box>
      <text wrapMode="none" selectable={false}>{`${proposal.mostCurrent ? "▸" : " "} ${proposal.name}`}</text>
      {/* Spans rather than a template string so the label and the colored bar share one text line. */}
      <text wrapMode="none" selectable={false}>
        {bar === null ? (
          <span>{stateLabel(proposal.state)}</span>
        ) : (
          [
            <span>{`${stateLabel(proposal.state)} `}</span>,
            // SpanProps types style as empty; the reconciler applies style.fg to the text node.
            <span style={{ fg: barColor(theme) } as Partial<TextNodeOptions>}>{bar}</span>,
          ]
        )}
      </text>
    </box>
  )
}

/** Pure map from Snapshot × collapsed to panel content — everything the panel shows is decided here. */
function PanelContent(snapshot: Snapshot, collapsed: boolean, theme: BarTheme) {
  if (snapshot.kind === "no-root") return null
  if (snapshot.kind === "cli-unavailable") return <text>{ERROR_ROW}</text>
  if (collapsed) {
    const summary = collapsedSummary(snapshot.proposals)
    return summary === null ? null : <text>{summary}</text>
  }
  if (snapshot.proposals.length === 0) return <text>{EMPTY_ROW}</text>
  return (
    <box>
      <For each={snapshot.proposals}>{(proposal) => proposalRow(proposal, theme)}</For>
    </box>
  )
}

export default Plugin.define({
  id: "opencode-openspec",
  setup: (context) => {
    const [collapsed, setCollapsed] = createSignal(false)
    const store = createSnapshotStore(context.client.rpc(openspecRpc), { location: context.location })
    const removeSlot = context.ui.slot({
      append: "sidebar.content",
      render: () => (
        // Show's function-child receives an ACCESSOR, not the value — that was the
        // `snapshot.proposals.length` crash. Plain children instead: the children getter
        // re-evaluates with these signal reads tracked (the opencode-quota idiom).
        <Show when={store.snapshot()}>
          {(() => {
            const snapshot = store.snapshot()
            if (!snapshot) return null
            return PanelContent(snapshot, collapsed(), context.theme)
          })()}
        </Show>
      ),
    })
    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "openspec.toggle-sidebar",
          title: "OpenSpec: Toggle Sidebar",
          palette: true,
          run: () => {
            setCollapsed(!collapsed())
          },
        },
      ],
    }))
    return () => {
      removeSlot()
      store.unsubscribe()
    }
  },
})

import { Plugin } from "@opencode/plugin/tui"
import type { Destination } from "@opencode/plugin/tui/context"
import type { LocationRef } from "@opencode/client"
import { createSignal, For, onCleanup, Show } from "solid-js"
import type { RGBA, TextNodeOptions } from "@opentui/core"
import { onAnimationTick } from "@opentui/solid"
import { openspecRpc } from "./rpc.ts"
import type { RemovalResult } from "./worktrunk.ts"
import { createReadyActionLauncher, launchAction } from "./launcher.ts"
import type { ReadyAction } from "./launcher.ts"
import { isSnapshot, type ActivityPhase, type ProposalState, type ProposalView, type Snapshot } from "./state.ts"

const ERROR_ROW = "openspec CLI unavailable (requires >= 1.11.0 < 3)"
const EMPTY_ROW = "No active proposals"
const BAR_CELLS = 10
export const FOOTER_MAX_WIDTH = 40

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const
export type RemovalActivity = { phase: "in-flight" | "closing" | "failed"; error?: string }

export function spinnerChar(frame: number): string {
  return SPINNER_FRAMES[frame % SPINNER_FRAMES.length] ?? SPINNER_FRAMES[0]
}

export function closingLabel(frame: number): string {
  return `Closing session${".".repeat(1 + frame % 4)}`
}

function RemovalAnimationClock(props: { onTick: () => void }) {
  onAnimationTick(10, props.onTick)
  return null
}

/** What the store needs from the RPC client: one method, two events. Structural so the
 * mocked-RPC tests can drive it without an OpenCode host. */
type SnapshotRpc = {
  get: (input: unknown, options?: { location?: LocationRef }) => Promise<unknown>
  events: {
    on: (
      name: "updated" | "worktrunk-toast",
      handler: (event: { data: Record<string, unknown>; location?: LocationRef }) => void,
    ) => () => void
  }
}

/** SolidJS signal fed by the server part: subscribe to `updated` FIRST, then a `get()` that
 * retries until it resolves — an update that lands meanwhile wins, being the newer truth.
 * RPC outputs arrive as unknown; Standard Schema validators (rpc.ts) plus isSnapshot guard the boundary. */
export function createSnapshotStore(
  rpc: SnapshotRpc,
  { retryMs = 2000, getLocation, onWorktrunkToast }: { retryMs?: number; getLocation?: () => LocationRef | undefined; onWorktrunkToast?: (folder: string) => void } = {},
) {
  const [snapshot, setSnapshot] = createSignal<Snapshot | null>(null)
  let superseded = false
  let stopped = false
  let epoch = 0
  let pendingGet: { directory: string | undefined; epoch: number } | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  const sameLocation = (event: { location?: LocationRef }) => {
    const current = getLocation?.()
    return !!event.location && !!current && event.location.directory === current.directory
  }
  const unsubscribeSnapshot = rpc.events.on("updated", (event) => {
    if (!sameLocation(event)) return
    const value: unknown = event.data?.snapshot
    // Only a consumed event may kill the get path: a malformed one must leave the
    // in-flight get (and its retry) alive, or the panel could stay empty forever.
    if (!isSnapshot(value)) return
    superseded = true
    clearTimeout(retry)
    setSnapshot(value)
  })
  const unsubscribeToast = rpc.events.on("worktrunk-toast", (event) => {
    // Location-scoped like `updated`: a creation in another project's directory must
    // not toast here. The server emits only valid folder payloads (D7).
    if (!sameLocation(event) || onWorktrunkToast === undefined) return
    const folder = event.data?.folder
    if (typeof folder === "string") onWorktrunkToast(folder)
  })
  const fetchOnce = () => {
    // Dispatch is project-scoped: without the location ref the daemon resolves the call
    // under its own cwd and the RPC reads as unavailable forever.
    const myEpoch = ++epoch
    const current = getLocation?.()
    pendingGet = { directory: current?.directory, epoch: myEpoch }
    rpc
      .get({}, { location: current })
      .then((value) => {
        if (pendingGet?.epoch === myEpoch) pendingGet = undefined
        if (superseded || myEpoch !== epoch) return
        // Provenance: drop data known to come from another directory — after a worktree
        // switch a foreign location's snapshot would pin stale proposals. Malformed or
        // foreign data, like a rejection, keeps the cycle alive; provenance either side
        // cannot state (pre-stamp server, panel without a location) applies as before.
        const directory = getLocation?.()?.directory
        if (!isSnapshot(value) || (value.directory !== undefined && directory !== undefined && value.directory !== directory)) {
          if (!stopped) retry = setTimeout(fetchOnce, retryMs)
          return
        }
        setSnapshot(value)
      })
      .catch(() => {
        if (pendingGet?.epoch === myEpoch) pendingGet = undefined
        // The first call can race the host's lazy plugin load (rpc.unavailable), and a stable
        // snapshot emits no events — without a retry the panel would stay empty forever.
        if (!superseded && !stopped && myEpoch === epoch) retry = setTimeout(fetchOnce, retryMs)
      })
  }
  const refresh = () => {
    if (stopped) return
    // A location move need not bring an event the store accepts: the OLD location's
    // instance emits the post-removal update, and a stable snapshot emits nothing at
    // all. Each sidebar re-mount re-fetches the truth for the CURRENT location.
    // Skip only when the in-flight get can still apply (same directory, not superseded
    // by a newer event) — the first mount would otherwise duplicate the setup fetch.
    const current = getLocation?.()
    if (!superseded && pendingGet && pendingGet.directory === current?.directory) return
    clearTimeout(retry)
    superseded = false
    fetchOnce()
  }
  fetchOnce()
  return {
    snapshot,
    refresh,
    unsubscribe: () => {
      stopped = true
      clearTimeout(retry)
      unsubscribeSnapshot()
      unsubscribeToast()
    },
  }
}

/** Removal click: animate the RPC lifecycle, then close only after a successful pull
* (or legacy result) has shown its closing message for one second. The moved session's
* history is preserved by construction: no session API is a dependency. */
export function createWorktrunkRemoval(deps: {
sessionID: string
getActivity: (sessionID: string) => RemovalActivity | undefined
setActivity: (sessionID: string, activity: RemovalActivity | undefined) => void
removeWorktrunk: () => Promise<RemovalResult>
toast: (message: string) => void
closeTab: () => boolean
navigateHome: (directory: string) => void
closeDelayMs?: number
}) {
const closeDelayMs = deps.closeDelayMs ?? 1000
return () => {
if (deps.getActivity(deps.sessionID) !== undefined) return
deps.setActivity(deps.sessionID, { phase: "in-flight" })
void deps
.removeWorktrunk()
.then((result) => {
deps.toast(result.message)
if (!result.ok) {
deps.setActivity(deps.sessionID, undefined)
return
}
if (result.pull?.status === "failed") {
deps.setActivity(deps.sessionID, { phase: "failed", error: result.pull.error })
return
}
deps.setActivity(deps.sessionID, { phase: "closing" })
setTimeout(() => {
deps.closeTab()
deps.navigateHome(result.home)
deps.setActivity(deps.sessionID, undefined)
}, closeDelayMs)
})
.catch((error: unknown) => {
deps.setActivity(deps.sessionID, undefined)
deps.toast(`Worktree removal failed: ${error instanceof Error ? error.message : String(error)}`)
})
}
}

export function stateLabel(state: ProposalState): string {
  const labels: Record<ProposalState, string> = {
    drafting: "Drafting",
    "ready-to-apply": "Ready to apply",
    proposing: "Proposing...",
    applying: "Applying...",
    "ready-for-verification": "Ready to verify",
    verifying: "Verifying...",
    "ready-to-archive": "Ready to archive",
    archiving: "Archiving...",
    exploring: "Exploring...",
  }
  return labels[state]
}

/** `▕…▏ X/Y` progress bar; null when the proposal has no tasks — nothing renders then. */
export function progressBar(proposal: ProposalView): string | null {
  if (proposal.totalTasks === 0) return null
  const filled = Math.max(0, Math.min(BAR_CELLS, Math.round((proposal.completedTasks / proposal.totalTasks) * BAR_CELLS)))
  return `▕${"█".repeat(filled)}${"░".repeat(BAR_CELLS - filled)}▏ ${proposal.completedTasks}/${proposal.totalTasks}`
}

/** Theme tokens this panel reads — the same ones OpenCode's built-in sidebar panels
 * (mcp, todo, limit) pin, so every text follows the active theme and its light/dark
 * switch instead of the raw terminal default color. */
type PanelTheme = {
  text: {
    base: string | RGBA
    muted: string | RGBA
    feedback: { success: { base: string | RGBA }; error: { base: string | RGBA } }
  }
}

function successBase(theme: PanelTheme): string | RGBA {
  return theme.text.feedback.success.base
}

// ▸ follows the newest live bound mark, so the most-current row may sit anywhere in
// the CLI's newest-first order; the first row is the no-mark fallback.
const currentProposal = (snapshot: Extract<Snapshot, { kind: "ok" }>): ProposalView | undefined =>
  snapshot.proposals.find((proposal) => proposal.mostCurrent) ?? snapshot.proposals[0]

/** A ready row's click hands (action, changeName) to the slot-closure launcher. */
type OnReadyAction = (action: ReadyAction, changeName: string) => void

function proposalRow(proposal: ProposalView, theme: PanelTheme, onReadyAction?: OnReadyAction) {
  const bar = progressBar(proposal)
  // Ready labels are launchers: success-colored like the bar, and a click hands
  // (action, changeName) to the wired handler. Every other label stays muted and inert.
  const action = launchAction(proposal.state)
  const labelColor = action === undefined ? theme.text.muted : successBase(theme)
  const labelMouseDown =
    action === undefined || onReadyAction === undefined ? undefined : () => onReadyAction(action, proposal.name)
  return (
    <box>
      <text wrapMode="none" selectable={false} fg={theme.text.base}>{`${proposal.mostCurrent ? "▸" : " "} ${proposal.name}`}</text>
      {/* Spans rather than a template string so the label and the colored bar share one text line. */}
      {/* The label LINE carries the click: OpenTUI dispatches mouse events to text
          elements, not spans (SpanProps carries no handlers), so the label and its bar
          share the click target — the name line above stays inert. */}
      <text wrapMode="none" selectable={false} onMouseDown={labelMouseDown}>
        {bar === null ? (
          <span style={{ fg: labelColor } as Partial<TextNodeOptions>}>{stateLabel(proposal.state)}</span>
        ) : (
          [
            <span style={{ fg: labelColor } as Partial<TextNodeOptions>}>{`${stateLabel(proposal.state)} `}</span>,
            // SpanProps types style as empty; the reconciler applies style.fg to the text node.
            <span style={{ fg: successBase(theme) } as Partial<TextNodeOptions>}>{bar}</span>,
          ]
        )}
      </text>
    </box>
  )
}

/** Detached session activity (an unbound exploring/proposing mark): one muted label row
 * above the list, and the empty-state row only when no activity is live. */
function activityRow(activity: ActivityPhase | undefined, theme: PanelTheme) {
  if (activity === undefined) return null
  return <text wrapMode="none" selectable={false} fg={theme.text.muted}>{stateLabel(activity)}</text>
}

function removalActivityRow(activity: RemovalActivity | undefined, theme: PanelTheme, frame: number) {
  if (activity === undefined) return null
  const failed = activity.phase === "failed"
  const label = activity.phase === "in-flight"
    ? `${spinnerChar(frame)} Removing worktree & pulling upstream...`
    : failed
      ? activity.error ?? "git pull failed"
      : closingLabel(frame)
  return (
    <text wrapMode="word" selectable={false} fg={failed ? theme.text.feedback.error.base : theme.text.base}>{label}</text>
  )
}

/** Pure map from Snapshot × collapsed to panel content — everything the panel shows is decided here.
 * `onReadyAction` is optional so headless render tests can drive the panel unwired.
 * Exported for the headless render tests (tui.render.test.tsx). */
export function PanelContent(
  snapshot: Snapshot,
  collapsed: boolean,
  theme: PanelTheme,
  onToggle: () => void,
  onReadyAction?: OnReadyAction,
  onRemoveWorktrunk?: () => void,
  activity?: RemovalActivity,
  frame = 0,
) {
  if (snapshot.kind === "no-root") return null
  // Core's sidebar title idiom (mcp/todo/limit): the triangle stays non-bold, the name renders in
  // <b>, and the click sits on the row box — OpenTUI dispatches mouse events to boxes, not spans.
  // Worktrunk integration shows as a muted italic title suffix (spec: worktrunk title marker)
  // — both expanded and collapsed, zero extra rows.
  const title = (
    <box flexDirection="row" gap={1} onMouseDown={onToggle}>
      <text wrapMode="none" selectable={false} fg={theme.text.base}>{collapsed ? "▶" : "▼"}</text>
      <text wrapMode="none" selectable={false} fg={theme.text.base}><b>OpenSpec</b></text>
      {snapshot.worktrunk === undefined ? null : (
        <text wrapMode="none" selectable={false} fg={theme.text.muted}><i>(worktrunk detected)</i></text>
      )}
    </box>
  )
  if (snapshot.kind === "cli-unavailable") {
    return (
      <box>
        {title}
        <text wrapMode="none" selectable={false} fg={theme.text.feedback.error.base}>{ERROR_ROW}</text>
      </box>
    )
  }
  if (collapsed) {
    // The activity label takes the detail line only when the list is empty.
    const newest = currentProposal(snapshot)
    return (
      <box>
        {title}
        {removalActivityRow(activity, theme, frame)}
        {newest === undefined ? (
          activityRow(snapshot.activity, theme)
        ) : (
          // The collapsed line keeps the expanded rows' colors: label muted, name base.
          <text wrapMode="none" selectable={false}>
            <span style={{ fg: theme.text.muted } as Partial<TextNodeOptions>}>{`${stateLabel(newest.state)} `}</span>
            <span style={{ fg: theme.text.base } as Partial<TextNodeOptions>}>{newest.name}</span>
          </text>
        )}
      </box>
    )
  }
  return (
    <box>
      {title}
      {removalActivityRow(activity, theme, frame)}
      {snapshot.worktrunk !== undefined && snapshot.worktrunkRemove === true && activity === undefined ? (
        // Gated server-side: the change has left the active list. Click moves the session
        // home and removes the worktree; the outcome arrives as a toast via the RPC result.
        <text wrapMode="none" selectable={false} fg={successBase(theme)} onMouseDown={onRemoveWorktrunk}>Remove worktrunk git worktree</text>
      ) : snapshot.worktrunk !== undefined && snapshot.worktrunkBlocked === true ? (
        // Archived, but the worktree still has uncommitted or unpushed work: muted and inert.
        // Two short lines: one long line gets cut off in the narrow sidebar.
        <>
          <text wrapMode="none" selectable={false} fg={theme.text.muted}><i>{"commit & push"}</i></text>
          <text wrapMode="none" selectable={false} fg={theme.text.muted}><i>{"before worktree removal"}</i></text>
        </>
      ) : null}
      {activityRow(snapshot.activity, theme)}
      {snapshot.proposals.length === 0 ? (
        snapshot.activity === undefined ? (
          <text wrapMode="none" selectable={false} fg={theme.text.muted}>{EMPTY_ROW}</text>
        ) : null
      ) : (
        <For each={snapshot.proposals}>{(proposal) => proposalRow(proposal, theme, onReadyAction)}</For>
      )}
    </box>
  )
}

/** Footer message parts for the most-current proposal: its name plus, only while tasks
 * are in progress (ready-to-apply or applying), an `X/Y` counter after it. The name alone
 * is cut so the whole message stays within FOOTER_MAX_WIDTH columns. */
export function footerParts(proposal: ProposalView): { name: string; counter: string | null } {
  const counter =
    (proposal.state === "ready-to-apply" || proposal.state === "applying") && proposal.totalTasks > 0
      ? `${proposal.completedTasks}/${proposal.totalTasks}`
      : null
  const budget = FOOTER_MAX_WIDTH - (counter === null ? 0 : counter.length + 1)
  return { name: truncateName(proposal.name, budget), counter }
}

/** Cuts `name` to `budget` code points with a trailing `…` — Array.from iterates code points,
 * so a cut cannot split a surrogate pair. */
export function truncateName(name: string, budget: number): string {
  const chars = Array.from(name)
  if (chars.length <= budget) return name
  return `${chars.slice(0, Math.max(0, budget - 1)).join("")}…`
}

/** Pure map for the session footer row item — null whenever there is nothing to show
 * (expanded panel, no-root, cli-unavailable, zero proposals with no activity); the
 * sidebar owns every error. The box is opencode-quota's right-align idiom: grow to fill
 * the row's remaining width, then justify to flex-end. Name in muted; the in-progress
 * counter shares the sidebar success token so both surfaces tell the same story.
 * Exported for the headless render tests, mirroring PanelContent. */
export function FooterContent(snapshot: Snapshot, collapsed: boolean, theme: PanelTheme) {
  if (!collapsed || snapshot.kind !== "ok") return null
  const newest = currentProposal(snapshot)
  if (newest === undefined) {
    // Zero proposals: the detached activity label is the only thing worth showing.
    if (snapshot.activity === undefined) return null
    return (
      <box flexDirection="row" justifyContent="flex-end" flexGrow={1000} flexShrink={1} minWidth={0} overflow="hidden">
        <text wrapMode="none" selectable={false}>
          <span style={{ fg: theme.text.muted } as Partial<TextNodeOptions>}>{stateLabel(snapshot.activity)}</span>
        </text>
      </box>
    )
  }
  const { name, counter } = footerParts(newest)
  return (
    <box flexDirection="row" justifyContent="flex-end" flexGrow={1000} flexShrink={1} minWidth={0} overflow="hidden">
      <text wrapMode="none" selectable={false}>
        <span style={{ fg: theme.text.muted } as Partial<TextNodeOptions>}>{counter === null ? name : `${name} `}</span>
        {counter === null ? null : <span style={{ fg: successBase(theme) } as Partial<TextNodeOptions>}>{counter}</span>}
      </text>
    </box>
  )
}

/** The panel's launcher for one session: the prompt's model selection and the session
 * model commit are wired in from the host, guarded so a host that cannot carry the
 * selection yields no deps and the click starts no turn. */
export function createPanelLauncher(context: Plugin.Context, sessionID: string) {
  return createReadyActionLauncher({
    sessionID,
    prompt:
      typeof context.client.session?.prompt === "function"
        ? (input) => context.client.session.prompt(input)
        : undefined,
    status: (id) => context.data.session.status(id),
    model:
      typeof context.ui.model?.current === "function"
        ? () => context.ui.model.current()
        : undefined,
    switchModel:
      typeof context.client.session?.switchModel === "function"
        ? (input) => context.client.session.switchModel(input)
        : undefined,
    notify: (message) => context.ui.toast?.show({ message, duration: 5000 }),
  })
}

export default Plugin.define({
  id: "opencode-openspec",
  setup: (context) => {
    const [collapsed, setCollapsed] = createSignal(false)
    const [removalActivities, setRemovalActivities] = createSignal<Record<string, RemovalActivity>>({})
    // Count of our sidebar slot trees currently mounted. The host unmounts sidebar.content
    // claims when the whole sidebar hides (Ctrl+X B), so the claim's mount lifecycle is the
    // only observable for host visibility — the opencode-quota mechanism, count included:
    // the host may call render() repeatedly, so a boolean could let a stale disposal beat a
    // fresh mount.
    const [sidebarMounts, setSidebarMounts] = createSignal(0)
    const sidebarOnScreen = () => sidebarMounts() > 0
    const store = createSnapshotStore(context.client.rpc(openspecRpc), {
    getLocation: () => context.location,
    onWorktrunkToast: (folder) =>
      context.ui.toast.show({ message: `Creating worktree ${folder}`, duration: 3000 }),
  })
    // The host (v2.5.1 packages/tui/src/plugin/render.tsx) mounts each claim's render
    // inside the slot's own subtree and disposes it with that subtree. We mirror
    // opencode-quota's live-proven shape: its SidebarPanel registers this identical
    // cleanup in the component body.
    const SidebarSlot = (props: { sessionID: string }) => {
      const [removalFrame, setRemovalFrame] = createSignal(0)
      setSidebarMounts((n) => n + 1)
      onCleanup(() => setSidebarMounts((n) => n - 1))
      // Every re-mount (new session, tab switch, sidebar toggle) re-fetches the current
      // location's snapshot: a store that fetched once at setup would keep showing the
      // removed worktree's "Remove worktrunk" label after the session moved home, since
      // the post-removal event comes from the old location and home emits nothing.
      store.refresh()
      // One launcher per claim mount: the dedupe set lives with the mounted panel, the
      // session status is read at click time, and a host without session.prompt (older
      // than the devDep contract) gets an inert panel.
      const onReadyAction = createPanelLauncher(context, props.sessionID)
      const onRemoveWorktrunk = createWorktrunkRemoval({
        sessionID: props.sessionID,
        getActivity: (sessionID) => removalActivities()[sessionID],
        setActivity: (sessionID, activity) =>
          setRemovalActivities((current) => {
            const next = { ...current }
            if (activity === undefined) delete next[sessionID]
            else next[sessionID] = activity
            return next
          }),
        removeWorktrunk: () =>
          context.client.rpc(openspecRpc).removeWorktrunk({ sessionID: props.sessionID }, { location: context.location }),
        toast: (message) => context.ui.toast.show({ message, duration: 5000 }),
        closeTab: () => context.ui.tabs.close(props.sessionID),
        // shortcut: the home route's location is missing from the published @opencode/plugin types, cast until upstream declares it.
        navigateHome: (directory) => context.ui.router.navigate({ type: "home", location: { directory } } as Destination),
      })
      return (
        // Show's function-child receives an ACCESSOR, not the value — that was the
        // `snapshot.proposals.length` crash. Plain children instead: the children getter
        // re-evaluates with these signal reads tracked (the opencode-quota idiom).
        <Show when={store.snapshot()}>
          {(() => {
            const snapshot = store.snapshot()
            if (!snapshot) return null
            return (
              <>
                <Show when={removalActivities()[props.sessionID] !== undefined}>
                  <RemovalAnimationClock onTick={() => setRemovalFrame((frame) => frame + 1)} />
                </Show>
                {PanelContent(
                  snapshot,
                  collapsed(),
                  context.theme,
                  () => setCollapsed(!collapsed()),
                  onReadyAction,
                  onRemoveWorktrunk,
                  removalActivities()[props.sessionID],
                  removalFrame(),
                )}
              </>
            )
          })()}
        </Show>
      )
    }
    const removeSlot = context.ui.slot({
      append: "sidebar.content",
      render: (input) => <SidebarSlot sessionID={input.sessionID} />,
    })
    // Second contribution from the same store and collapse signal: the footer fallback.
    // The row slot, not the `.status` sub-slot: `.status` renders between the host's own
    // status items, while appends to the row land after them (quota's lower-right spot).
    // Same accessor-vs-plain-children idiom as the sidebar slot above.
    const removeFooterSlot = context.ui.slot({
      append: "prompt.footer",
      render: () => (
        <Show when={store.snapshot()}>
          {(() => {
            const snapshot = store.snapshot()
            if (!snapshot) return null
            // Collapsed panel OR host sidebar hidden — either way the panel is off screen.
            return FooterContent(snapshot, collapsed() || !sidebarOnScreen(), context.theme)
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
        // The worktrunk disable switch (D8): the server flips its persisted state and
        // republishes the stamped snapshot, so the row reacts live. Dispatch is
        // project-scoped like the snapshot `get` call.
        {
          id: "worktrunk.toggle",
          title: "OpenSpec: Toggle Worktrunk Integration",
          palette: true,
          run: () => {
            if (store.snapshot()?.worktrunk === undefined) return
            void context.client.rpc(openspecRpc).toggleWorktrunk({}, { location: context.location })
          },
        },
      ],
    }))
    return () => {
      removeSlot()
      removeFooterSlot()
      store.unsubscribe()
    }
  },
})

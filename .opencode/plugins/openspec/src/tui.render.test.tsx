import { afterEach, describe, expect, test } from "bun:test"
import { testRender } from "@opentui/solid"
import type { LocationRef } from "@opencode/client"
import { createTextAttributes, RGBA } from "@opentui/core"
import { createSignal, Show, type JSX } from "solid-js"
import TuiPlugin, { FooterContent, PanelContent, createSnapshotStore, type RemovalActivity } from "./tui.tsx"

type Context = Parameters<typeof TuiPlugin.setup>[0]
import type { ProposalView, Snapshot } from "./state.ts"
import type { ReadyAction } from "./launcher.ts"

// Spec scenarios: openspec/specs/proposal-sidebar/spec.md — every render path is
// asserted headlessly against the captured character frame (AGENTS.md testing rule).

// Distinct tokens so color assertions can tell them apart (base/muted/error/success).
const theme = {
  text: {
    base: "#ebdbb2",
    muted: "#928374",
    feedback: { success: { base: "#00ff00" }, error: { base: "#ff0000" } },
  },
}
const ERROR_ROW = "openspec CLI unavailable (requires >= 1.11.0 < 3)"

const view = (overrides: Partial<ProposalView>): ProposalView => ({
  name: "add-ci",
  lastModified: "2026-12-14T00:00:00.000Z",
  state: "ready-to-apply",
  completedTasks: 2,
  totalTasks: 7,
  mostCurrent: false,
  ...overrides,
})

const ok = (proposals: ProposalView[]): Snapshot => ({ kind: "ok", directory: "/tmp/opencode/project", proposals })

const disposers: Array<() => Promise<unknown>> = []
afterEach(async () => {
  for (const dispose of disposers.splice(0)) await dispose()
})

async function renderPanel(snapshot: Snapshot, collapsed = false, width = 64, height = 12, activity?: RemovalActivity, frame = 0) {
  const t = await testRender(() => PanelContent(snapshot, collapsed, theme, () => {}, undefined, undefined, activity, frame), { width, height })
  disposers.push(() => t.dispose())
  await t.renderOnce()
  return t
}

const lines = (frame: string): string[] =>
  frame.split("\n").map((line) => line.trimEnd()).filter((line) => line.trim().length > 0)

describe("PanelContent", () => {
  test("expanded rows match the snapshot, ▸ on the most-current proposal only", async () => {
    const t = await renderPanel(ok([
      view({ name: "add-ci", mostCurrent: true }),
      view({ name: "older", state: "drafting", completedTasks: 0, totalTasks: 0 }),
    ]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("▼ OpenSpec")
    expect(frame).toContain("▸ add-ci")
    expect(frame).toContain("Ready to apply")
    expect(frame).toContain("▕███░░░░░░░▏ 2/7")
    expect(frame).toContain("older")
    expect(frame).not.toContain("▸ older")
    expect(frame).toContain("Drafting")
  })

  test("▸ follows the most-current flag even off the CLI-newest row", async () => {
    const t = await renderPanel(ok([
      view({ name: "older", state: "ready-to-archive", completedTasks: 7, totalTasks: 7, mostCurrent: false }),
      view({ name: "add-ci", mostCurrent: true }),
    ]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("▸ add-ci")
    expect(frame).toContain("older")
    expect(frame).not.toContain("▸ older")
  })

  test("one row per ladder state", async () => {
    const t = await renderPanel(ok([
      view({ name: "d", state: "drafting", completedTasks: 0, totalTasks: 0 }),
      view({ name: "p", state: "proposing", completedTasks: 0, totalTasks: 0 }),
      view({ name: "e", state: "exploring", completedTasks: 0, totalTasks: 0 }),
      view({ name: "t", state: "ready-to-apply", completedTasks: 2, totalTasks: 7 }),
      view({ name: "a", state: "applying", completedTasks: 1, totalTasks: 3 }),
      view({ name: "v", state: "ready-for-verification", completedTasks: 3, totalTasks: 3 }),
      view({ name: "w", state: "verifying", completedTasks: 3, totalTasks: 3 }),
      view({ name: "r", state: "ready-to-archive", completedTasks: 3, totalTasks: 3 }),
      view({ name: "g", state: "archiving", completedTasks: 3, totalTasks: 3 }),
    ]), false, 64, 24)
    const frame = t.captureCharFrame()
    for (const label of [
      "Drafting",
      "Proposing...",
      "Exploring...",
      "Applying...",
      "Ready to verify",
      "Verifying...",
      "Ready to archive",
      "Archiving...",
    ]) {
      expect(frame).toContain(label)
    }
    expect(frame).toContain("Ready to apply")
  })

  test("an archiving proposal renders the Archiving... label in both panel modes", async () => {
    const snapshot = ok([
      view({ name: "add-ci", state: "archiving", completedTasks: 7, totalTasks: 7, mostCurrent: true }),
    ])
    const expanded = await renderPanel(snapshot)
    const expandedFrame = expanded.captureCharFrame()
    expect(expandedFrame).toContain("▸ add-ci")
    expect(expandedFrame).toContain("Archiving...")
    // Styling stays count-driven: the full bar renders exactly as for ready-to-archive.
    expect(expandedFrame).toContain("▕██████████▏ 7/7")
    const collapsed = await renderPanel(snapshot, true)
    const collapsedFrame = collapsed.captureCharFrame()
    expect(collapsedFrame).toContain("Archiving... add-ci")
  })

  test("an applying proposal renders the Applying... label in both panel modes", async () => {
    const snapshot = ok([
      view({ name: "add-ci", state: "applying", completedTasks: 1, totalTasks: 3, mostCurrent: true }),
    ])
    const expanded = await renderPanel(snapshot)
    const expandedFrame = expanded.captureCharFrame()
    expect(expandedFrame).toContain("▸ add-ci")
    expect(expandedFrame).toContain("Applying...")
    expect(expandedFrame).toContain("▕███░░░░░░░▏ 1/3")
    const collapsed = await renderPanel(snapshot, true)
    const collapsedFrame = collapsed.captureCharFrame()
    expect(collapsedFrame).toContain("Applying... add-ci")
  })

  test("a detached activity row rides above the list, never displacing it", async () => {
    const snapshot: Snapshot = { kind: "ok", directory: "/tmp/opencode/project", proposals: [view({ name: "add-ci", mostCurrent: true })], activity: "exploring" }
    const t = await renderPanel(snapshot)
    const frame = t.captureCharFrame()
    expect(frame).toContain("Exploring...")
    expect(frame).toContain("▸ add-ci")
    expect(frame).toContain("Ready to apply")
    expect(frame).not.toContain("No active proposals")
  })

  test("the activity row replaces the empty state in both panel modes", async () => {
    const snapshot: Snapshot = { kind: "ok", directory: "/tmp/opencode/project", proposals: [], activity: "exploring" }
    const expanded = await renderPanel(snapshot)
    const expandedFrame = expanded.captureCharFrame()
    expect(expandedFrame).toContain("▼ OpenSpec")
    expect(expandedFrame).toContain("Exploring...")
    expect(expandedFrame).not.toContain("No active proposals")
    const collapsed = await renderPanel(snapshot, true)
    const collapsedFrame = collapsed.captureCharFrame()
    expect(collapsedFrame).toContain("▶ OpenSpec")
    expect(collapsedFrame).toContain("Exploring...")
  })

  test("every visible text is pinned to a theme token, matching the built-in sidebars", async () => {
    // Regression: the panel once left fg unset on all but the bar, so it rendered in the
    // raw terminal default color while MCP / opencode-quota panels followed the theme.
    const t = await renderPanel(ok([
      view({ name: "add-ci", state: "ready-to-archive", completedTasks: 7, totalTasks: 7, mostCurrent: true }),
    ]))
    const spans = (renderer: Awaited<ReturnType<typeof renderPanel>>) => renderer.captureSpans()
    const findSpan = (renderer: Awaited<ReturnType<typeof renderPanel>>, text: string) => {
      const span = spans(renderer).lines.flatMap((line) => line.spans).find((s) => s.text.includes(text))
      if (!span) throw new Error(`no span containing "${text}"`)
      return span
    }
    const fg = (renderer: Awaited<ReturnType<typeof renderPanel>>, text: string) => findSpan(renderer, text).fg
    const attrsOf = (renderer: Awaited<ReturnType<typeof renderPanel>>, text: string) => findSpan(renderer, text).attributes
    expect(fg(t, "▼").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(fg(t, "OpenSpec").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    // Title idiom of the built-in panels: the name is bold, the triangle is not.
    expect(attrsOf(t, "OpenSpec")).toBe(createTextAttributes({ bold: true }))
    expect(attrsOf(t, "▼")).toBe(createTextAttributes())
    expect(fg(t, "▸ add-ci").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(fg(t, "Ready to archive").equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)
    expect(fg(t, "▕██████████▏ 7/7").equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)

    const empty = await renderPanel(ok([]))
    expect(fg(empty, "No active proposals").equals(RGBA.fromHex(theme.text.muted))).toBe(true)

    const err = await renderPanel({ kind: "cli-unavailable", directory: "/tmp/opencode/project" })
    expect(fg(err, ERROR_ROW).equals(RGBA.fromHex(theme.text.feedback.error.base))).toBe(true)

    const collapsed = await renderPanel(ok([view({ name: "add-ci", mostCurrent: true })]), true)
    expect(fg(collapsed, "▶").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(fg(collapsed, "OpenSpec").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(attrsOf(collapsed, "OpenSpec")).toBe(createTextAttributes({ bold: true }))
    expect(attrsOf(collapsed, "▶")).toBe(createTextAttributes())
    expect(fg(collapsed, "Ready to apply").equals(RGBA.fromHex(theme.text.muted))).toBe(true)
    // The collapsed name reads base like the expanded rows; only the label stays muted.
    expect(fg(collapsed, "add-ci").equals(RGBA.fromHex(theme.text.base))).toBe(true)

    // The no-tasks branch renders its own label span (no bar sibling) — the same ready-label token.
    const noTasks = await renderPanel(ok([view({ name: "add-ci", completedTasks: 0, totalTasks: 0 })]))
    expect(fg(noTasks, "Ready to apply").equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)
  })

  test("a proposal without tasks renders the state label with no bar", async () => {
    const t = await renderPanel(ok([view({ name: "add-ci", completedTasks: 0, totalTasks: 0 })]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("Ready to apply")
    expect(frame).not.toContain("▕")
  })

  test("long proposal names stay on one line (wrapMode none)", async () => {
    const t = await renderPanel(ok([view({ name: "x".repeat(40), mostCurrent: true })]), false, 24)
    expect(lines(t.captureCharFrame())).toHaveLength(3) // title, name row, state row
  })

  test("collapsed renders the title and the most-current proposal's detail line, wherever it sits", async () => {
    const t = await renderPanel(ok([
      view({ name: "older", state: "ready-to-archive", completedTasks: 7, totalTasks: 7, mostCurrent: false }),
      view({ name: "add-ci", mostCurrent: true }),
    ]), true)
    const frame = t.captureCharFrame()
    expect(frame).toContain("▶ OpenSpec")
    expect(frame).toContain("Ready to apply add-ci")
    expect(frame).not.toContain("older")
    expect(frame).not.toContain("▼")
  })

  test("collapsed with no active proposals and no activity renders the title alone", async () => {
    const t = await renderPanel(ok([]), true)
    const frame = t.captureCharFrame()
    expect(lines(frame)).toHaveLength(1)
    expect(frame).toContain("▶ OpenSpec")
    expect(frame).not.toContain("No active proposals")
  })

  test("expanded with no active proposals and no activity renders the empty state row", async () => {
    const t = await renderPanel(ok([]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("▼ OpenSpec")
    expect(frame).toContain("No active proposals")
  })

  test("cli-unavailable renders the error row when expanded", async () => {
    const t = await renderPanel({ kind: "cli-unavailable", directory: "/tmp/opencode/project" })
    const frame = t.captureCharFrame()
    expect(frame).toContain("▼ OpenSpec")
    expect(frame).toContain(ERROR_ROW)
  })

  test("cli-unavailable still renders the error row when collapsed", async () => {
    const t = await renderPanel({ kind: "cli-unavailable", directory: "/tmp/opencode/project" }, true)
    const frame = t.captureCharFrame()
    expect(frame).toContain("▶ OpenSpec")
    expect(frame).toContain(ERROR_ROW)
  })

  test("no-root renders nothing", async () => {
    const t = await renderPanel({ kind: "no-root", directory: "/tmp/opencode/project" })
    expect(t.captureCharFrame().trim()).toBe("")
  })
})

describe("worktrunk title marker", () => {
  const withTier = (snapshot: Snapshot): Snapshot => ({ ...snapshot, worktrunk: "tier-2" })

  test("present: suffix next to the title, expanded", async () => {
    const t = await renderPanel(withTier(ok([view({ name: "add-ci", mostCurrent: true })])))
    const visible = lines(t.captureCharFrame())
    expect(visible[0]).toContain("▼ OpenSpec")
    expect(visible[0]).toContain("(worktrunk detected)")
  })

  test("present: suffix on the collapsed title too", async () => {
    const t = await renderPanel(withTier(ok([view({ name: "add-ci", mostCurrent: true })])), true)
    expect(lines(t.captureCharFrame())[0]).toContain("▶ OpenSpec (worktrunk detected)")
  })

  test("suffix renders muted italic after the bold name", async () => {
    const t = await renderPanel(withTier(ok([view({ name: "add-ci", mostCurrent: true })])))
    const spans = t.captureSpans().lines.flatMap((line) => line.spans)
    const marker = spans.find((s) => s.text.includes("(worktrunk detected)"))
    const name = spans.find((s) => s.text === "OpenSpec")
    expect(marker?.fg?.equals(RGBA.fromHex(theme.text.muted))).toBe(true)
    expect((marker?.attributes ?? 0) & createTextAttributes({ italic: true })).toBe(createTextAttributes({ italic: true }))
    expect((name?.attributes ?? 0) & createTextAttributes({ bold: true })).toBe(createTextAttributes({ bold: true }))
    expect(spans.indexOf(marker!)).toBeGreaterThan(spans.indexOf(name!))
  })

  test("absent: plain title in expanded and collapsed", async () => {
    const expanded = await renderPanel(ok([view({ name: "add-ci", mostCurrent: true })]))
    expect(expanded.captureCharFrame()).not.toContain("(worktrunk detected)")
    const collapsed = await renderPanel(ok([view({ name: "add-ci", mostCurrent: true })]), true)
    expect(collapsed.captureCharFrame()).not.toContain("(worktrunk detected)")
  })
})

describe("worktrunk removal label", () => {
  const LABEL = "Remove worktrunk git worktree"
  const gated = (snapshot: Snapshot): Snapshot => ({ ...snapshot, worktrunk: "tier-2", worktrunkRemove: true })

  test("renders under the title in the expanded panel, in the success color", async () => {
    const t = await renderPanel(gated(ok([view({ name: "add-ci", mostCurrent: true })])))
    const visible = lines(t.captureCharFrame())
    expect(visible[0]).toContain("▼ OpenSpec")
    expect(visible[1]).toContain(LABEL)
    expect(visible[1]).not.toContain("Ready to apply")
    const spans = t.captureSpans().lines.flatMap((line) => line.spans)
    const label = spans.find((s) => s.text.includes(LABEL))
    expect(label?.fg?.equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)
  })

  test("absent without the gate flag, even with a tier marker", async () => {
    const t = await renderPanel({ ...ok([view({ name: "add-ci" })]), worktrunk: "tier-2" })
    expect(t.captureCharFrame()).not.toContain(LABEL)
  })

  test("absent without a detected tier, even with a stale gate flag", async () => {
    const t = await renderPanel({ ...ok([view({ name: "add-ci" })]), worktrunkRemove: true })
    expect(t.captureCharFrame()).not.toContain(LABEL)
  })

  test("absent while any removal activity row renders", async () => {
const cases: [RemovalActivity, string][] = [
[{ phase: "in-flight" }, "Removing worktree & pulling upstream..."],
[{ phase: "closing" }, "Closing session."],
[{ phase: "failed", error: "git pull failed: non-fast-forward" }, "git pull failed: non-fast-forward"],
]
for (const [activity, row] of cases) {
const t = await renderPanel(gated(ok([])), false, 64, 12, activity)
const frame = t.captureCharFrame()
expect(frame).not.toContain(LABEL)
expect(frame).toContain(row)
}
})

test("absent in the collapsed panel even when gated", async () => {
    const t = await renderPanel(gated(ok([view({ name: "add-ci", mostCurrent: true })])), true)
    expect(t.captureCharFrame()).not.toContain(LABEL)
  })

  test("absent on the cli-unavailable panel even when gated", async () => {
    const t = await renderPanel(gated({ kind: "cli-unavailable", directory: "/tmp/opencode/project" }))
    expect(t.captureCharFrame()).not.toContain(LABEL)
    expect(t.captureCharFrame()).toContain(ERROR_ROW)
  })
})

describe("worktrunk removal activity", () => {
  const span = (t: Awaited<ReturnType<typeof renderPanel>>, text: string) =>
    t.captureSpans().lines.flatMap((line) => line.spans).find((part) => part.text.includes(text))

  test("in-flight renders explicit braille frames in the base color", async () => {
    const first = await renderPanel(ok([]), false, 64, 12, { phase: "in-flight" }, 0)
    expect(first.captureCharFrame()).toContain("⠋ Removing worktree & pulling upstream...")
    expect(span(first, "Removing worktree")?.fg?.equals(RGBA.fromHex(theme.text.base))).toBe(true)
    const later = await renderPanel(ok([]), false, 64, 12, { phase: "in-flight" }, 3)
    expect(later.captureCharFrame()).toContain("⠸ Removing worktree & pulling upstream...")
  })

  test("in-flight wraps at word boundaries in a narrow panel", async () => {
const t = await renderPanel(ok([]), false, 30, 12, { phase: "in-flight" }, 0)
const visible = lines(t.captureCharFrame())
expect(visible.every((line) => line.length <= 30)).toBe(true)
expect(visible.join(" ")).toContain("⠋ Removing worktree & pulling upstream...")
})

test("closing renders the cycling dot window in the base color", async () => {
    const first = await renderPanel(ok([]), false, 64, 12, { phase: "closing" }, 0)
    expect(first.captureCharFrame()).toContain("Closing session.")
    expect(span(first, "Closing session")?.fg?.equals(RGBA.fromHex(theme.text.base))).toBe(true)
    const last = await renderPanel(ok([]), false, 64, 12, { phase: "closing" }, 3)
    expect(last.captureCharFrame()).toContain("Closing session....")
  })

  test("failed pull renders its exact error in the error color", async () => {
    const error = "git pull failed: non-fast-forward"
    const t = await renderPanel(ok([]), false, 64, 12, { phase: "failed", error }, 0)
    expect(t.captureCharFrame()).toContain(error)
    expect(span(t, error)?.fg?.equals(RGBA.fromHex(theme.text.feedback.error.base))).toBe(true)
  })

  test("a long failed-pull error wraps at word boundaries in a narrow panel", async () => {
const error = "git pull failed: fatal: Not possible to fast-forward, aborting."
const t = await renderPanel(ok([]), false, 30, 12, { phase: "failed", error }, 0)
const visible = lines(t.captureCharFrame())
expect(visible.every((line) => line.length <= 30)).toBe(true)
expect(visible.join(" ")).toContain(error)
})

test("no activity renders none of the removal rows", async () => {
    const t = await renderPanel(ok([]))
    const frame = t.captureCharFrame()
    expect(frame).not.toContain("Removing worktree")
    expect(frame).not.toContain("Closing session")
    expect(frame).not.toContain("git pull failed")
  })

  test("plugin-level activity survives a sidebar slot re-mount", async () => {
    let finish!: (result: { ok: boolean; message: string }) => void
    const pending = new Promise<{ ok: boolean; message: string }>((resolve) => { finish = resolve })
    const snapshot = { ...ok([]), worktrunk: "tier-2", worktrunkRemove: true }
    const slotClaims: Array<{ append: string; render: (input?: { sessionID?: string }) => JSX.Element }> = []
    const context = {
      client: {
        rpc: () => ({
          get: () => Promise.resolve(snapshot),
          removeWorktrunk: () => pending,
          events: { on: () => () => {} },
        }),
      },
      data: { session: { status: () => "idle" } },
      location: { directory: "/tmp/opencode/project" },
      ui: {
        slot: (claim: { append: string; render: (input?: { sessionID?: string }) => JSX.Element }) => {
          slotClaims.push(claim)
          return () => {}
        },
        toast: { show: () => {} },
        tabs: { close: () => true },
        router: { navigate: () => {} },
      },
      keymap: { layer: () => {} },
      theme,
    } as unknown as Context
    const cleanup = await TuiPlugin.setup(context)
    const first = await testRender(() => slotClaims[0]!.render({ sessionID: "ses-removal" }), { width: 64, height: 8 })
    await first.waitForFrame((frame) => frame.includes("Remove worktrunk git worktree"))
    await first.mockMouse.click(2, 1)
    await first.waitForFrame(
      (frame) => frame.includes("Removing worktree & pulling upstream...") && !frame.includes("Remove worktrunk git worktree"),
    )
    await first.dispose()

    const second = await testRender(() => slotClaims[0]!.render({ sessionID: "ses-removal" }), { width: 64, height: 8 })
    disposers.push(() => second.dispose())
    await second.waitForFrame((frame) => frame.includes("Removing worktree & pulling upstream..."))
    finish({ ok: false, message: "refused" })
    await second.waitForFrame(
      (frame) => !frame.includes("Removing worktree & pulling upstream...") && frame.includes("Remove worktrunk git worktree"),
    )
    await cleanup?.()
  })
})

describe("worktrunk blocked hint", () => {
  const HINT_L1 = "commit & push"
  const HINT_L2 = "before worktree removal"
  const LABEL = "Remove worktrunk git worktree"
  const blocked = (snapshot: Snapshot): Snapshot => ({ ...snapshot, worktrunk: "tier-2", worktrunkBlocked: true })
  const current = ok([view({ name: "add-ci", mostCurrent: true })])

  test("renders muted under the title in the expanded panel, without the label", async () => {
    const t = await renderPanel(blocked(current))
    const visible = lines(t.captureCharFrame())
    expect(visible[0]).toContain("▼ OpenSpec")
    expect(visible[1]).toContain(HINT_L1)
    expect(visible[2]).toContain(HINT_L2)
    expect(t.captureCharFrame()).not.toContain(LABEL)
    const spans = t.captureSpans().lines.flatMap((line) => line.spans)
    for (const part of [HINT_L1, HINT_L2]) {
      const hint = spans.find((s) => s.text.includes(part))
      expect(hint?.fg?.equals(RGBA.fromHex(theme.text.muted))).toBe(true)
      expect((hint?.attributes ?? 0) & createTextAttributes({ italic: true })).toBe(createTextAttributes({ italic: true }))
    }
  })

  test("absent without a detected tier, even with a stale blocked flag", async () => {
    const t = await renderPanel({ ...current, worktrunkBlocked: true })
    expect(t.captureCharFrame()).not.toContain(HINT_L1)
    expect(t.captureCharFrame()).not.toContain(HINT_L2)
  })

  test("gives way to the removal label once the gate opens", async () => {
    const opened = await renderPanel({ ...current, worktrunk: "tier-2", worktrunkRemove: true })
    expect(opened.captureCharFrame()).toContain(LABEL)
    expect(opened.captureCharFrame()).not.toContain(HINT_L1)
    const both = await renderPanel({ ...current, worktrunk: "tier-2", worktrunkRemove: true, worktrunkBlocked: true })
    expect(both.captureCharFrame()).toContain(LABEL)
    expect(both.captureCharFrame()).not.toContain(HINT_L1)
  })

  test("absent while the change is active, collapsed, or on the error panel", async () => {
    const active = await renderPanel({ ...current, worktrunk: "tier-2" })
    expect(active.captureCharFrame()).not.toContain(HINT_L1)
    const collapsed = await renderPanel(blocked(current), true)
    expect(collapsed.captureCharFrame()).not.toContain(HINT_L1)
    const error = await renderPanel(blocked({ kind: "cli-unavailable", directory: "/tmp/opencode/project" }))
    expect(error.captureCharFrame()).not.toContain(HINT_L1)
    expect(error.captureCharFrame()).toContain(ERROR_ROW)
  })

  test("is inert: clicking its row never asks for a removal, the label's row does", async () => {
    const clicks: string[] = []
    const render = async (snapshot: Snapshot) => {
      const t = await testRender(() => PanelContent(snapshot, false, theme, () => {}, undefined, () => clicks.push("remove")), {
        width: 64,
        height: 12,
      })
      disposers.push(() => t.dispose())
      return t
    }
    const hint = await render(blocked(current))
    await hint.renderOnce()
    hint.mockMouse.click(2, 1)
    await hint.renderOnce()
    expect(clicks).toEqual([])
    const label = await render({ ...current, worktrunk: "tier-2", worktrunkRemove: true })
    await label.renderOnce()
    label.mockMouse.click(2, 1)
    await label.renderOnce()
    expect(clicks).toEqual(["remove"])
  })
})

describe("location change", () => {
  const mainLocation = { directory: "/tmp/opencode/project" }
  const worktreeLocation = { directory: "/tmp/opencode/worktree" }

  test("a worktrunk move re-renders the new snapshot's rows and marker without re-setup", async () => {
    const handlers: Array<(event: { data: Record<string, unknown>; location?: LocationRef }) => void> = []
    // The initial get is rejected (host races the plugin load); stamped events drive every frame.
    let current: LocationRef = mainLocation
    const store = createSnapshotStore(
      {
        get: (): Promise<unknown> => Promise.reject(new Error("unavailable")),
        events: {
          on: (
            _type: "updated" | "worktrunk-toast",
            handler: (event: { data: Record<string, unknown>; location?: LocationRef }) => void,
          ) => {
            handlers.push(handler)
            return () => {}
          },
        },
      },
      { getLocation: () => current, retryMs: 1 },
    )
    const t = await testRender(
      () => (
        <Show keyed when={store.snapshot()} fallback={null}>
          {(snap: Snapshot) => PanelContent(snap, false, theme, () => {})}
        </Show>
      ),
      { width: 64, height: 12 },
    )
    disposers.push(async () => store.unsubscribe())
    disposers.push(() => t.dispose())
    await t.renderOnce()
    expect(t.captureCharFrame()).not.toContain("pre-move")
    const updated = handlers[0]!
    updated({ location: mainLocation, data: { snapshot: { ...ok([view({ name: "pre-move" })]) } } })
    await t.renderOnce()
    expect(t.captureCharFrame()).toContain("pre-move")
    expect(t.captureCharFrame()).not.toContain("(worktrunk detected)")
    current = worktreeLocation
    updated({
      location: worktreeLocation,
      data: { snapshot: { ...ok([view({ name: "post-move" })]), directory: worktreeLocation.directory, worktrunk: "tier-2" } },
    })
    await t.renderOnce()
    const frame = t.captureCharFrame()
    expect(frame).toContain("post-move")
    expect(frame).toContain("(worktrunk detected)")
    expect(frame).not.toContain("pre-move")
  })
})

describe("ready-label launcher", () => {
  test("ready labels read success-colored and launch; every other label stays muted and inert", async () => {
    const launched: Array<[ReadyAction["verb"], string]> = []
    const onReadyAction = (action: ReadyAction, changeName: string) => launched.push([action.verb, changeName])
    const rows = [
      view({ name: "d", state: "drafting", completedTasks: 0, totalTasks: 0 }),
      view({ name: "p", state: "proposing", completedTasks: 0, totalTasks: 0 }),
      view({ name: "e", state: "exploring", completedTasks: 0, totalTasks: 0 }),
      view({ name: "t", state: "ready-to-apply", completedTasks: 2, totalTasks: 7 }),
      view({ name: "a", state: "applying", completedTasks: 1, totalTasks: 3 }),
      view({ name: "v", state: "ready-for-verification", completedTasks: 3, totalTasks: 3 }),
      view({ name: "w", state: "verifying", completedTasks: 3, totalTasks: 3 }),
      view({ name: "r", state: "ready-to-archive", completedTasks: 3, totalTasks: 3 }),
      view({ name: "g", state: "archiving", completedTasks: 3, totalTasks: 3 }),
    ]
    const t = await testRender(() => PanelContent(ok(rows), false, theme, () => {}, onReadyAction), { width: 64, height: 24 })
    disposers.push(() => t.dispose())
    await t.renderOnce()

    // Affordance: the three ready labels share the bar's success token; every other label stays muted.
    const fgOf = (label: string) => {
      const span = t.captureSpans().lines.flatMap((line) => line.spans).find((s) => s.text.includes(label))
      if (!span) throw new Error(`no span containing "${label}"`)
      return span.fg
    }
    for (const label of ["Ready to apply", "Ready to verify", "Ready to archive"]) {
      expect(fgOf(label).equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)
    }
    for (const label of ["Drafting", "Proposing...", "Exploring...", "Applying...", "Verifying...", "Archiving..."]) {
      expect(fgOf(label).equals(RGBA.fromHex(theme.text.muted))).toBe(true)
    }

    // Click target: only the ready labels respond. Row i's label line sits at y = 2 + 2i.
    for (let i = 0; i < rows.length; i++) {
      await t.mockMouse.click(2, 2 + 2 * i)
    }
    expect(launched).toEqual([
      ["apply", "t"],
      ["verify", "v"],
      ["archive", "r"],
    ])
  })

  test("a wired label click starts the session turn; a busy session queues the next click", async () => {
    const prompts: Array<Record<string, unknown>> = []
    const commits: Array<Record<string, unknown>> = []
    let sessionStatus: "idle" | "running" = "idle"
    let removeSlotCalls = 0
    const slotClaims: Array<{ append: string; render: (input?: { sessionID?: string }) => JSX.Element }> = []
    const context = {
      client: {
        rpc: () => ({
          get: () => Promise.resolve(ok([view({ name: "add-ci", mostCurrent: true })])),
          events: { on: () => () => {} },
        }),
        session: {
          prompt: (input: Record<string, unknown>) => {
            prompts.push(input)
            return Promise.resolve({})
          },
          switchModel: (input: Record<string, unknown>) => {
            commits.push(input)
            return Promise.resolve({})
          },
        },
      },
      data: { session: { status: () => sessionStatus } },
      location: { directory: "/tmp/opencode/project" },
      ui: {
        slot: (claim: { append: string; render: (input?: { sessionID?: string }) => JSX.Element }) => {
          slotClaims.push(claim)
          return () => { removeSlotCalls++ }
        },
        model: { current: () => ({ providerID: "anthropic", modelID: "claude-haiku" }) },
        toast: { show: () => {} },
      },
      keymap: { layer: () => {} },
      theme,
    } as unknown as Context

    const cleanup = await TuiPlugin.setup(context)
    const t = await testRender(() => slotClaims[0]!.render({ sessionID: "ses-e2e" }), { width: 64, height: 8 })
    disposers.push(() => t.dispose())
    await t.waitForFrame((frame) => frame.includes("▸ add-ci") && frame.includes("Ready to apply"))

    // Idle: the click starts the turn immediately — skill attached, change named, no delivery mode.
    await t.mockMouse.click(3, 2)
    await Bun.sleep(0) // the model commit is awaited before the prompt goes out
    expect(commits).toMatchObject([{ sessionID: "ses-e2e", model: { id: "claude-haiku", providerID: "anthropic" } }])
    expect(prompts).toEqual([
      { sessionID: "ses-e2e", text: "openspec apply add-ci", skills: [{ id: "openspec-apply-change" }] },
    ])

    // Busy: the next click queues behind the running turn; repeating it adds nothing.
    sessionStatus = "running"
    await t.mockMouse.click(3, 2)
    await t.mockMouse.click(3, 2)
    await Bun.sleep(0)
    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toMatchObject({ delivery: "queue" })

    await cleanup?.()
    expect(removeSlotCalls).toBe(2)
  })
})

async function renderFooter(snapshot: Snapshot, collapsed = true, width = 64) {
  const t = await testRender(() => FooterContent(snapshot, collapsed, theme), { width, height: 3 })
  disposers.push(() => t.dispose())
  await t.renderOnce()
  return t
}

describe("FooterContent", () => {
  test("collapsed shows the most-current proposal: name, then its in-progress counter", async () => {
    const t = await renderFooter(ok([
      view({ name: "add-ci", mostCurrent: true }),
      view({ name: "older", state: "drafting" }),
    ]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("add-ci 2/7")
    expect(frame).not.toContain("older")
  })

  test("the footer follows the most-current flag, not the first row", async () => {
    const t = await renderFooter(ok([
      view({ name: "older", state: "ready-to-archive", completedTasks: 7, totalTasks: 7, mostCurrent: false }),
      view({ name: "add-ci", mostCurrent: true }),
    ]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("add-ci 2/7")
    expect(frame).not.toContain("older")
  })

  test("a completed-work row shows its name with no counter", async () => {
    const t = await renderFooter(ok([
      view({ name: "add-ci", state: "ready-for-verification", completedTasks: 7, totalTasks: 7, mostCurrent: true }),
    ]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("add-ci")
    expect(frame).not.toContain("7/7")
  })

  test("the item sits at the right end of the footer row", async () => {
    const t = await renderFooter(ok([view({ name: "add-ci", mostCurrent: true })]))
    const raw = t.captureCharFrame().split("\n").find((line) => line.includes("add-ci"))
    if (!raw) throw new Error("no footer line")
    // The grown box pads left of the message (quota's justifyContent: flex-end idiom).
    expect(raw.startsWith(" ")).toBe(true)
    expect(raw.trimEnd().endsWith("add-ci 2/7")).toBe(true)
  })

  test("expanded shows no footer item", async () => {
    const t = await renderFooter(ok([view({ name: "add-ci", mostCurrent: true })]), false)
    expect(t.captureCharFrame().trim()).toBe("")
  })

  test("a taskless proposal shows the name with no counter", async () => {
    const t = await renderFooter(ok([view({ state: "proposing", completedTasks: 0, totalTasks: 0, mostCurrent: true })]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("add-ci")
    expect(frame).not.toContain("2/7")
  })

  test("a long name truncates with the counter intact", async () => {
    const t = await renderFooter(ok([view({ name: "x".repeat(38), mostCurrent: true })]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("2/7")
    expect(frame).toContain("…")
    expect(frame).not.toContain("x".repeat(36))
  })

  test("zero proposals show the activity label; without activity, nothing renders", async () => {
    const active = await renderFooter({ kind: "ok", directory: "/tmp/opencode/project", proposals: [], activity: "exploring" })
    expect(active.captureCharFrame().trim()).toBe("Exploring...")
    for (const snapshot of [ok([]), { kind: "no-root", directory: "/tmp/opencode/project" } as Snapshot, { kind: "cli-unavailable", directory: "/tmp/opencode/project" } as Snapshot]) {
      const t = await renderFooter(snapshot)
      expect(t.captureCharFrame().trim()).toBe("")
    }
  })

  test("the name is muted; the counter shares the sidebar bar color", async () => {
    const t = await renderFooter(ok([view({ name: "add-ci", mostCurrent: true })]))
    const spans = t.captureSpans().lines.flatMap((line) => line.spans)
    const name = spans.find((s) => s.text.includes("add-ci"))
    if (!name) throw new Error("no name span")
    expect(name.fg.equals(RGBA.fromHex(theme.text.muted))).toBe(true)
    const counter = spans.find((s) => s.text === "2/7")
    if (!counter) throw new Error("no counter span")
    expect(counter.fg.equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)
  })

  test("live snapshot updates re-render the counter without re-registration", async () => {
    const [snapshot, setSnapshot] = createSignal<Snapshot>(ok([view({ name: "add-ci", completedTasks: 2, mostCurrent: true })]))
    const [collapsed, setCollapsed] = createSignal(true)
    // The slot's exact idiom (Show + plain children): the re-render tracking lives there.
    const t = await testRender(() => (
      <Show when={snapshot()}>
        {(() => {
          const snap = snapshot()
          if (!snap) return null
          return FooterContent(snap, collapsed(), theme)
        })()}
      </Show>
    ), { width: 64, height: 3 })
    disposers.push(() => t.dispose())
    await t.waitForFrame((frame) => frame.includes("add-ci 2/7"))
    setSnapshot(ok([view({ name: "add-ci", completedTasks: 3, mostCurrent: true })]))
    await t.waitForFrame((frame) => frame.includes("add-ci 3/7"))
    setCollapsed(false)
    await t.waitForFrame((frame) => frame.trim() === "")
  })
})

describe("worktrunk removal wiring", () => {
  test("successful removal closes its own session tab and navigates home", async () => {
    const slotClaims: Array<{ append: string; render: (input?: { sessionID?: string }) => JSX.Element }> = []
    const removalInputs: unknown[] = []
    const closeCalls: Array<string | undefined> = []
    const navigateCalls: unknown[] = []
    const toastCalls: unknown[] = []
    const snapshot: Snapshot = { kind: "ok", directory: "/tmp/opencode/project", proposals: [], worktrunk: "tier-2", worktrunkRemove: true }
    const context = {
      client: {
        rpc: () => ({
          get: () => Promise.resolve(snapshot),
          removeWorktrunk: (input: unknown) => {
            removalInputs.push(input)
            return Promise.resolve({ ok: true, message: "Removed worktree repo.x", home: "/repo" })
          },
          events: { on: () => () => {} },
        }),
      },
      location: { directory: "/tmp/opencode/project" },
      ui: {
        slot: (claim: { append: string; render: (input?: { sessionID?: string }) => JSX.Element }) => {
          slotClaims.push(claim)
          return () => {}
        },
        toast: { show: (input: unknown) => { toastCalls.push(input) } },
        tabs: {
          close: (sessionID?: string) => {
            closeCalls.push(sessionID)
            return true
          },
        },
        router: { navigate: (destination: unknown) => { navigateCalls.push(destination) } },
      },
      keymap: { layer: () => {} },
      theme,
    } as unknown as Context

    const cleanup = await TuiPlugin.setup(context)
    disposers.push(async () => { await cleanup?.() })
    const t = await testRender(() => slotClaims[0]!.render({ sessionID: "ses-remove" }), { width: 64, height: 8 })
    disposers.push(() => t.dispose())
    await t.waitForFrame((frame) => frame.includes("Remove worktrunk git worktree"))
    await t.mockMouse.click(2, 1)
    await t.waitForFrame((frame) => frame.includes("Closing session"))

    expect(removalInputs).toEqual([{ sessionID: "ses-remove" }])
    expect(toastCalls).toEqual([{ message: "Removed worktree repo.x", duration: 5000 }])
    expect(closeCalls).toEqual([])
    expect(navigateCalls).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 1050))
    expect(closeCalls).toEqual(["ses-remove"])
    expect(navigateCalls).toEqual([{ type: "home", location: { directory: "/repo" } }])
  })
})

describe("Plugin setup", () => {
  test("core controls work without wt; the integration toggle activates only after detection", async () => {
    const slotClaims: Array<{ append: string; render: (input?: { sessionID?: string }) => JSX.Element }> = []
    let layerFactory: (() => {
      mode: string
      commands: Array<{ id: string; title: string; palette?: boolean; run: () => void }>
    }) | undefined
    let removeSlotCalls = 0
    let unsubCalls = 0
    const toggleCalls: unknown[] = []
    let snapshot: Snapshot = ok([view({ name: "add-ci", mostCurrent: true })])
    const context = {
      client: {
        rpc: () => ({
          get: () => Promise.resolve(snapshot),
          toggleWorktrunk: (input: unknown) => {
            toggleCalls.push(input)
            return Promise.resolve({ enabled: true })
          },
          events: { on: () => () => { unsubCalls++ } },
        }),
      },
      location: { directory: "/tmp/opencode/project" },
      ui: {
        slot: (claim: { append: string; render: (input?: { sessionID?: string }) => JSX.Element }) => {
          slotClaims.push(claim)
          return () => { removeSlotCalls++ }
        },
      },
      keymap: { layer: (factory: NonNullable<typeof layerFactory>) => { layerFactory = factory } },
      theme,
    } as unknown as Context

    const cleanup = await TuiPlugin.setup(context)
    expect(slotClaims.map((claim) => claim.append)).toEqual(["sidebar.content", "prompt.footer"])
    const layer = layerFactory!()
    expect(layer.mode).toBe("global")
    expect(layer.commands.map((command) => command.id)).toEqual(["openspec.toggle-sidebar", "worktrunk.toggle"])
    expect(layer.commands[0].title).toBe("OpenSpec: Toggle Sidebar")
    expect(layer.commands[0].palette).toBe(true)
    expect(layer.commands[1].title).toBe("OpenSpec: Toggle Worktrunk Integration")
    expect(layer.commands[1].palette).toBe(true)
    await layer.commands[1].run()
    expect(toggleCalls).toEqual([])

    // One frame carrying both surfaces: the two slots share one store and one collapse
    // signal. (OpenTUI's global timeline engine serves one test renderer at a time, so
    // the second claim can't get its own testRender — and one frame is the stronger assertion.)
    // hostSidebarVisible simulates the host's own sidebar visibility: flipping it unmounts
    // the panel claim exactly like the host's Hide sidebar keybind (Ctrl+X B).
    snapshot = { ...snapshot, worktrunk: "tier-2" }
    const [hostSidebarVisible, setHostSidebarVisible] = createSignal(true)
    const t = await testRender(() => (
      <box>
        <Show when={hostSidebarVisible()}>{slotClaims[0]!.render({ sessionID: "ses-setup" })}</Show>
        {slotClaims[1]!.render()}
      </box>
    ), { width: 64, height: 8 })
    disposers.push(() => t.dispose())
    // Session-only collapse: a fresh setup always starts expanded — footer hidden.
    // "add-ci 2/7" is the footer's contiguous string; the panel's bar renders `▕…▏ 2/7`.
    await t.waitForFrame((frame) => frame.includes("▼ OpenSpec") && frame.includes("(worktrunk detected)") && frame.includes("▸ add-ci") && !frame.includes("add-ci 2/7"))
    await layer.commands[1].run()
    expect(toggleCalls).toEqual([{}])

    layer.commands[0].run()
    // One signal, two consumers: both surfaces flip in the same frame.
    await t.waitForFrame((frame) => frame.includes("▶ OpenSpec") && frame.includes("Ready to apply add-ci") && frame.includes("add-ci 2/7"))

    await t.mockMouse.click(0, 0) // title line toggles too
    await t.waitForFrame((frame) => frame.includes("▼ OpenSpec") && !frame.includes("add-ci 2/7"))

    // The host hides its whole sidebar: the panel claim unmounts and the footer takes over
    // with no toggle — the opencode-quota-observable doing its job.
    setHostSidebarVisible(false)
    await t.waitForFrame((frame) => frame.includes("add-ci 2/7") && !frame.includes("▼ OpenSpec"))

    // The host sidebar comes back: the footer yields again, same session.
    setHostSidebarVisible(true)
    await t.waitForFrame((frame) => frame.includes("▼ OpenSpec") && !frame.includes("add-ci 2/7"))

    await cleanup?.()
    expect(removeSlotCalls).toBe(2)
    expect(unsubCalls).toBe(2)
  })

  test("foreign events leave both slots unchanged; own events re-render them", async () => {
    type UpdatedHandler = (event: { data: Record<string, unknown>; location?: LocationRef }) => void
    const ownLocation = { directory: "/tmp/opencode/project" as LocationRef["directory"] }
    const foreignLocation = { directory: "/tmp/opencode/other" as LocationRef["directory"] }
    const slotClaims: Array<{ append: string; render: (input?: { sessionID?: string }) => JSX.Element }> = []
    let publish: UpdatedHandler | undefined
    let toggle: (() => void) | undefined
    const context = {
      client: {
        rpc: () => ({
          get: () => Promise.resolve(ok([view({ name: "own", mostCurrent: true })])),
          events: {
            on: (_name: "updated" | "worktrunk-toast", handler: UpdatedHandler) => {
              // Route by event name: only `updated` feeds the snapshot assertions here.
              if (_name === "updated") publish = handler
              return () => {}
            },
          },
        }),
      },
      location: ownLocation,
      ui: {
        slot: (claim: { append: string; render: (input?: { sessionID?: string }) => JSX.Element }) => {
          slotClaims.push(claim)
          return () => {}
        },
      },
      keymap: {
        layer: (factory: () => { commands: Array<{ run: () => void }> }) => {
          toggle = () => factory().commands[0]!.run()
        },
      },
      theme,
    } as unknown as Context

    const cleanup = await TuiPlugin.setup(context)
    disposers.push(async () => {
      await cleanup?.()
    })
    const t = await testRender(() => (
      <box>
        {slotClaims[0]!.render({ sessionID: "ses-location" })}
        {slotClaims[1]!.render()}
      </box>
    ), { width: 64, height: 8 })
    disposers.push(() => t.dispose())
    await t.waitForFrame((frame) => frame.includes("▼ OpenSpec") && frame.includes("▸ own"))

    // Collapse the panel so its collapsed line and the footer are both visible.
    toggle!()
    await t.waitForFrame((frame) => frame.includes("Ready to apply own") && frame.includes("own 2/7"))
    const beforeForeign = t.captureCharFrame()
    publish!({
      data: { snapshot: ok([view({ name: "foreign", completedTasks: 5, mostCurrent: true })]) },
      location: foreignLocation,
    })
    await t.renderOnce()
    expect(t.captureCharFrame()).toBe(beforeForeign)

    publish!({
      data: { snapshot: ok([view({ name: "own-next", completedTasks: 3, mostCurrent: true })]) },
      location: ownLocation,
    })
    await t.waitForFrame((frame) => frame.includes("Ready to apply own-next") && frame.includes("own-next 3/7"))
  })
})

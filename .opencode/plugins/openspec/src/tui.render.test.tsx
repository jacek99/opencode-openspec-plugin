import { afterEach, describe, expect, test } from "bun:test"
import { testRender } from "@opentui/solid"
import { RGBA } from "@opentui/core"
import type { JSX } from "solid-js"
import TuiPlugin, { PanelContent } from "./tui.tsx"

type Context = Parameters<typeof TuiPlugin.setup>[0]
import type { ProposalView, Snapshot } from "./state.ts"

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
  state: "apply",
  completedTasks: 2,
  totalTasks: 7,
  mostCurrent: false,
  ...overrides,
})

const ok = (proposals: ProposalView[]): Snapshot => ({ kind: "ok", proposals })

const disposers: Array<() => Promise<unknown>> = []
afterEach(async () => {
  for (const dispose of disposers.splice(0)) await dispose()
})

async function renderPanel(snapshot: Snapshot, collapsed = false, width = 64) {
  const t = await testRender(() => PanelContent(snapshot, collapsed, theme, () => {}), { width, height: 12 })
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
      view({ name: "older", state: "propose", completedTasks: 0, totalTasks: 0 }),
    ]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("▼ OpenSpec")
    expect(frame).toContain("▸ add-ci")
    expect(frame).toContain("Apply")
    expect(frame).toContain("▕███░░░░░░░▏ 2/7")
    expect(frame).toContain("older")
    expect(frame).not.toContain("▸ older")
    expect(frame).toContain("Propose")
  })

  test("one row per ladder state", async () => {
    const t = await renderPanel(ok([
      view({ name: "e", state: "explore", completedTasks: 0, totalTasks: 0 }),
      view({ name: "p", state: "propose", completedTasks: 0, totalTasks: 0 }),
      view({ name: "a", state: "apply", completedTasks: 0, totalTasks: 0 }),
      view({ name: "r", state: "ready-to-archive", completedTasks: 0, totalTasks: 0 }),
    ]))
    const frame = t.captureCharFrame()
    for (const label of ["Explore", "Propose", "Apply", "Ready to archive"]) expect(frame).toContain(label)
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

test("every visible text is pinned to a theme token, matching the built-in sidebars", async () => {
    // Regression: the panel once left fg unset on all but the bar, so it rendered in the
    // raw terminal default color while MCP / opencode-quota panels followed the theme.
    const t = await renderPanel(ok([
      view({ name: "add-ci", state: "ready-to-archive", completedTasks: 7, totalTasks: 7, mostCurrent: true }),
    ]))
    const spans = (renderer: Awaited<ReturnType<typeof renderPanel>>) => renderer.captureSpans()
    const fg = (renderer: Awaited<ReturnType<typeof renderPanel>>, text: string) => {
      const span = spans(renderer).lines.flatMap((line) => line.spans).find((s) => s.text.includes(text))
      if (!span) throw new Error(`no span containing "${text}"`)
      return span.fg
    }
    expect(fg(t, "▼ OpenSpec").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(fg(t, "▸ add-ci").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(fg(t, "Ready to archive").equals(RGBA.fromHex(theme.text.muted))).toBe(true)
    expect(fg(t, "▕██████████▏ 7/7").equals(RGBA.fromHex(theme.text.feedback.success.base))).toBe(true)

    const empty = await renderPanel(ok([]))
    expect(fg(empty, "No active proposals").equals(RGBA.fromHex(theme.text.muted))).toBe(true)

    const err = await renderPanel({ kind: "cli-unavailable" })
    expect(fg(err, ERROR_ROW).equals(RGBA.fromHex(theme.text.feedback.error.base))).toBe(true)

    const collapsed = await renderPanel(ok([view({ name: "add-ci", mostCurrent: true })]), true)
    expect(fg(collapsed, "▶ OpenSpec").equals(RGBA.fromHex(theme.text.base))).toBe(true)
    expect(fg(collapsed, "Apply add-ci").equals(RGBA.fromHex(theme.text.muted))).toBe(true)

    // The no-tasks branch renders its own label span (no bar sibling) — same muted token.
    const noTasks = await renderPanel(ok([view({ name: "add-ci", completedTasks: 0, totalTasks: 0 })]))
    expect(fg(noTasks, "Apply").equals(RGBA.fromHex(theme.text.muted))).toBe(true)
  })

  test("a proposal without tasks renders the state label with no bar", async () => {
    const t = await renderPanel(ok([view({ name: "add-ci", completedTasks: 0, totalTasks: 0 })]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("Apply")
    expect(frame).not.toContain("▕")
  })

  test("long proposal names stay on one line (wrapMode none)", async () => {
    const t = await renderPanel(ok([view({ name: "x".repeat(40), mostCurrent: true })]), false, 24)
    expect(lines(t.captureCharFrame())).toHaveLength(3) // title, name row, state row
  })

  test("collapsed renders the title and the most-current proposal's detail line", async () => {
    const t = await renderPanel(ok([
      view({ name: "add-ci", mostCurrent: true }),
      view({ name: "older", state: "propose" }),
    ]), true)
    const frame = t.captureCharFrame()
    expect(frame).toContain("▶ OpenSpec")
    expect(frame).toContain("Apply add-ci")
    expect(frame).not.toContain("older")
    expect(frame).not.toContain("▼")
  })

  test("collapsed with no active proposals renders the title alone", async () => {
    const t = await renderPanel(ok([]), true)
    const frame = t.captureCharFrame()
    expect(lines(frame)).toHaveLength(1)
    expect(frame).toContain("▶ OpenSpec")
    expect(frame).not.toContain("No active proposals")
  })

  test("expanded with no active proposals renders the empty state row", async () => {
    const t = await renderPanel(ok([]))
    const frame = t.captureCharFrame()
    expect(frame).toContain("▼ OpenSpec")
    expect(frame).toContain("No active proposals")
  })

  test("cli-unavailable renders the error row when expanded", async () => {
    const t = await renderPanel({ kind: "cli-unavailable" })
    const frame = t.captureCharFrame()
    expect(frame).toContain("▼ OpenSpec")
    expect(frame).toContain(ERROR_ROW)
  })

  test("cli-unavailable still renders the error row when collapsed", async () => {
    const t = await renderPanel({ kind: "cli-unavailable" }, true)
    const frame = t.captureCharFrame()
    expect(frame).toContain("▶ OpenSpec")
    expect(frame).toContain(ERROR_ROW)
  })

  test("no-root renders nothing", async () => {
    const t = await renderPanel({ kind: "no-root" })
    expect(t.captureCharFrame().trim()).toBe("")
  })
})

describe("Plugin setup", () => {
  test("starts expanded; palette command and title click toggle collapse; cleanup disposes slot and store", async () => {
    let slotClaim: { append: string; render: () => JSX.Element } | undefined
    let layerFactory: (() => {
      mode: string
      commands: Array<{ id: string; title: string; palette?: boolean; run: () => void }>
    }) | undefined
    let removeSlotCalls = 0
    let unsubCalls = 0
    const context = {
      client: {
        rpc: () => ({
          get: () => Promise.resolve(ok([view({ name: "add-ci", mostCurrent: true })])),
          events: { on: () => () => { unsubCalls++ } },
        }),
      },
      location: undefined,
      ui: {
        slot: (claim: typeof slotClaim) => {
          slotClaim = claim
          return () => { removeSlotCalls++ }
        },
      },
      keymap: { layer: (factory: NonNullable<typeof layerFactory>) => { layerFactory = factory } },
      theme,
    } as unknown as Context

    const cleanup = await TuiPlugin.setup(context)
    expect(slotClaim?.append).toBe("sidebar.content")
    const layer = layerFactory!()
    expect(layer.mode).toBe("global")
    expect(layer.commands.map((command) => command.id)).toEqual(["openspec.toggle-sidebar"])
    expect(layer.commands[0].title).toBe("OpenSpec: Toggle Sidebar")
    expect(layer.commands[0].palette).toBe(true)

    const t = await testRender(() => slotClaim!.render(), { width: 64, height: 8 })
    disposers.push(() => t.dispose())
    // Session-only collapse: a fresh setup always starts expanded.
    await t.waitForFrame((frame) => frame.includes("▼ OpenSpec") && frame.includes("▸ add-ci"))

    layer.commands[0].run()
    await t.waitForFrame((frame) => frame.includes("▶ OpenSpec") && frame.includes("Apply add-ci"))

    await t.mockMouse.click(0, 0) // title line toggles too
    await t.waitForFrame((frame) => frame.includes("▼ OpenSpec"))

    await cleanup?.()
    expect(removeSlotCalls).toBe(1)
    expect(unsubCalls).toBe(1)
  })
})

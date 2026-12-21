import { describe, expect, test } from "bun:test"
import { openspecRunner } from "./runner.ts"
import type { Exec } from "./cli.ts"

const stubCli = (list: string, status: string, listExit = 0): Exec => async (args) =>
  args[0] === "list" ? { stdout: list, exitCode: listExit } : { stdout: status, exitCode: 0 }

const throwing: Exec = async () => {
  throw new Error("spawn failed")
}

const LIST_TWO = JSON.stringify({
  changes: [
    { name: "add-rate-limit", completedTasks: 2, totalTasks: 4, lastModified: "2026-12-12T15:30:00.000Z", status: "in-progress" },
    { name: "bare-minimum", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-10T09:00:00.000Z", status: "no-tasks" },
  ],
  root: { path: "/tmp/openspec-scratch", source: "nearest" },
})

// Deliberately different order than LIST_TWO to prove the join maps by name and keeps list order.
const STATUS_TWO = JSON.stringify({
  changes: [
    {
      changeName: "bare-minimum",
      artifacts: [
        { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
        { id: "specs", outputPath: "specs/**/*.md", status: "ready", requires: ["proposal"] },
      ],
    },
    {
      changeName: "add-rate-limit",
      artifacts: [
        { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
        { id: "tasks", outputPath: "tasks.md", status: "ready", requires: [] },
      ],
    },
  ],
  root: { path: "/tmp/openspec-scratch", source: "nearest" },
})

const LIST_NO_ROOT = JSON.stringify({
  changes: [],
  root: null,
  status: [
    { severity: "error", code: "no_openspec_root", message: "No OpenSpec root found from the current directory.", target: "openspec.root", fix: "Run openspec init to create a root here." },
  ],
})
const STATUS_EMPTY_OUTSIDE_ROOT = JSON.stringify({
  changes: [],
  message: "No active changes.",
  root: { path: "/tmp/openspec-scratch", source: "implicit" },
})
const LIST_EMPTY = JSON.stringify({
  changes: [],
  message: "No active changes.",
  root: { path: "/tmp/openspec-scratch", source: "nearest" },
})

// 1.17.0 payloads quoted verbatim from research/openspec-cli-1.17.0-contracts.md (§1 list; §2 status
// entry). 1.x extras — missingDeps on blocked artifacts, no message on empty — must pass through the
// same parse path as 2.0.0. The doc quotes only bare-minimum's status entry, so add-rate-limit also
// exercises the fallback for a change `status --all` did not list.
const LIST_1_17 = JSON.stringify({
  changes: [
    { name: "bare-minimum", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-14T01:19:08.323Z", status: "no-tasks" },
    { name: "add-rate-limit", completedTasks: 2, totalTasks: 4, lastModified: "2026-12-14T01:19:08.321Z", status: "in-progress" },
  ],
  root: { path: "/tmp/opencode/openspec-1x/scratch", source: "nearest" },
})
const STATUS_1_17 = JSON.stringify({
  changes: [
    {
      changeName: "bare-minimum",
      artifacts: [
        { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
        { id: "specs", outputPath: "specs/**/*.md", status: "ready", requires: ["proposal"] },
        { id: "design", outputPath: "design.md", status: "ready", requires: ["proposal"] },
        { id: "tasks", outputPath: "tasks.md", status: "blocked", requires: ["specs", "design"], missingDeps: ["specs", "design"] },
      ],
      isPlanningComplete: false,
      isComplete: false,
      applyRequires: ["tasks"],
      nextSteps: ['Run openspec instructions specs --change "bare-minimum" --json before writing that artifact.'],
    },
  ],
  root: { path: "/tmp/opencode/openspec-1x/scratch", source: "nearest" },
})

// 2.0.0 payloads quoted verbatim from research/openspec-cli-2.0.0-contracts.md (§1 list; §2 status
// entry). Same shapes, but blocked artifacts carry no missingDeps there.
const LIST_2_0 = JSON.stringify({
  changes: [
    { name: "add-search", completedTasks: 1, totalTasks: 1, lastModified: "2026-12-13T21:55:01.943Z", status: "complete" },
  ],
  root: { path: "/tmp/opencode/openspec-scratch", source: "nearest" },
})
const STATUS_2_0 = JSON.stringify({
  changes: [
    {
      changeName: "bare-minimum",
      artifacts: [
        { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
        { id: "specs", outputPath: "specs/**/*.md", status: "ready", requires: ["proposal"] },
        { id: "design", outputPath: "design.md", status: "ready", requires: ["proposal"] },
        { id: "tasks", outputPath: "tasks.md", status: "blocked", requires: ["specs", "design"] },
      ],
      isPlanningComplete: false,
      isComplete: false,
      applyRequires: ["tasks"],
      nextSteps: ['Run openspec instructions specs --change "bare-minimum" --json before writing that artifact.'],
    },
  ],
  root: { path: "/tmp/opencode/openspec-scratch", source: "nearest" },
})

describe("openspecRunner", () => {
  const listChange = { name: "x", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-12T15:30:00.000Z", status: "no-tasks" }
  const statusChange = { changeName: "x", artifacts: [{ id: "tasks", status: "ready" }] }
  const asList = (change: unknown) => JSON.stringify({ changes: [change] })
  const asStatus = (change: unknown) => JSON.stringify({ changes: [change] })
  const validList = asList(listChange)
  const validStatus = asStatus(statusChange)

  test("joins list and status by name, keeping list order and fields", async () => {
    const result = await openspecRunner({ exec: stubCli(LIST_TWO, STATUS_TWO) })
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "add-rate-limit",
          lastModified: "2026-12-12T15:30:00.000Z",
          completedTasks: 2,
          totalTasks: 4,
          taskStatus: "in-progress",
          artifacts: [
            { id: "proposal", status: "done" },
            { id: "tasks", status: "ready" },
          ],
        },
        {
          name: "bare-minimum",
          lastModified: "2026-12-10T09:00:00.000Z",
          completedTasks: 0,
          totalTasks: 0,
          taskStatus: "no-tasks",
          artifacts: [
            { id: "proposal", status: "done" },
            { id: "specs", status: "ready" },
          ],
        },
      ],
    })
  })

  test("reports no-root from the list envelope's no_openspec_root error", async () => {
    const exec = stubCli(LIST_NO_ROOT, STATUS_EMPTY_OUTSIDE_ROOT, 1)
    expect(await openspecRunner({ exec })).toEqual({ kind: "no-root" })
  })

  test("passes the project cwd to both CLI spawns", async () => {
    const seen: (string | undefined)[] = []
    const exec: Exec = async (args, options) => {
      seen.push(options?.cwd)
      return args[0] === "list" ? { stdout: LIST_EMPTY, exitCode: 0 } : { stdout: STATUS_EMPTY_OUTSIDE_ROOT, exitCode: 0 }
    }
    expect(await openspecRunner({ exec, cwd: "/tmp/opencode/project" })).toEqual({ kind: "ok", proposals: [] })
    expect(seen).toEqual(["/tmp/opencode/project", "/tmp/opencode/project"])
  })

  test("empty root is ok with zero proposals", async () => {
    const exec = stubCli(LIST_EMPTY, STATUS_EMPTY_OUTSIDE_ROOT)
    expect(await openspecRunner({ exec })).toEqual({ kind: "ok", proposals: [] })
  })

  test("an unavailable startup probe returns before spawning", async () => {
    let calls = 0
    const exec: Exec = async () => {
      calls++
      return { stdout: LIST_EMPTY, exitCode: 0 }
    }
    expect(await openspecRunner({ exec, status: { kind: "cli-unavailable" } })).toEqual({ kind: "cli-unavailable" })
    expect(calls).toBe(0)
  })

  test("malformed JSON from either call is cli-unavailable", async () => {
    expect(await openspecRunner({ exec: stubCli("✖ Error: not JSON", STATUS_TWO, 1) })).toEqual({ kind: "cli-unavailable" })
    expect(await openspecRunner({ exec: stubCli(LIST_TWO, "internal panic") })).toEqual({ kind: "cli-unavailable" })
  })

  test.each([
    { name: "non-object list envelope", list: "null", status: validStatus },
    { name: "missing list changes", list: "{}", status: validStatus },
    { name: "non-array list changes", list: '{"changes":{}}', status: validStatus },
    { name: "non-object list change", list: asList(null), status: validStatus },
    { name: "non-string list name", list: asList({ ...listChange, name: 1 }), status: validStatus },
    { name: "non-finite completed tasks", list: asList(listChange).replace('"completedTasks":0', '"completedTasks":1e400'), status: validStatus },
    { name: "non-number total tasks", list: asList({ ...listChange, totalTasks: "0" }), status: validStatus },
    { name: "non-string last modified", list: asList({ ...listChange, lastModified: 1 }), status: validStatus },
    { name: "non-string task status", list: asList({ ...listChange, status: 1 }), status: validStatus },
    { name: "non-array list status", list: JSON.stringify({ changes: [], status: {} }), status: validStatus },
    { name: "non-object list status entry", list: JSON.stringify({ changes: [], status: [null] }), status: validStatus },
    { name: "non-string list status code", list: JSON.stringify({ changes: [], status: [{ code: 1 }] }), status: validStatus },
    { name: "non-object status envelope", list: validList, status: "null" },
    { name: "missing status changes", list: validList, status: "{}" },
    { name: "non-array status changes", list: validList, status: '{"changes":{}}' },
    { name: "non-object status change", list: validList, status: asStatus(null) },
    { name: "non-string status change name", list: validList, status: asStatus({ ...statusChange, changeName: 1 }) },
    { name: "non-array artifacts", list: validList, status: asStatus({ ...statusChange, artifacts: {} }) },
    { name: "non-object artifact", list: validList, status: asStatus({ ...statusChange, artifacts: [null] }) },
    { name: "non-string artifact id", list: validList, status: asStatus({ changeName: "x", artifacts: [{ id: 1, status: "ready" }] }) },
    { name: "non-string artifact status", list: validList, status: asStatus({ changeName: "x", artifacts: [{ id: "tasks", status: 1 }] }) },
  ])("$name is cli-unavailable", async ({ list, status }) => {
    expect(await openspecRunner({ exec: stubCli(list, status) })).toEqual({ kind: "cli-unavailable" })
  })

  test("spawn failure is cli-unavailable", async () => {
    expect(await openspecRunner({ exec: throwing })).toEqual({ kind: "cli-unavailable" })
  })

  test("unknown status vocabulary is cli-unavailable", async () => {
    const badTask = JSON.stringify({ changes: [{ name: "x", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-12T15:30:00.000Z", status: "weird" }] })
    expect(await openspecRunner({ exec: stubCli(badTask, STATUS_TWO) })).toEqual({ kind: "cli-unavailable" })

    const badArtifact = JSON.stringify({ changes: [{ changeName: "add-rate-limit", artifacts: [{ id: "tasks", status: "pending" }] }] })
    expect(await openspecRunner({ exec: stubCli(LIST_TWO, badArtifact) })).toEqual({ kind: "cli-unavailable" })
  })

  test("a skip_specs change's skipped artifact parses and is carried as reported", async () => {
    const list = JSON.stringify({
      changes: [
        { name: "enforce-prerelease-tag-suffix", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-20T12:00:00.000Z", status: "no-tasks" },
      ],
    })
    const status = JSON.stringify({
      changes: [
        {
          changeName: "enforce-prerelease-tag-suffix",
          artifacts: [
            { id: "proposal", outputPath: "proposal.md", status: "done", requires: [] },
            { id: "specs", outputPath: "specs/**/*.md", status: "skipped", requires: ["proposal"] },
          ],
        },
      ],
    })
    const result = await openspecRunner({ exec: stubCli(list, status) })
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "enforce-prerelease-tag-suffix",
          lastModified: "2026-12-20T12:00:00.000Z",
          completedTasks: 0,
          totalTasks: 0,
          taskStatus: "no-tasks",
          artifacts: [
            { id: "proposal", status: "done" },
            { id: "specs", status: "skipped" },
          ],
        },
      ],
    })
  })

  test("1.17.0 research payloads pass through the same path, missingDeps tolerated", async () => {
    const result = await openspecRunner({ exec: stubCli(LIST_1_17, STATUS_1_17) })
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "bare-minimum",
          lastModified: "2026-12-14T01:19:08.323Z",
          completedTasks: 0,
          totalTasks: 0,
          taskStatus: "no-tasks",
          artifacts: [
            { id: "proposal", status: "done" },
            { id: "specs", status: "ready" },
            { id: "design", status: "ready" },
            { id: "tasks", status: "blocked" },
          ],
        },
        {
          name: "add-rate-limit",
          lastModified: "2026-12-14T01:19:08.321Z",
          completedTasks: 2,
          totalTasks: 4,
          taskStatus: "in-progress",
          artifacts: [],
        },
      ],
    })
  })

  test("2.0.0 research payloads pass through the same path, no missingDeps", async () => {
    // The doc's two quoted payloads share no change name; the join yields add-search with no artifacts.
    const result = await openspecRunner({ exec: stubCli(LIST_2_0, STATUS_2_0) })
    expect(result).toEqual({
      kind: "ok",
      proposals: [
        {
          name: "add-search",
          lastModified: "2026-12-13T21:55:01.943Z",
          completedTasks: 1,
          totalTasks: 1,
          taskStatus: "complete",
          artifacts: [],
        },
      ],
    })
  })

  test("1.x archived:true extra is tolerated", async () => {
    // The default listing excludes archived (the runner never passes --all/--archived); this only
    // proves the parse path tolerates the 1.x extra field, quoted verbatim from the research doc.
    const list = JSON.stringify({
      changes: [
        { name: "2026-12-13-bare-minimum", completedTasks: 0, totalTasks: 0, lastModified: "2026-12-14T01:19:08.323Z", status: "no-tasks", archived: true },
      ],
      root: { path: "/tmp/opencode/openspec-1x/scratch", source: "nearest" },
    })
    expect(await openspecRunner({ exec: stubCli(list, STATUS_EMPTY_OUTSIDE_ROOT) })).toEqual({
      kind: "ok",
      proposals: [
        { name: "2026-12-13-bare-minimum", lastModified: "2026-12-14T01:19:08.323Z", completedTasks: 0, totalTasks: 0, taskStatus: "no-tasks", artifacts: [] },
      ],
    })
  })

  test("1.17.0 empty list without a message field is still ok with zero proposals", async () => {
    const list = JSON.stringify({ changes: [], root: { path: "/tmp/opencode/openspec-1x/scratch", source: "nearest" } })
    expect(await openspecRunner({ exec: stubCli(list, STATUS_EMPTY_OUTSIDE_ROOT) })).toEqual({ kind: "ok", proposals: [] })
  })
})

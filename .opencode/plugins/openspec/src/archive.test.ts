import { describe, expect, test } from "bun:test"
import { matchArchiveEnd, matchArchiveStart, createShellEventHandler } from "./archive.ts"
import type { ArchiveEnd, ArchiveStart } from "./archive.ts"

describe("matchArchiveStart", () => {
  test("instructions archive yields the --change name, quotes stripped", () => {
    expect(matchArchiveStart('openspec instructions archive --change "sidebar-archiving-state" --json')).toEqual({
      kind: "named",
      name: "sidebar-archiving-state",
    })
  })

  test("instructions archive accepts --change=value", () => {
    expect(matchArchiveStart("openspec instructions archive --change=sidebar-archiving-state --json")).toEqual({
      kind: "named",
      name: "sidebar-archiving-state",
    })
  })

  test("instructions archive without --change marks all", () => {
    expect(matchArchiveStart("openspec instructions archive --json")).toEqual({ kind: "all" })
  })

  test("instructions archive with a flag-looking --change value marks all", () => {
    expect(matchArchiveStart("openspec instructions archive --change --json")).toEqual({ kind: "all" })
  })

  test("classic archive yields the first positional name", () => {
    expect(matchArchiveStart("openspec archive sidebar-archiving-state")).toEqual({
      kind: "named",
      name: "sidebar-archiving-state",
    })
  })

  test("boolean flags before the name do not consume it", () => {
    expect(matchArchiveStart("openspec archive -y --skip-specs --no-validate --json sidebar-archiving-state")).toEqual({
      kind: "named",
      name: "sidebar-archiving-state",
    })
  })

  test("value-taking --store consumes its id before the name", () => {
    expect(matchArchiveStart("openspec archive --store my-store sidebar-archiving-state")).toEqual({
      kind: "named",
      name: "sidebar-archiving-state",
    })
  })

  test("self-contained --store=id does not consume the name", () => {
    expect(matchArchiveStart("openspec archive --store=my-store sidebar-archiving-state")).toEqual({
      kind: "named",
      name: "sidebar-archiving-state",
    })
  })

  test("classic archive with no name marks all", () => {
    expect(matchArchiveStart("openspec archive")).toEqual({ kind: "all" })
  })

  test("non-archive openspec commands do not match", () => {
    expect(matchArchiveStart("openspec list --json")).toBeUndefined()
  })

  test("instructions for another artifact does not match", () => {
    expect(matchArchiveStart("openspec instructions apply --change sidebar-archiving-state --json")).toBeUndefined()
  })

  test("unrelated commands do not match", () => {
    expect(matchArchiveStart("git status")).toBeUndefined()
  })

  test("mv into the archive dir is not a start", () => {
    expect(matchArchiveStart('mv "openspec/changes/foo" "openspec/changes/archive/foo"')).toBeUndefined()
  })
})

describe("matchArchiveEnd", () => {
  test("classic archive ends mutate", () => {
    expect(matchArchiveEnd("openspec archive sidebar-archiving-state")).toEqual({ kind: "classic" })
  })

  test("instructions archive ends do not clear", () => {
    expect(matchArchiveEnd("openspec instructions archive --change sidebar-archiving-state --json")).toBeUndefined()
  })

  test("mv into changes/archive ends mutate", () => {
    expect(matchArchiveEnd('mv "openspec/changes/foo" "openspec/changes/archive/foo-2026-12-16"')).toEqual({ kind: "move" })
  })

  test("mv to a non-archive destination does not match", () => {
    expect(matchArchiveEnd("mv openspec/changes/foo /tmp/foo")).toBeUndefined()
  })

  test("mkdir of the archive dir does not match", () => {
    expect(matchArchiveEnd("mkdir -p openspec/changes/archive")).toBeUndefined()
  })

  test("unrelated commands do not match", () => {
    expect(matchArchiveEnd("git status")).toBeUndefined()
  })
})

describe("createShellEventHandler", () => {
  const directory = "/home/jacek/project"

  const harness = () => {
    const marked: Array<{ start: ArchiveStart; shellId: string }> = []
    const ended: Array<{ end: ArchiveEnd; shellId: string }> = []
    return {
      marked,
      ended,
      handler: createShellEventHandler({
        directory,
        markArchive: (start, shellId) => marked.push({ start, shellId }),
        endArchive: (end, shellId) => ended.push({ end, shellId }),
      }),
    }
  }

  test("a started instructions archive in the project directory marks the parsed change", () => {
    const { handler, marked, ended } = harness()
    handler({
      type: "session.shell.started",
      location: { directory },
      data: { shell: { id: "shell-1", command: 'openspec instructions archive --change "foo" --json', cwd: directory } },
    })
    expect(marked).toEqual([{ start: { kind: "named", name: "foo" }, shellId: "shell-1" }])
    expect(ended).toEqual([])
  })

  test("an event from another project directory is ignored", () => {
    const { handler, marked, ended } = harness()
    handler({
      type: "session.shell.started",
      location: { directory: "/somewhere/else" },
      data: { shell: { id: "shell-1", command: "openspec archive foo", cwd: "/somewhere/else" } },
    })
    expect(marked).toEqual([])
    expect(ended).toEqual([])
  })

  test("a missing location falls back to the shell cwd", () => {
    const { handler, marked } = harness()
    handler({
      type: "session.shell.started",
      data: { shell: { id: "shell-1", command: "openspec archive foo", cwd: directory } },
    })
    expect(marked).toEqual([{ start: { kind: "named", name: "foo" }, shellId: "shell-1" }])
  })

  test("a cwd outside the project is ignored without location", () => {
    const { handler, marked, ended } = harness()
    handler({
      type: "session.shell.ended",
      data: { shell: { id: "shell-1", command: "openspec archive foo", cwd: "/somewhere/else" } },
    })
    expect(marked).toEqual([])
    expect(ended).toEqual([])
  })

  test("an ended classic archive routes to endArchive", () => {
    const { handler, ended } = harness()
    handler({
      type: "session.shell.ended",
      location: { directory },
      data: { shell: { id: "shell-2", command: "openspec archive foo", cwd: directory } },
    })
    expect(ended).toEqual([{ end: { kind: "classic" }, shellId: "shell-2" }])
  })

  test("an ended instructions archive stays sticky: no clear, no refresh", () => {
    const { handler, marked, ended } = harness()
    handler({
      type: "session.shell.ended",
      location: { directory },
      data: { shell: { id: "shell-3", command: "openspec instructions archive --change foo --json", cwd: directory } },
    })
    expect(marked).toEqual([])
    expect(ended).toEqual([])
  })

  test("non-archive commands are ignored", () => {
    const { handler, marked, ended } = harness()
    handler({
      type: "session.shell.started",
      location: { directory },
      data: { shell: { id: "shell-4", command: "git status", cwd: directory } },
    })
    handler({
      type: "session.shell.ended",
      location: { directory },
      data: { shell: { id: "shell-5", command: "bun test", cwd: directory } },
    })
    expect(marked).toEqual([])
    expect(ended).toEqual([])
  })
})

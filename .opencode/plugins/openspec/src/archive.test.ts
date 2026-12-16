import { describe, expect, test } from "bun:test"
import {
  createShellEventHandler,
  createToolEventHandler,
  matchArchiveEnd,
  matchArchiveStart,
} from "./archive.ts"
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

  test("a targeted start after && is recognized", () => {
    expect(matchArchiveStart("git status && openspec instructions archive --change add-ci --json")).toEqual({
      kind: "named",
      name: "add-ci",
    })
  })

  test("a legacy start in a pipeline is recognized", () => {
    expect(matchArchiveStart("echo plan | openspec archive add-ci")).toEqual({ kind: "named", name: "add-ci" })
  })

  test("an ambiguous start in a compound command marks all", () => {
    expect(matchArchiveStart("git status && openspec instructions archive --json")).toEqual({ kind: "all" })
  })

  test("a start on a later line is recognized", () => {
    expect(matchArchiveStart("git status\nopenspec archive add-ci")).toEqual({ kind: "named", name: "add-ci" })
  })

  test("fd duplication redirects do not consume archive names", () => {
    expect(matchArchiveStart("openspec archive 2>&1 add-ci")).toEqual({ kind: "named", name: "add-ci" })
    expect(matchArchiveStart("openspec instructions archive 2>&1 --change add-ci --json")).toEqual({
      kind: "named",
      name: "add-ci",
    })
    expect(matchArchiveStart('echo "openspec archive 2>&1 add-ci"')).toBeUndefined()
  })

  test("quoted and escaped starts containing && and ; are inert", () => {
    expect(matchArchiveStart('echo "before && openspec archive add-ci; echo done"')).toBeUndefined()
    expect(matchArchiveStart("echo 'before; openspec instructions archive --change add-ci; echo done'")).toBeUndefined()
    expect(matchArchiveStart("echo before \\; openspec archive add-ci")).toBeUndefined()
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

  test("a test-guarded mv ends mutate", () => {
    expect(
      matchArchiveEnd(
        "test ! -e openspec/changes/archive/add-ci && mv openspec/changes/add-ci openspec/changes/archive/add-ci",
      ),
    ).toEqual({ kind: "move" })
  })

  test("an mv in an if/else compound ends mutate", () => {
    expect(
      matchArchiveEnd(
        "mkdir -p openspec/changes/archive && if test -e openspec/changes/add-ci; then echo exists; else mv openspec/changes/add-ci openspec/changes/archive/add-ci; fi",
      ),
    ).toEqual({ kind: "move" })
  })

  test("quoted moves containing && and ; stay inert", () => {
    expect(matchArchiveEnd("printf 'before && mv openspec/changes/add-ci openspec/changes/archive/add-ci; echo done'"))
      .toBeUndefined()
  })

  test("a no-op compound command does not end mutate", () => {
    expect(matchArchiveEnd("git status && bun test")).toBeUndefined()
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

  test("an ended compound mv routes cleanup and refresh through endArchive", () => {
    const { handler, ended } = harness()
    handler({
      type: "session.shell.ended",
      location: { directory },
      data: {
        shell: {
          id: "shell-6",
          command: "test ! -e openspec/changes/archive/foo && mv openspec/changes/foo openspec/changes/archive/foo",
          cwd: directory,
        },
      },
    })
    expect(ended).toEqual([{ end: { kind: "move" }, shellId: "shell-6" }])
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

describe("createToolEventHandler", () => {
  const directory = "project"

  const harness = (resolve: (sessionID: string) => Promise<string> = () => Promise.resolve(directory)) => {
    const marked: Array<{ start: ArchiveStart; shellId: string }> = []
    const ended: Array<{ end: ArchiveEnd; shellId: string }> = []
    const errors: unknown[] = []
    const sessionIDs: string[] = []
    return {
      marked,
      ended,
      errors,
      sessionIDs,
      handler: createToolEventHandler({
        directory,
        sessionDirectory: (sessionID) => {
          sessionIDs.push(sessionID)
          return resolve(sessionID)
        },
        markArchive: (start, shellId) => marked.push({ start, shellId }),
        endArchive: (end, shellId) => ended.push({ end, shellId }),
        onError: (error) => errors.push(error),
      }),
    }
  }

  test("a before shell tool call with workdir marks under its call ID", async () => {
    const { handler, marked, ended, sessionIDs } = harness()
    await handler(
      { tool: "shell", id: "call-1", sessionID: "ses-1", input: { command: "openspec archive add-ci", workdir: directory } },
      "start",
    )
    expect(marked).toEqual([{ start: { kind: "named", name: "add-ci" }, shellId: "call-1" }])
    expect(ended).toEqual([])
    expect(sessionIDs).toEqual([])
  })

  test("non-shell tools are ignored", async () => {
    const { handler, marked, ended } = harness()
    await handler({ tool: "read", id: "call-1", sessionID: "ses-1", input: { command: "openspec archive add-ci" } }, "start")
    expect(marked).toEqual([])
    expect(ended).toEqual([])
  })

  test("a non-archive shell command skips the session lookup", async () => {
    const { handler, marked, ended, sessionIDs } = harness()
    await handler({ tool: "shell", id: "call-6", sessionID: "ses-6", input: { command: "git status" } }, "start")
    expect(marked).toEqual([])
    expect(ended).toEqual([])
    expect(sessionIDs).toEqual([])
  })

  test("a missing workdir resolves the owning session's directory", async () => {
    const { handler, marked, sessionIDs } = harness()
    await handler({ tool: "shell", id: "call-2", sessionID: "ses-2", input: { command: "openspec archive add-ci" } }, "start")
    expect(marked).toEqual([{ start: { kind: "named", name: "add-ci" }, shellId: "call-2" }])
    expect(sessionIDs).toEqual(["ses-2"])
  })

  test("a workdir outside the project is ignored without a session lookup", async () => {
    const { handler, marked, ended, sessionIDs } = harness()
    await handler(
      { tool: "shell", id: "call-3", sessionID: "ses-3", input: { command: "openspec archive add-ci", workdir: "/elsewhere" } },
      "start",
    )
    expect(marked).toEqual([])
    expect(ended).toEqual([])
    expect(sessionIDs).toEqual([])
  })

  test("an after compound mv ends under its call ID", async () => {
    const { handler, ended } = harness()
    await handler(
      {
        tool: "shell",
        id: "call-4",
        sessionID: "ses-4",
        input: { command: "test ! -e x && mv openspec/changes/add-ci openspec/changes/archive/add-ci", workdir: directory },
      },
      "end",
    )
    expect(ended).toEqual([{ end: { kind: "move" }, shellId: "call-4" }])
  })

  test("a session lookup failure is reported and never blocks the shell call", async () => {
    const failure = new Error("session unavailable")
    const { handler, marked, ended, errors } = harness(() => Promise.reject(failure))
    await handler({ tool: "shell", id: "call-5", sessionID: "ses-5", input: { command: "openspec archive add-ci" } }, "start")
    expect(errors).toEqual([failure])
    expect(marked).toEqual([])
    expect(ended).toEqual([])
  })
})

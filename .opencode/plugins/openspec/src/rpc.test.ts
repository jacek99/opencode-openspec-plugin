import { describe, expect, test } from "bun:test"
import { openspecRpc } from "./rpc.ts"
import type { Snapshot } from "./state.ts"
import type { RemovalResult } from "./worktrunk.ts"

const output = openspecRpc.methods.get.output["~standard"]
const eventSchema = openspecRpc.events.updated.schema["~standard"]

const full: Snapshot = {
  kind: "ok",
  directory: "/proj",
  proposals: [
    { name: "add-ci", lastModified: "2026-12-14", state: "ready-to-apply", completedTasks: 2, totalTasks: 7, mostCurrent: true },
  ],
}

describe("rpc snapshot schema (Standard Schema)", () => {
  test("a full ok snapshot passes through unchanged, lastModified included", async () => {
    expect(await output.validate(full)).toEqual({ value: full })
  })

  test("ok snapshots keep their detached activity on the wire", async () => {
    const withActivity: Snapshot = { ...full, activity: "exploring" }
    expect(await output.validate(withActivity)).toEqual({ value: withActivity })
    expect(await eventSchema.validate({ snapshot: withActivity })).toEqual({ value: { snapshot: withActivity } })
  })

  test("an ok value without proposals is rejected", async () => {
    expect(await output.validate({ kind: "ok" })).toHaveProperty("issues")
    expect(await output.validate({ kind: "ok", directory: "/proj" })).toHaveProperty("issues")
  })

  test("a snapshot from a server predating the stamp passes through without a directory", async () => {
    expect(await output.validate({ kind: "ok", proposals: [] })).toEqual({ value: { kind: "ok", proposals: [] } })
    expect(await output.validate({ kind: "no-root" })).toEqual({ value: { kind: "no-root" } })
  })

  test("no-root and cli-unavailable pass through with their directory", async () => {
    expect(await output.validate({ kind: "no-root", directory: "/proj" })).toEqual({ value: { kind: "no-root", directory: "/proj" } })
    expect(await output.validate({ kind: "cli-unavailable", directory: "/proj" })).toEqual({ value: { kind: "cli-unavailable", directory: "/proj" } })
  })

  test("non-objects are rejected", async () => {
    expect(await output.validate(null)).toHaveProperty("issues")
    expect(await output.validate("ok")).toHaveProperty("issues")
  })

  test("event payloads pass through only with a valid snapshot", async () => {
    expect(await eventSchema.validate({ snapshot: full })).toEqual({ value: { snapshot: full } })
    expect(await eventSchema.validate({ snapshot: { kind: "ok" } })).toHaveProperty("issues")
    expect(await eventSchema.validate({})).toHaveProperty("issues")
  })
  test("an ok snapshot carrying the removal gate flag passes through", async () => {
    const gated: Snapshot = { ...full, worktrunk: "tier-2", worktrunkRemove: true }
    expect(await output.validate(gated)).toEqual({ value: gated })
    const blocked: Snapshot = { ...full, worktrunk: "tier-2", worktrunkBlocked: true }
    expect(await output.validate(blocked)).toEqual({ value: blocked })
  })
})

describe("rpc removeWorktrunk schemas", () => {
  const input = openspecRpc.methods.removeWorktrunk.input["~standard"]
  const removal = openspecRpc.methods.removeWorktrunk.output["~standard"]
  test("a non-empty session id passes; missing or empty is rejected", async () => {
    expect(await input.validate({ sessionID: "ses_1" })).toEqual({ value: { sessionID: "ses_1" } })
    expect(await input.validate({ sessionID: "" })).toHaveProperty("issues")
    expect(await input.validate({})).toHaveProperty("issues")
    expect(await input.validate(null)).toHaveProperty("issues")
  })
  test("success and failure results pass through unchanged", async () => {
    const ok: RemovalResult = { ok: true, message: "Removed worktree JIRA-99-x; branch deleted", home: "/repo" }
    const refused: RemovalResult = { ok: false, message: "wt remove refused: uncommitted changes — worktree kept" }
    expect(await removal.validate(ok)).toEqual({ value: ok })
    expect(await removal.validate(refused)).toEqual({ value: refused })
    expect(await removal.validate({ ok: "yes", message: 1 })).toHaveProperty("issues")
    expect(await removal.validate({})).toHaveProperty("issues")
    expect(await removal.validate({ ok: true, message: "removed" })).toHaveProperty("issues")
    expect(await removal.validate({ ok: true, message: "removed", home: 7 })).toHaveProperty("issues")
  })
  test("every pull status passes; unknown statuses and non-string errors are rejected", async () => {
    for (const status of ["pulled", "skipped", "failed"] as const) {
      const result = { ok: true, message: "removed", pull: { status, error: "detail" }, home: "/repo" }
      expect(await removal.validate(result)).toEqual({ value: result })
    }
    expect(await removal.validate({ ok: true, message: "removed", pull: { status: "running" } })).toHaveProperty("issues")
    expect(await removal.validate({ ok: true, message: "removed", pull: { status: "failed", error: 1 } })).toHaveProperty("issues")
  })
})

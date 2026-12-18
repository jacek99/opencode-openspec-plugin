import { describe, expect, test } from "bun:test"
import { openspecRpc } from "./rpc.ts"
import type { Snapshot } from "./state.ts"

const output = openspecRpc.methods.get.output["~standard"]
const eventSchema = openspecRpc.events.updated.schema["~standard"]

const full: Snapshot = {
  kind: "ok",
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
  })

  test("no-root and cli-unavailable pass through", async () => {
    expect(await output.validate({ kind: "no-root" })).toEqual({ value: { kind: "no-root" } })
    expect(await output.validate({ kind: "cli-unavailable" })).toEqual({ value: { kind: "cli-unavailable" } })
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
})

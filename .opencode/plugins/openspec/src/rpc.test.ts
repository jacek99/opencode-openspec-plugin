import { describe, expect, test } from "bun:test"
import { openspecRpc } from "./rpc.ts"

// Contract smoke: importing this module proves @opencode/schema/rpc resolves at runtime
// (transitive via @opencode/plugin) and that both halves of the boundary are defined.
describe("openspecRpc contract", () => {
  test("defines the get method and the updated event", () => {
    expect(openspecRpc.id).toBe("openspec")
    expect(openspecRpc.methods.get).toBeDefined()
    expect(openspecRpc.events.updated).toBeDefined()
  })
})

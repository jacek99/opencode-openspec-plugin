import { Rpc } from "@opencode/plugin/rpc"
import type { StandardSchemaV1 } from "@standard-schema/spec"
import { isSnapshot, type Snapshot } from "./state.ts"

// Standard Schema validators, NOT JSON Schema literals: the host converts JSON Schema to
// Effect Schema and re-encodes values, which dropped proposal fields on the wire and then
// stripped the union down to { kind } client-side (observed live). The Standard Schema path
// runs our validator and passes the value through untouched on both server and client.
const snapshotSchema: StandardSchemaV1<unknown, Snapshot> = {
  "~standard": {
    version: 1,
    vendor: "openspec",
    validate: (value: unknown) =>
      isSnapshot(value) ? { value } : { issues: [{ message: "invalid openspec snapshot" }] },
  },
}

/** Passthrough validator for the toggle's output: carries the new enabled state (D8). */
const enabledSchema: StandardSchemaV1<unknown, { enabled: boolean }> = {
  "~standard": {
    version: 1,
    vendor: "openspec",
    validate: (value: unknown) =>
      typeof (value as { enabled?: unknown } | null)?.enabled === "boolean"
        ? { value: value as { enabled: boolean } }
        : { issues: [{ message: "invalid worktrunk toggle output" }] },
  },
}

export const openspecRpc = Rpc.define({
  id: "openspec",
  methods: {
    // Returns the current-truth snapshot; real after the poller's first cycle (entry awaits ready).
    get: {
      input: {},
      output: snapshotSchema,
    },
    // Flips the persisted worktrunk toggle server-side (D8): no input, the passthrough
    // validator carries the new state back to the command's caller.
    toggleWorktrunk: {
      input: {},
      output: enabledSchema,
    },
  },
  events: {
    // Emitted once per actual snapshot change.
    updated: {
      schema: {
        "~standard": {
          version: 1,
          vendor: "openspec",
          validate: (value: unknown) => {
            const snapshot = (value as { snapshot?: unknown } | null)?.snapshot
            return isSnapshot(snapshot)
              ? { value: value as Record<string, unknown> }
              : { issues: [{ message: "invalid openspec snapshot event" }] }
          },
        },
      },
    },
    // Emitted when a worktree creation starts, one field: the folder name (D7).
    "worktrunk-toast": {
      schema: {
        "~standard": {
          version: 1,
          vendor: "openspec",
          validate: (value: unknown) => {
            const folder = (value as { folder?: unknown } | null)?.folder
            return typeof folder === "string"
              ? { value: value as Record<string, unknown> }
              : { issues: [{ message: "invalid worktrunk toast event" }] }
          },
        },
      },
    },
  },
})

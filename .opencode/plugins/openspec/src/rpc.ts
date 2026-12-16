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

export const openspecRpc = Rpc.define({
  id: "openspec",
  methods: {
    // Returns the current-truth snapshot; real after the poller's first cycle (entry awaits ready).
    get: {
      input: {},
      output: snapshotSchema,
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
  },
})

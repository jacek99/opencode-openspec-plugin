import { Rpc } from "@opencode/plugin/rpc"
import type { StandardSchemaV1 } from "@standard-schema/spec"
import { isSnapshot, type Snapshot } from "./state.ts"
import type { RemovalResult } from "./worktrunk.ts"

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

/** Input for the removal RPC: the session to move home before the worktree vanishes. */
const sessionIdSchema: StandardSchemaV1<unknown, { sessionID: string }> = {
  "~standard": {
    version: 1,
    vendor: "openspec",
    validate: (value: unknown) => {
      const sessionID = (value as { sessionID?: unknown } | null)?.sessionID
      return typeof sessionID === "string" && sessionID.length > 0
        ? { value: value as { sessionID: string } }
        : { issues: [{ message: "invalid session id" }] }
    },
  },
}
/** Passthrough validator for the removal result: the toast text rides the RPC result,
 * not an event — events are location-scoped and the session has moved home by then. A
 * success must carry the home directory it moved to, so the TUI never navigates blind. */
const removalSchema: StandardSchemaV1<unknown, RemovalResult> = {
  "~standard": {
    version: 1,
    vendor: "openspec",
    validate: (value: unknown) => {
      const result = value as { ok?: unknown; message?: unknown; pull?: unknown; home?: unknown } | null
      if (typeof result?.ok !== "boolean" || typeof result.message !== "string" || (result.ok && typeof result.home !== "string")) {
        return { issues: [{ message: "invalid worktrunk removal output" }] }
      }
      if (result.pull !== undefined) {
        const pull = result.pull as { status?: unknown; error?: unknown } | null
        const validStatus = pull?.status === "pulled" || pull?.status === "skipped" || pull?.status === "failed"
        if (!validStatus || (pull.error !== undefined && typeof pull.error !== "string")) {
          return { issues: [{ message: "invalid worktrunk removal output" }] }
        }
      }
      return { value: value as RemovalResult }
    },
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
    // Moves the session home, removes the recorded worktree, republishes; the result
    // carries the success/failure toast text back to the clicking panel.
    removeWorktrunk: {
      input: sessionIdSchema,
      output: removalSchema,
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

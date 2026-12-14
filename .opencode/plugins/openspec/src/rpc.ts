import { Rpc } from "@opencode/schema/rpc"

// JSON Schema literals mirroring the `Snapshot` union from state.ts — the shared boundary the
// server publishes and the future TUI part (slice 3) subscribes to.
const proposalViewSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    lastModified: { type: "string" },
    state: { type: "string", enum: ["explore", "propose", "apply", "ready-to-archive"] },
    completedTasks: { type: "integer" },
    totalTasks: { type: "integer" },
    mostCurrent: { type: "boolean" },
  },
  required: ["name", "lastModified", "state", "completedTasks", "totalTasks", "mostCurrent"],
} as const

const snapshotSchema = {
  anyOf: [
    {
      type: "object",
      properties: { kind: { const: "ok" }, proposals: { type: "array", items: proposalViewSchema } },
      required: ["kind", "proposals"],
    },
    { type: "object", properties: { kind: { const: "no-root" } }, required: ["kind"] },
    { type: "object", properties: { kind: { const: "cli-unavailable" } }, required: ["kind"] },
  ],
} as const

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
      schema: { type: "object", properties: { snapshot: snapshotSchema }, required: ["snapshot"] },
    },
  },
})

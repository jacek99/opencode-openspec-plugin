import { Plugin } from "@opencode/plugin/effect"
import { Effect } from "effect"
import { cliLogLine, initCli } from "./cli.ts"

export default Plugin.define({
  id: "openspec",
  // Effect form: Promise-plugin console.log never reaches the server log (the host swallows plugin
  // stdout), while Effect.logInfo lands in it. Runs at load; OpenCode reload re-runs it.
  effect: () =>
    Effect.gen(function* () {
      const status = yield* Effect.promise(() => initCli())
      yield* Effect.logInfo(cliLogLine(status))
    }),
})

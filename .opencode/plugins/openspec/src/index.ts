import { Plugin } from "@opencode/plugin/effect"
import { Effect } from "effect"
import { cliLogLine, initCli } from "./cli.ts"
import { startPoller } from "./poller.ts"
import type { PollerHandle } from "./poller.ts"
import { openspecRunner } from "./runner.ts"
import { openspecRpc } from "./rpc.ts"

// Transport: Standard Schema validators in rpc.ts (host JSON-schema conversion drops fields).

export default Plugin.define({
  id: "opencode-openspec",
  // Effect form: Promise-plugin console.log never reaches the server log (the host swallows plugin
  // stdout), while Effect.logInfo lands in it. Runs at load; OpenCode reload re-runs it.
  effect: (ctx) =>
    Effect.gen(function* () {
      const status = yield* Effect.promise(() => initCli())
      yield* Effect.logInfo(cliLogLine(status))

      // Registered before the poller starts: onSnapshot needs the registration, get needs the
      // poller, and no get can arrive before registration resolves. Registration failure is fatal
      // (orDie bridges register's unknown error channel to the plugin's never) — without it the
      // poller would publish nowhere.
      let poller: PollerHandle
      const registration = yield* Effect.orDie(
        ctx.rpc.register(openspecRpc, {
          get: () =>
            Effect.gen(function* () {
              // A get before the first fetch resolves still yields a real snapshot, never a placeholder.
              yield* Effect.promise(() => poller.ready)
              return poller.snapshot()
            }),
        }),
      )
      poller = startPoller({
        // The service daemon's cwd is $HOME, not the project — every CLI spawn is pinned to it.
        fetch: () => openspecRunner({ cwd: ctx.location.directory }),
        // Bridge from the Effect-free poller into the host's RPC stream; fires once per actual change.
        onSnapshot: (snapshot) => void Effect.runFork(registration.events.emit("updated", { snapshot })),
      })
      yield* Effect.addFinalizer(() => Effect.sync(() => poller.stop()))
    }),
})

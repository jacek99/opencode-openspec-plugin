import { Plugin } from "@opencode/plugin/effect"
import { Effect, Stream } from "effect"
import { createApplyBinder, createSessionEventRouter, createSkillEventHandler } from "./apply.ts"
import { createShellEventHandler, createToolEventHandler } from "./archive.ts"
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
      // Agent shell tool calls (verified on OpenCode 2.5.1: no session.shell.* events) are the
      // primary archive signal. execute.before marks optimistically; execute.after clears or
      // refreshes. The adapter never rejects — lookup failures are logged and the shell runs on.
      // Tool hook IDs arrive unbranded; the session API wants its branded Session.ID.
      const sessionDirectory = (sessionID: string) =>
        Effect.runPromise(
          ctx.session.get({ sessionID: sessionID as Parameters<typeof ctx.session.get>[0]["sessionID"] }),
        ).then((session) => session.location.directory)
      const onToolEvent = createToolEventHandler({
        directory: ctx.location.directory,
        sessionDirectory,
        // The same shell commands also bind an apply-marked session to the change its
        // openspec commands name; bindApply keeps the first bind per activation only.
        onShellCommand: createApplyBinder({ bindApply: poller.bindApply }),
        markArchive: poller.markArchive,
        endArchive: poller.endArchive,
        onError: (error) => void Effect.runFork(Effect.logWarning("OpenSpec archive observer failed", error)),
      })
      yield* ctx.tool.hook("execute.before", (event) => Effect.promise(() => onToolEvent(event, "start")))
      yield* ctx.tool.hook("execute.after", (event) => Effect.promise(() => onToolEvent(event, "end")))

      // Host shell events remain the fallback for hosts that emit them: same immediate
      // mark/clear/refresh semantics as the tool hooks. The second subscription carries
      // apply marks (skill activations + execution liveness); hosts without ctx.event
      // never show an "Applying..." row — accepted in design. Forked into the plugin
      // scope, the stream consumer is interrupted at plugin unload.
      if (ctx.event !== undefined) {
        const onShellEvent = createShellEventHandler({
          directory: ctx.location.directory,
          markArchive: poller.markArchive,
          endArchive: poller.endArchive,
        })
        const onSessionEvent = createSessionEventRouter({
          onSkillEvent: createSkillEventHandler({
            directory: ctx.location.directory,
            sessionDirectory,
            markApply: poller.markApply,
            onError: (error) => void Effect.runFork(Effect.logWarning("OpenSpec apply observer failed", error)),
          }),
          onExecutionStarted: poller.executionStarted,
          onExecutionEnded: poller.executionEnded,
        })
        yield* Effect.forkScoped(
          Stream.runForEach(
            ctx.event.subscribe({ types: ["session.shell.started", "session.shell.ended"] }),
            (event) => Effect.sync(() => onShellEvent(event)),
          ),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(
            ctx.event.subscribe({
              types: [
                "session.skill.activated",
                "session.execution.started",
                "session.execution.succeeded",
                "session.execution.failed",
                "session.execution.interrupted",
              ],
            }),
            (event) => Effect.sync(() => onSessionEvent(event)),
          ),
        )
      }
      yield* Effect.addFinalizer(() => Effect.sync(() => poller.stop()))
    }),
})

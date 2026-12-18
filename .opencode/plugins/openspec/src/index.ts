import { Plugin } from "@opencode/plugin/effect"
import { Effect } from "effect"
import { createPromptHandler, createSessionBinder } from "./skills.ts"
import { createToolEventHandler } from "./archive.ts"
import type { ToolEvent } from "./archive.ts"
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
      // Marks survive the host's mid-session plugin reload: one directory-scoped blob, written
      // through per mutation and seeded back before the first publish, so a row mid-apply never
      // flips to its durable label. A failed read or write logs and degrades — never throws.
      const marksKey = `marks:${ctx.location.directory}`
      poller = startPoller({
        // The service daemon's cwd is $HOME, not the project — every CLI spawn is pinned to it.
        fetch: () => openspecRunner({ cwd: ctx.location.directory }),
        loadMarks: () =>
          Effect.runPromise(
            ctx.storage.get(marksKey).pipe(
              Effect.catch((error) =>
                Effect.logWarning("OpenSpec mark restore failed", error).pipe(Effect.as(undefined)),
              ),
            ),
          ),
        // JSON round-trip drops undefined `bound` so the blob fits the host's Json contract.
        saveMarks: (marks) =>
          Effect.runPromise(
            ctx.storage.set(marksKey, JSON.parse(JSON.stringify(marks))).pipe(
              Effect.catch((error) => Effect.logWarning("OpenSpec mark save failed", error)),
            ),
          ),
        // Bridge from the Effect-free poller into the host's RPC stream; fires once per actual change.
        onSnapshot: (snapshot) => void Effect.runFork(registration.events.emit("updated", { snapshot })),
      })

      // Agent shell tool calls are the archive and bind signal: execute.before marks optimistically,
      // execute.after clears or refreshes. Every tool call is also the session's liveness heartbeat —
      // an open tool keeps a marked session's phase live, and the call's end starts the quiet-window
      // grace. The adapter never rejects — lookup failures are logged and the shell runs on.
      // Tool hook IDs arrive unbranded; the session API wants its branded Session.ID.
      const sessionDirectory = (sessionID: string) =>
        Effect.runPromise(
          ctx.session.get({ sessionID: sessionID as Parameters<typeof ctx.session.get>[0]["sessionID"] }),
        ).then((session) => session.location.directory)
      const onToolEvent = createToolEventHandler({
        directory: ctx.location.directory,
        sessionDirectory,
        // The same shell commands also bind a marked session to the change its openspec
        // commands name; bindSession binds an unbound mark and rebinds on a differing name.
        // A `new change` command promotes the mark to proposing first — CLI capture is proposing.
        onShellCommand: createSessionBinder({ bind: poller.bindSession, markSkill: poller.markSkill }),
        markArchive: poller.markArchive,
        endArchive: poller.endArchive,
        onError: (error) => void Effect.runFork(Effect.logWarning("OpenSpec archive observer failed", error)),
      })
      const onToolStart = (event: ToolEvent) => {
        poller.executionStarted(event.sessionID)
        return onToolEvent(event, "start")
      }
      const onToolEnd = (event: ToolEvent) => {
        poller.executionEnded(event.sessionID)
        return onToolEvent(event, "end")
      }
      yield* ctx.tool.hook("execute.before", (event) => Effect.promise(() => onToolStart(event)))
      yield* ctx.tool.hook("execute.after", (event) => Effect.promise(() => onToolEnd(event)))

      // Prompt admission is the skill-invocation signal: the host runs this hook on the
      // session's next user message, before skill resolution, carrying the selected skill
      // ids. Hooks are location-scoped (after the session's location plugins are ready),
      // so no directory check is needed.
      const onPrompt = createPromptHandler({ markSkill: poller.markSkill })
      yield* ctx.session.hook("prompt", (event) => Effect.sync(() => onPrompt(event)))

      // Session idle is the verify-done signal: the verify turn ends, the row rests (h).
      yield* ctx.session.hook("experimental.idle", (event) =>
        Effect.sync(() => poller.sessionIdle(event.sessionID)))

      yield* Effect.addFinalizer(() => Effect.sync(() => poller.stop()))
    }),
})

import { existsSync } from "node:fs"
import { cp, readdir, realpath, rm } from "node:fs/promises"
import { Plugin } from "@opencode/plugin/effect"
import { Effect } from "effect"
import { createPromptHandler, createSessionBinder } from "./skills.ts"
import { createToolEventHandler } from "./archive.ts"
import type { ToolEvent } from "./archive.ts"
import { cliLogLine, initCli, spawnGit, spawnWt } from "./cli.ts"
import { startPoller } from "./poller.ts"
import type { PollerHandle } from "./poller.ts"
import { openspecRunner } from "./runner.ts"
import { openspecRpc } from "./rpc.ts"
import { createWorktrunkTrigger, originalPromptTexts, type WorktrunkService } from "./worktrunk.ts"
import type { RpcRegistration } from "@opencode/plugin/effect/rpc"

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
      let worktrunk: WorktrunkService
      let registration: RpcRegistration<typeof openspecRpc>
      registration = yield* Effect.orDie(
        ctx.rpc.register(openspecRpc, {
          get: () =>
            Effect.gen(function* () {
              // A get before the first fetch resolves still yields a real snapshot, never a placeholder.
              yield* Effect.promise(() => poller.ready)
              return yield* Effect.promise(() => worktrunk.stamp(poller.snapshot()))
            }),
          // The toggle flips server-side (D8); the freshly stamped snapshot republishes at
          // once so every panel's row reacts live.
          toggleWorktrunk: () =>
            Effect.gen(function* () {
              const enabled = yield* Effect.promise(() => worktrunk.toggle())
              yield* Effect.promise(() => poller.ready)
              const snapshot = yield* Effect.promise(() => worktrunk.stamp(poller.snapshot()))
              yield* Effect.orDie(registration.events.emit("updated", { snapshot }))
              return { enabled }
            }),
          // The click's session moves home before the worktree is removed; the panel gets
          // its toast text from the result and every location republishes at once.
          removeWorktrunk: (input) =>
            Effect.gen(function* () {
              const result = yield* Effect.promise(() => worktrunk.remove(input.sessionID))
              yield* Effect.promise(() => poller.ready)
              const snapshot = yield* Effect.promise(() => worktrunk.stamp(poller.snapshot()))
              yield* Effect.orDie(registration.events.emit("updated", { snapshot }))
              return result
            }),
        }),
      )
      // Marks survive the host's mid-session plugin reload: one directory-scoped blob, written
      // through per mutation and seeded back before the first publish, so a row mid-apply never
      // flips to its durable label. A failed read or write logs and degrades — never throws.
      const marksKey = `marks:${ctx.location.directory}`
      poller = startPoller({
        // The service daemon's cwd is $HOME, not the project — every CLI spawn is pinned to it.
        fetch: () => openspecRunner({ cwd: ctx.location.directory, status }),
        // Stamped into every snapshot; the TUI adopts only data from its own directory.
        directory: ctx.location.directory,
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
        // Stamp before change detection so git-only gate changes publish on the next poll.
        stamp: (snapshot) => worktrunk.stamp(snapshot),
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
      // The binder is built once; the trigger rides beside it (D1).
      const bindShellCommand = createSessionBinder({ bind: poller.bindSession, markSkill: poller.markSkill })
      const sessionPromptTexts = (sessionID: string) =>
        Effect.runPromise(
          ctx.session.context({ sessionID: sessionID as Parameters<typeof ctx.session.context>[0]["sessionID"] }),
        ).then(originalPromptTexts)

      // The worktrunk service (D1, D2): adapters bridge the Effect ctx into the module's
      // promise-based deps; classification, creation, and the toggle stay Effect-free.
      worktrunk = createWorktrunkTrigger({
        projectID: ctx.location.project.id,
        projectCanonical: ctx.location.project.canonical,
        directory: ctx.location.directory,
        realpath,
        sessionDirectory,
        sessionPromptTexts,
        sessionMove: (input) =>
          Effect.runPromise(
            ctx.session.move({
              sessionID: input.sessionID as Parameters<typeof ctx.session.move>[0]["sessionID"],
              directory: input.directory as typeof ctx.location.directory,
            }),
          ),
        worktreeRefresh: (input) =>
          Effect.runPromise(
            ctx.worktree.refresh({ projectID: input.projectID as typeof ctx.location.project.id }),
          ),
        wtExec: spawnWt,
        gitStatus: spawnGit,
        sessionSynthetic: (input) =>
          Effect.runPromise(
            ctx.session.synthetic({
              sessionID: input.sessionID as Parameters<typeof ctx.session.synthetic>[0]["sessionID"],
              text: input.text,
              description: input.description,
              // resume: false parks the notice in the inbox — it never wakes the agent.
              resume: false,
            }),
          ),
        logWarning: (message, error) => void Effect.runFork(Effect.logWarning(message, error)),
        emitToast: (folder) => void Effect.runFork(registration.events.emit("worktrunk-toast", { folder })),
        worktreeList: () => Effect.runPromise(ctx.worktree.list({ projectID: ctx.location.project.id })),
        pluginIds: () =>
          Effect.runPromise(ctx.plugin.list({})).then((loaded) => loaded.data.map((plugin) => plugin.id)),
        wtOnPath: () => Bun.which("wt") !== undefined,
        storageGet: (key) =>
          Effect.runPromise(ctx.storage.get(key)).then((value) => (typeof value === "string" ? value : undefined)),
        storageSet: (key, value) => Effect.runPromise(ctx.storage.set(key, value)).then(() => undefined),
        storageRemove: (key) => Effect.runPromise(ctx.storage.remove(key)),
        worktreeRemove: (input) =>
          Effect.runPromise(
            ctx.worktree.remove({
              projectID: ctx.location.project.id,
              directory: input.directory as typeof ctx.location.directory,
              force: input.force,
            }),
          ),
        directoryExists: (directory) => existsSync(directory),
        moveDirectory: (source, target) =>
          cp(source, target, { recursive: true, force: true }).then(() => rm(source, { recursive: true, force: true })),
        directoryEntries: (path) => readdir(path),
      })
      const onToolEvent = createToolEventHandler({
        directory: ctx.location.directory,
        sessionDirectory,
        // The same shell commands also bind a marked session to the change its openspec
        // commands name; bindSession binds an unbound mark and rebinds on a differing name.
        // A `new change` command promotes the mark to proposing first — CLI capture is proposing.
        // The worktrunk trigger rides the same hook (D1): a name-creating `new change`
        // command starts the worktree flow next to the binder.
        onShellCommand: (sessionID, command) => {
          bindShellCommand(sessionID, command)
          worktrunk.trigger(sessionID, command)
        },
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

      // Eager prime: the persisted toggle and first classification run at setup, so the
      // row can appear before any trigger (D2).
      yield* Effect.promise(() => worktrunk.prime())
      yield* Effect.addFinalizer(() => Effect.sync(() => poller.stop()))
    }),
})

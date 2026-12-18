import { describe, expect, test } from "bun:test"
import {
  SKILL_PHASES,
  createPromptHandler,
  createSessionBinder,
  matchChangeArg,
} from "./skills.ts"
import type { PromptEvent } from "./skills.ts"

// Observed live session id from the runtime verification (task 2.1).
const SESSION_ID = "ses_d7e97a081ffeHXCMOFSbx7YjEp"

describe("matchChangeArg", () => {
  test("a status command yields the --change name, quotes stripped", () => {
    expect(matchChangeArg('openspec status --change "simplify-apply-label" --json')).toEqual({
      name: "simplify-apply-label",
      created: false,
    })
  })

  test("an instructions apply command accepts --change=value", () => {
    expect(matchChangeArg("openspec instructions apply --change=simplify-apply-label --json")).toEqual({
      name: "simplify-apply-label",
      created: false,
    })
  })

  test("the first openspec --change in a compound command wins", () => {
    expect(matchChangeArg("git status && openspec status --change first --json && openspec status --change second")).toEqual({ name: "first", created: false })
  })

  test("a new change command yields its positional name, quotes stripped", () => {
    expect(matchChangeArg('openspec new change "simplify-apply-label"')).toEqual({
      name: "simplify-apply-label",
      created: true,
    })
  })

  test("a new change name beats a later --change segment", () => {
    expect(matchChangeArg('openspec new change "add-auth" && openspec status --change other --json')).toEqual({
      name: "add-auth",
      created: true,
    })
  })

  test("a positional name wins over a --change flag in the same segment", () => {
    expect(matchChangeArg('openspec new change "add-auth" --change other')).toEqual({ name: "add-auth", created: true })
  })

  test("a new change command keeps binding past trailing flags", () => {
    expect(matchChangeArg('openspec new change "add-auth" --schema "spec-driven"')).toEqual({
      name: "add-auth",
      created: true,
    })
  })

  test("a value-taking flag before the name does not consume it", () => {
    expect(matchChangeArg('openspec new change --schema "spec-driven" "add-auth"')).toEqual({
      name: "add-auth",
      created: true,
    })
  })

  test("a nameless new change does not bind", () => {
    expect(matchChangeArg("openspec new change --json")).toBeUndefined()
  })

  test("a dangling value-taking flag does not bind", () => {
    expect(matchChangeArg("openspec new change --schema")).toBeUndefined()
  })

  test("openspec commands without a change name do not bind", () => {
    expect(matchChangeArg("openspec list --json")).toBeUndefined()
  })

  test("non-openspec commands do not bind", () => {
    expect(matchChangeArg("git status --change simplify-apply-label")).toBeUndefined()
  })

  test("a flag-looking --change value does not bind", () => {
    expect(matchChangeArg("openspec status --change --json")).toBeUndefined()
  })
})

describe("SKILL_PHASES", () => {
  test("eight activation-driven skills across four phases; every other skill is phaseless", () => {
    expect(Object.keys(SKILL_PHASES)).toHaveLength(8)
    expect([...new Set(Object.values(SKILL_PHASES))].sort()).toEqual(["applying", "exploring", "proposing", "verifying"])
    // Command-driven archive skills and maintenance flows never activate a phase.
    for (const ignored of [
      "openspec-archive-change",
      "openspec-bulk-archive-change",
      "openspec-sync-specs",
      "openspec-onboard",
      "openspec",
      "made-up-skill",
    ]) {
      expect(SKILL_PHASES[ignored]).toBeUndefined()
    }
  })
})

describe("createPromptHandler", () => {
  const harness = () => {
    const marked: Array<[string, string]> = []
    return {
      marked,
      handler: createPromptHandler({
        markSkill: (sessionID, phase) => marked.push([sessionID, phase]),
      }),
    }
  }

  const prompt = (ids: string[]): PromptEvent => ({
    sessionID: SESSION_ID,
    prompt: { skills: ids.map((id) => ({ id })) },
  })

  test("an apply skill in the selected skills marks applying", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-apply-change"]))
    expect(marked).toEqual([[SESSION_ID, "applying"]])
  })

  test("the explore skill marks exploring", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-explore"]))
    expect(marked).toEqual([[SESSION_ID, "exploring"]])
  })

  test("every authoring-family skill marks proposing", () => {
    const { handler, marked } = harness()
    for (const id of [
      "openspec-propose",
      "openspec-new-change",
      "openspec-ff-change",
      "openspec-continue-change",
      "openspec-update-change",
    ]) {
      handler(prompt([id]))
    }
    expect(marked).toEqual([
      [SESSION_ID, "proposing"],
      [SESSION_ID, "proposing"],
      [SESSION_ID, "proposing"],
      [SESSION_ID, "proposing"],
      [SESSION_ID, "proposing"],
    ])
  })

  test("the verify skill marks verifying", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-verify-change"]))
    expect(marked).toEqual([[SESSION_ID, "verifying"]])
  })

  test("archive skills in a prompt are ignored — commands mark, not selections", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-archive-change"]))
    handler(prompt(["openspec-bulk-archive-change"]))
    expect(marked).toEqual([])
  })

  test("maintenance and unknown skills are ignored", () => {
    const { handler, marked } = harness()
    for (const id of ["openspec-sync-specs", "openspec-onboard", "openspec", "made-up-skill"]) {
      handler(prompt([id]))
    }
    expect(marked).toEqual([])
  })

  test("several lifecycle skills in one message: the last one wins", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-explore", "openspec-apply-change"]))
    expect(marked).toEqual([[SESSION_ID, "applying"]])
  })

  test("an unknown skill after a lifecycle skill does not reset the winner", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-explore", "made-up-skill"]))
    expect(marked).toEqual([[SESSION_ID, "exploring"]])
  })

  test("a prompt without skills leaves the mark alone", () => {
    const { handler, marked } = harness()
    handler({ sessionID: SESSION_ID, prompt: {} })
    handler({ sessionID: SESSION_ID, prompt: { skills: [] } })
    expect(marked).toEqual([])
  })

  test("a re-invocation marks again, letting the poller reset the binding", () => {
    const { handler, marked } = harness()
    handler(prompt(["openspec-apply-change"]))
    handler(prompt(["openspec-apply-change"]))
    expect(marked).toEqual([
      [SESSION_ID, "applying"],
      [SESSION_ID, "applying"],
    ])
  })
})

describe("createSessionBinder", () => {
  const harness = () => {
    const calls: string[] = []
    return {
      calls,
      binder: createSessionBinder({
        bind: (sessionID, name) => calls.push(`bind ${sessionID} ${name}`),
        markSkill: (sessionID, phase) => calls.push(`mark ${sessionID} ${phase}`),
      }),
    }
  }

  test("a new change command promotes to proposing before binding", () => {
    const { binder, calls } = harness()
    binder("ses-1", 'openspec new change "add-auth"')
    expect(calls).toEqual(["mark ses-1 proposing", "bind ses-1 add-auth"])
  })

  test("a --change command binds without promoting", () => {
    const { binder, calls } = harness()
    binder("ses-1", 'openspec instructions apply --change "add-auth" --json')
    expect(calls).toEqual(["bind ses-1 add-auth"])
  })

  test("nameless and non-openspec commands neither mark nor bind", () => {
    const { binder, calls } = harness()
    binder("ses-1", "openspec list --json")
    binder("ses-1", "git status --change simplify-apply-label")
    expect(calls).toEqual([])
  })
})

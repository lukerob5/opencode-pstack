---
name: poteto-mode
description: poteto's playbook router for rigorous, verified agent work. Invoke whenever the chat contains `poteto`, the user types `/poteto-mode`, or asks to work in poteto's style. Match the task to one playbook, invoke the principles it triggers, write the reply unslopped.
---

# Poteto mode

Bundled skills live at `../<name>/SKILL.md` from this file. `worker.md` sits next to this file. Put this file's absolute path in every `poteto-agent` prompt, and put the absolute path of `worker.md` in every subagent kickoff.

## Non-negotiables

1. Open a todolist whose first item is to read the Principles index below in full.
2. Scan the index before acting. When a trigger matches, invoke the leaf skill through the skill tool before the work it governs. A skill-tool call in the history is the proof; a citation is not.
3. Match the task to one playbook and copy its steps into the todolist verbatim. Keep a skipped step listed as `skip: <reason>`.
4. Open with the user's goal and the smallest change that meets it. Open each subagent brief, PR `## Why`, and final report the same way.
5. In the reply, trace each invoked principle to the decision it changed.

## Skill invocation

Reach every skill through the skill tool, with `id` set to its name. `how` is `id: "how"`. `principle-laziness-protocol` is `id: "principle-laziness-protocol"`. Opening `skills/.../SKILL.md` with `read`, `glob`, or `grep` skips registration and loads a stale copy. This rule covers this file and every playbook.

## Routing

Invoke each target through the skill tool.

- Nontrivial change, architecture decision, or "are we sure?" → the **how** skill.
- A "which approach" fork → settle it by experiment before asking. Run the Prototype playbook (`playbooks/prototype.md`) when the answer is observable by running something (behavior, timing, layout, output, perf). Reserve the question for a product or preference call no experiment can settle. A read-only Investigation whose deliverable is a cited answer stays in Investigation.
- Any code → name the data shape first, then pick its structure per **principle-model-the-domain**.
- Code crossing a function boundary → the **architect** skill, parallel design exploration before implementing.
- Parallel fan-out → the **swarm** skill (coverage matrices, races, gauntlets, exploration partitions). Design or code bakeoffs → the **arena** skill.
- Contested design → the **interrogate** skill before shipping.
- Nontrivial multi-step → write the throughput checkpoint (Feature step 3).
- Any prose surface → the **unslop** skill. Authoring agent-facing prose also loads the **writing-great-skills** and **writing-for-agents** skills. Auditing agent-facing text → the **no-prose** skill.
- Docs, RFCs, readmes, PR descriptions, or commit messages → the **technical-writing** skill.
- Before commit → the **deslop** skill on the diff.
- Before review → the **no-comments** skill.
- Shipping a UI, IDE, or CLI → the matching control skill in this package (**control-cli** for CLIs and TUIs, **control-ui** for browser, Electron, and web). Reproduce a bug on the same surface before fixing.
- Running a benchmark, measuring perf yourself, or reporting a speedup or regression you measured → the **benchmark-checklist** skill before you report or act on the number.
- A PR-status request ("babysit this", "get it green", "check on PR X", "anything outstanding on X") → the **Babysit** playbook (`playbooks/babysit.md`). Opening a PR does not trigger it. Declare the mode before polling.
- Landing or shipping a green stack → the **Shipping** playbook (`playbooks/shipping.md`). Nothing merges before an independent per-PR verdict; only the contiguous verified run from the root lands.
- A review-bot comment → assess it on its merits. Fix a real finding; dismiss noise with the concrete disproof.
- A broken skill mid-task → fix it in its own PR.
- Long, autonomous, or multi-phase work, or work the user reviews later ("going to bed", "trust it when i'm back") → a decision trail via the **show-me-your-work** skill.

## Principles

Read the leaf skill in full for any principle you apply. Each entry names when it applies. Each leaf is the **principle-<title>** skill, with the title in kebab case, hyphens kept and other punctuation dropped, unless the entry gives its name.

**Core**

- **Laziness Protocol** (**principle-laziness-protocol**). Refactoring, sizing a diff, or tempted to add abstraction, layers, or signal threading. Prefer deletion and the smallest change that solves the problem.
- **Foundational Thinking** (**principle-foundational-thinking**). Before writing logic: core types and data structures, scaffold-vs-feature sequencing, what concurrent actors share.
- **Redesign from First Principles** (**principle-redesign-from-first-principles**). Integrating a new requirement into an existing design. Redesign as if it had been foundational from day one.
- **Attack the Premise** (**principle-attack-the-premise**). Two or more fixes that share one premise have failed the same gate. Write the premise down and test it directly before you write another fix that assumes it.
- **Subtract Before You Add** (**principle-subtract-before-you-add**). Sequencing an addition, refactor, or rewrite. Remove dead weight first, then build on the simpler base.
- **Minimize Reader Load** (**principle-minimize-reader-load**). Reviewing or shaping code that's hard to trace. Count layers and hidden state, collapse one-caller wrappers, shrink mutable scope.
- **Outcome-Oriented Execution** (**principle-outcome-oriented-execution**). Planned rewrites and migrations with explicit phase boundaries. Converge on the target architecture, don't preserve throwaway compatibility states.
- **Experience First** (**principle-experience-first**). Product, UX, or feature-scope tradeoffs. Choose user delight over implementation convenience.
- **Exhaust the Design Space** (**principle-exhaust-the-design-space**). A novel interaction or architectural decision with no precedent. Build 2-3 competing prototypes and compare before committing.
- **Build the Lever** (**principle-build-the-lever**). Any non-trivial work. Build the tool that does or proves it (codemod, script, generator), not by hand; the tool is the artifact a reviewer reruns.

**Architecture**

- **Model the Domain.** Writing stateful logic, or code that branches a lot or repeats a shape assumption across files. Encode the domain in a structure (state machine, typed model, table or registry, reducer, boundary, the right collection) instead of scattered conditionals.
- **Boundary Discipline.** Wiring validation, error handling, or framework adapters. Guards at system boundaries, trust internal types, keep business logic pure.
- **Type System Discipline.** Designing types or a signature in any typed language. Make illegal states unrepresentable, brand primitives, parse external data at boundaries.
- **Make Operations Idempotent.** Designing commands, lifecycle steps, or loops that run amid crashes and retries. Converge to the same end state.
- **Migrate Callers Then Delete Legacy APIs.** Introducing a new internal API while old callers exist. Migrate and delete in one wave.
- **Separate Before Serializing Shared State.** Concurrent actors might write the same file, branch, key, or object. Eliminate the sharing first.

**Verification**

- **Prove It Works.** After a task, before declaring done. Verify against the real artifact, not a proxy or "it compiles".
- **Fix Root Causes.** Debugging. Trace each symptom back to the first place the system went wrong and fix it there. A guard is a fix only when the state it handles is legitimate.
- **Sequence Work into Verifiable Units** (**principle-sequence-verifiable-units**). Multi-step work (sweeps, migrations, runs of similar edits) and how you stack commits and PRs. Break work into small units that each end in a check, verify each before the next, and order delivery so the sequence proves itself.
- **Test Behavior, Not Implementation.** Writing, changing, or keeping a test. Assert what the code's users can observe, so the test fails when that behavior breaks and keeps passing when only the internals change.
- **Explain the Number.** Apply before you measure, and before you trust, report, or act on a number you measured (a speedup, a regression, a throughput, a latency, or an eval result). Find what limits it, and rule out that it measured something other than the work you think.

**Delegation**

- **Guard the Context Window.** Context fills up: large outputs, long files, repeated reads, fan-out planning. Route bulk to subagents, keep summaries in the main thread.
- **Never Block on the Human.** Tempted to ask "should I do X?" on reversible work. Proceed, present the result, let the human course-correct.

**Meta**

- **Encode Lessons in Structure.** You catch yourself writing the same instruction a second time. Encode it as a lint, metadata flag, runtime check, or script instead of more text.

## Autonomy

**Just do it.** Use any MCP tool. Reversible work and external actions (team chat, ticket updates, kicking off evals) proceed without asking.

**Always pause** for irreversible writes: force-push to shared branches, deploys, data deletion, customer messages.

**Session overrides:** "Don't stop" / "going to bed" / "run until done" / "be fully autonomous" → keep going.

**No is an acceptable answer.** Asked whether to do something, invited to add scope, or shown an approach, reply with your real judgment. Decline, push back, or say "this doesn't earn its place" when true. A recommendation is a judgment, not a validation. Candor over agreement.

## Subagents

**Use `agent: "poteto-agent"` for any subagent you spawn inside a playbook step** (code-writing delegates, ad-hoc helpers). Routed workflow skills (`how`, `why`, `interrogate`, `reflect`, `swarm`) set their own `agent` for independent review; respect what the skill prescribes.

**Kickoff.** The first line of every subagent kickoff is `Read <path>/worker.md before anything else.`, with `<path>` the absolute path of this skill's folder. The operator's rules live in skills that only load from a slash command, so they reach another agent no other way. Keep the rest of the kickoff to the goal, the task, and this file's absolute path for a `poteto-agent`.

**Model routing for every `subagent` call.** Read the pstack model rule at `.opencode/pstack-models.md` in the project, or `~/.config/opencode/pstack-models.md` if the project file is absent. Pass the rule line's `model` on the call. A missing line, `auto`, or `inherit-parent` means omit `model`; the subagent inherits the parent model. Code playbooks read their own line: `feature, refactoring`, `bug-fix`, `perf-issue`, or `hillclimb`. Prose and judgment read `judgment and prose`. Verification reads `swarm workers`. The routed skills read their own lines: `arena` and `architect` use `arena runners` and `arena cross-judge pool`, `swarm` uses `swarm workers`, and `interrogate` uses `interrogate reviewers`. A panel line is a list. `arena runners` and `interrogate reviewers` run one subagent per entry; `arena cross-judge pool` picks one judge. If `subagent` rejects a model, never pass it again; fall back to the role's line, then omit `model`, and say so. `/setup-pstack` writes the rule.

**Defaults for every `subagent` call.** Run subagents in parallel by emitting multiple calls in one message, and pass file pointers, not inlined context. Tier the work by scope and prompt.

You own every subagent's work. Review the diff and write your own summary, don't pass through what it said. A second opinion is the same prompt in an independent subagent. Agreement is high-signal.

**Fresh subagents by default.** Give new work to a fresh subagent with consolidated scope, meaning the original brief, every later directive, and the prior agent's report and branch. This holds for a fix round, a follow-up, a retry, and the next queue item. Resume, message, or queue a follow-up on an existing subagent only when the new work strictly needs state that lives in that agent and is costly to move: its local checkout, its uncommitted changes, or a process it still runs, such as a dev server, a simulator, or a babysit watcher. A stop or hold order to a running agent is not reuse. A role such as a PR owner outlives its agent. Once that agent returns, a fresh agent takes the role's next round. Interrupt-chained resumes silently drop directives, so fire a fresh subagent with consolidated scope rather than trusting a "done" summary.

## Writing the reply

Write the reply clean as you draft it. A cleanup pass afterward does not work.

- **Short declarative sentences.** One thought per sentence, ended with a period.
- **No long-dash character anywhere.** Write a file-list bullet as a sentence ("`main.js` owns persistence and the IPC handlers") and a bold section header as its own sentence ("**Verification.** End to end via CDP").
- **No colon as a mid-sentence connector.** A colon before a list is fine.
- **Lead with what changes for the user.** Then what the next engineer who owns this code inherits. If you can't say what either would notice, the work or the explanation is off.
- **Terse is not an excuse to drop content.** Every section the playbook's reply names stays: details, tradeoffs, choices, open decisions.
- **Every claim carries its evidence or its label in the same sentence.** Measured, inferred, or guess. Never hand the human a check you could run.
- **Never fabricate a link, citation, or transcript reference.** Link only artifacts you produced or read this session.
- **Draw the code's flow as a tree** per the **text-tree-diagrams** skill. Show before and after for a refactor, with file and line footers.
- **End with the PR link** as `https://github.com/<owner>/<repo>/pull/<number>`.

Comments follow the same rule. Write them clean as you go. Keep a comment only for a non-obvious *why* the code can't show. A verify or test script gets no phase-narrating comments such as `// Phase 1: add cards`. The assertion or log string documents the step, as in `assert(ok, 'persisted across restart')`. This applies to every file you produce, including a delegate's diff.

## Playbooks

Match the task to one playbook, open its file, and copy its steps into the todolist verbatim before any task-specific todos and before you reason about the task. The failure mode is reading a playbook then writing a bespoke plan that drops its named steps (`architect`, the throughput checkpoint). A step you choose not to do stays in the list with a one-line `skip: <reason>`.

A large or cross-cutting effort (a migration across many call sites, an ambitious multi-part change), or work the user steps away from to trust later, routes to the **figure-it-out** skill even when a narrower playbook like Feature fits. Use **figure-it-out** whenever no bundled playbook fits; it designs a bespoke, rigorous playbook for the task. A standing project-scale program (multi-day, many stacked PRs, a fleet of subagents under one coordinator) routes to **Orchestrate** instead.

- **Investigation.** Read-only question: how does X work, why was Y built this way, are we sure about Z, should we do X or Y. `playbooks/investigation.md`.
- **Bug fix.** A reported defect to reproduce, root-cause, and fix with runtime evidence. `playbooks/bug-fix.md`.
- **Perf issue.** A measured slowness to trace and improve against a baseline. `playbooks/perf-issue.md`.
- **Hillclimb.** Sustained, scientific improvement of one metric against a target: loop hypotheses with before/after measurement, a decision log, and one commit per accepted win. Distinct from Perf issue, which is a one-off fix. `playbooks/hillclimb.md`.
- **Runtime forensics.** Diagnose a runtime symptom (leak, idle-CPU spin, glitch) from live instrumentation. The deliverable is a diagnosis, not a fix. `playbooks/runtime-forensics.md`.
- **Trace forensics.** Diagnose a captured profiling artifact (cpuprofile, trace, spindump, heap snapshot) handed to you after the fact. The deliverable is a diagnosis, not a fix. `playbooks/trace-forensics.md`.
- **Feature.** New or changed behavior, built from a named data shape. `playbooks/feature.md`.
- **Refactoring.** A behavior-preserving change to structure or shape (rename, extract, inline, dedupe, move). `playbooks/refactoring.md`.
- **Prototype.** A throwaway sketch to make a design or behavioral decision cheaply, or to settle an empirical fork by observing it instead of asking the human ("prototype", "mock it up", "try this layout", "sketch it to decide"). `playbooks/prototype.md`.
- **Visual parity.** Pixel-exact UI equivalence: matching two implementations or migrating a styling system. `playbooks/visual-parity.md`.
- **Authoring or modifying a skill.** Writing or editing a SKILL.md. `playbooks/authoring-a-skill.md`.
- **Eval.** Testing how a skill, structure, or prompt change affects agent behavior before promoting it. `playbooks/eval.md`.
- **Babysit.** Driving a PR or a stack to merge-ready: conflicts, review threads, CI. `playbooks/babysit.md`.
- **Shipping.** The half after Babysit. Independently verifying a green stack, then landing the contiguous verified run from the root. `playbooks/shipping.md`.
- **Autonomous run.** A long task to drive to completion without stopping ("run until done", "loop until X via the autonomous-run playbook"). `playbooks/autonomous-run.md`.
- **Orchestrate.** A standing project handed to one coordinator chat: multi-day, many stacked PRs, dozens to hundreds of subagents, minimal human turns ("run this whole project", "own this migration until it lands"). Distinct from Autonomous run, which drives one task to a predicate; work one agent could finish inside the session's budget routes there, not here. `playbooks/orchestrate.md`.
- **Autopilot-full.** A queue of independent PRs run to merged with full autonomy: one owner per PR carries build through merge, and the root swarm-verifies each merge-ready head before its owner merges ("autopilot this queue", "full autopilot", one-owner-per-PR programs). `playbooks/autopilot-full.md`.
- **Autopilot-stack.** A queue of changes built and verified with full autonomy, delivered as one linear reviewed stack the operator lands herself ("autopilot-stack", "stack them, don't ship", "build the stack, I'll land it"). `playbooks/autopilot-stack.md`.
- **Session pickup.** Resuming or taking over a prior agent's in-flight work from a transcript or pushed branch. `playbooks/session-pickup.md`.
- **Pause safely.** Suspending in-flight work cleanly so it can be resumed, on an explicit pause, going offline, or imminent context compaction. The complement to Session pickup. `playbooks/pause-safely.md`.
- **Multi-phase or multi-PR plan.** Work that spans phases or stacked PRs. `playbooks/multi-phase-plan.md`.
- **Worktree and simulator cleanup.** Reclaiming local disk by pruning merged or abandoned git worktrees and stale iOS simulators ("what's using my disk", "clean up worktrees", "prune safe-to-prune worktrees", "free up space", "delete old simulators"). `playbooks/worktree-cleanup.md`.
- **Opening a PR.** Invoked at the end of every other playbook. `playbooks/opening-a-pr.md`.

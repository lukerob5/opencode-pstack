# Set up pstack

In this page you install the plugin, choose models, and run your first task. OpenCode accepts a model on each `subagent` call, and pstack keeps those choices in a model rule. The rule maps each pstack role to a model and reasoning variant. A role with no line inherits the parent chat model.

## Install the plugin

This fork installs from a checkout. Clone it, build it, and symlink it under the project that should load it:

```bash
git clone git@github.com:lukerob5/opencode-pstack.git ~/src/opencode-pstack
cd ~/src/opencode-pstack
pnpm install
pnpm build

cd /path/to/project
mkdir -p .opencode/plugins
ln -s ~/src/opencode-pstack .opencode/plugins/opencode-pstack
```

Only that project loads the fork. Keep the symlink out of git (it is an absolute path): add `.opencode/plugins/opencode-pstack` to `.git/info/exclude`, or to `.gitignore` if everyone uses the same checkout path. To load it in every project instead, symlink the checkout under `~/.config/opencode/plugins/`.

On the next OpenCode start the pstack skills appear in the `skill` tool and the two agents are available as subagents. No files are copied anywhere.

OpenCode does not expose skills as `/` commands. Load one by typing `@` and picking it from the menu, or by writing `@skill-id` in the prompt. This guide writes `@setup-pstack`, `@poteto-mode`, and so on; a plain request also works when a skill's description matches. The `/skill-name` form belongs to Cursor, where pstack [came from](../../UPSTREAM.md).

## Configure models

Run [`@setup-pstack`](../../skills/setup-pstack/SKILL.md) once after install. It lists the chat models OpenCode can reach, asks for a reasoning budget, proposes a model for each pstack role, and writes the model rule. The default scope is global:

- `~/.config/opencode/pstack-models.md` applies to every project that loads pstack.
- `.opencode/pstack-models.md` in a project wins when both files exist.

A role line names a model and an optional reasoning variant:

```md
feature, refactoring: opencode-go/deepseek-v4.1-flash#max
judgment and prose: opencode-go/deepseek-v4.1-flash#max
swarm workers: opencode-go/deepseek-v4.1-flash#max
```

`auto` and `inherit-parent` mean the role uses the parent chat model. Panel roles take a comma-separated list. Runners and reviewers run one subagent per entry, and the cross-judge pool picks one:

```md
arena runners: opencode-go/deepseek-v4.1-flash#max, google/gemini-4-carbon#high, opencode-go/kimi-k3
```

Rerun `@setup-pstack` to change a role or the budget. The skills read the rule before each spawn, so a change applies to the next subagent call.

## Accept the verification offers, or don't

At the end of `@setup-pstack`, the agent looks for a way to prove app behavior in your project, either a `verify-*` skill or an existing harness. If it finds neither, it offers once to generate one with [`@create-verification-skill`](../../skills/create-verification-skill/SKILL.md).

Say yes and it writes `.opencode/skills/verify-<app>/`, a project-local skill that teaches agents to drive your app the way a user does. It proves the skill works once before handing it over. Say no and setup moves on. You can run `@create-verification-skill` yourself any time. [Verify and ship](./06-verify-and-ship.md#create-a-project-verification-skill) covers when it earns its place.

If you're new to pstack, say yes. An agent that can check its own work keeps going until the check passes. An agent that can't hands every result back to you to check by hand. Of everything in this guide, the verification skill pays off the most.

Then setup offers once to generate a formal verification skill with [`@create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md), unless the project already has one. Tests check the cases someone thought to write. A formal verification skill checks one key property of your code, such as "a job never runs twice at once", in every case within a stated scope. Say yes when your code has concurrency, retries, a state machine, or a parser, where a bug is costly and tests rarely reach the case that breaks. Otherwise say no, and run it later if that changes. [Verify and ship](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) covers it.

## Run your first task

Pick something real but small, and describe it the way you'd describe it to a colleague:

```text
@poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.
```

Watch the todo list. The first item is always "read the Principles section". The rest are the matched playbook's steps copied in, the Feature playbook for this prompt. If `@poteto-mode` skips a step, the step stays in the list with `skip: <reason>`, so you can see what it chose not to do.

From here you can type normal follow-ups. `@poteto-mode` is sticky. It stays on for the conversation until you opt out by saying so.

Next: [Route work through `@poteto-mode`](./02-poteto-mode.md).

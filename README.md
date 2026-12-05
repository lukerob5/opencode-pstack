# @falentio/opencode-pstack

An OpenCode plugin port of the [pstack](https://github.com/cursor/plugins/tree/main/pstack)
plugin by Lauren Tan. pstack is a set of rigorous agent workflow skills and
subagents from the Cursor plugin ecosystem, ported to run natively inside
OpenCode.

## Install

This plugin targets OpenCode v2 only (`@opencode/plugin` 2.x). Add the package
to your `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@falentio/opencode-pstack"]
}
```

For a local checkout, symlink the package directory under `.opencode/plugins/`:

```bash
mkdir -p .opencode/plugins
ln -s /abs/path/to/your/checkout .opencode/plugins/pstack
```

The checkout root carries a one-line `index.js` re-exporting `dist/src/index.js`
for exactly this case: v2 discovery resolves a package directory to its root
index file and ignores `package.json` `exports`. Published npm installs are
unaffected (resolvers prefer `exports`).

### Install this fork in a project

Clone the fork, build it once, and symlink it under the project that should
load it:

```bash
git clone git@github.com:lukerob5/opencode-pstack.git ~/src/opencode-pstack
cd ~/src/opencode-pstack
pnpm install
pnpm build

cd /path/to/project
mkdir -p .opencode/plugins
ln -s ~/src/opencode-pstack .opencode/plugins/opencode-pstack
```

Only that project loads the fork. Keep the symlink out of git (it is an
absolute path): add `.opencode/plugins/opencode-pstack` to `.git/info/exclude`,
or to `.gitignore` if everyone uses the same checkout path. To load it in every
project instead, symlink the checkout under `~/.config/opencode/plugins/`.

This fork's tests run against OpenCode 2.4.5. `opencode plugin add github:`
currently fails on that version for any git package with a `scripts` block,
because the internal npm preparation step is broken. The symlink above is the
supported install path. Rebuild after pulling changes; the plugin loads
`dist/`, not the TypeScript sources.

On the next OpenCode start, the plugin registers its skills, its two
subagents, and its `poteto_*` tools into each session. Skills appear in the
native `skill` tool. No files are copied anywhere.

### Subagents

The plugin registers the two subagents `poteto-agent` and `comment-sicko` at
startup, so both are available as subagents with `mode: subagent`. No files are
copied anywhere.

## Get started

Mention the router skill at the start of a task, then describe the work:

```
@poteto-mode this pr has a subtle bug where the scroll drifts every 750ms. repro first, then fix and verify.
```

OpenCode has no `/skill` command. Type `@` and pick a skill from the menu, or
write `@skill-id` in the prompt, and OpenCode attaches that skill to the turn.
The `/skill-name` examples in upstream pstack docs are Cursor syntax; here they
map to `@skill-name`. You can also just describe the task and let the agent load
the matching skill.

`poteto-mode` reads your request, picks from a set of playbooks, and routes to
the other skills as needed. OpenCode accepts a `model` on each `subagent` call,
so pstack routes code, judgment, verification, and panel roles through the model
rule written by [`@setup-pstack`](skills/setup-pstack/SKILL.md). Without a rule,
every subagent inherits the parent chat model.

## Models

`@setup-pstack` writes `.opencode/pstack-models.md` in the project or
`~/.config/opencode/pstack-models.md` globally; the project file wins. The rule
maps each pstack role to a model and an optional `#variant`:

```md
# budget: large (max)
feature, refactoring: opencode-go/deepseek-v4.1-flash#max
judgment and prose: opencode-go/deepseek-v4.1-flash#max
swarm workers: opencode-go/deepseek-v4.1-flash#max
arena runners: opencode-go/deepseek-v4.1-flash#max, google/gemini-4-carbon#high, opencode-go/kimi-k3
```

`auto` and `inherit-parent` mean omit `model`, so the role uses the parent chat
model. Runners and reviewers run one subagent per panel entry; the cross-judge
pool picks one. The helper reads
chat models and their variants from `opencode api get /api/model`. OpenCode
exposes a `max` variant above `xhigh`, so the `large` budget uses `max` when the
model has it and the closest level at or below it otherwise.

New here? The [pstack guide](docs/guide/README.md) walks you through a first
real task, from setup and prompting through verification and overnight runs.

## How the port works

This plugin is built on the OpenCode v2 plugin API (`Plugin.define` with an
`id` and a `setup(ctx)` entrypoint). `setup` registers everything through
domain transforms and session hooks:

- `ctx.skill.transform` adds the package's `skills/` bundle, so
  the native `skill` tool serves every skill inside sessions. Plugin-added
  skills are session-scoped in v2: they never appear in `api skill.list`
  (which shows only the file-discovery layer), and there is no `debug skill`
  command. A live session that loads `poteto-mode` is the registration proof.
- `ctx.agent.transform` upserts both subagents from `agents/` at setup
  (`editor.update(id, fn)` creates the agent when `id` is absent). `agents/`
  stays the single source of truth: `src/catalog.ts` parses and validates each
  file (description, `mode: subagent`, prompt body) and the suite enforces it.

The plugin also registers native `poteto_*` tools through the `tool` hook, so
playbooks call tools instead of shelling to scripts:

- `poteto_check_plan` checks a multi-phase plan file.
- `poteto_orch_*` (20 tools) manages the orchestrate store: init, units,
  ledger, inbox, gates, frontier, status, standing orders.
- `poteto_watch_pr_status`, `poteto_watch_pr_stack`, and
  `poteto_watch_pr_classify` read PR state single-shot. Callers re-invoke
  them to poll.
- `poteto_worktree_audit` lists non-main worktrees as TSV.

The transforms only add to the session catalog. They never replace existing
skills or clobber anything. `scripts/smoke.mjs` stays as the dev-only
model-free probe behind `pnpm smoke`: it boots a sandboxed location through
the real CLI and asserts the v2 layering (discovery shows file skills, the
plugin boots clean). Skill content is proved by `test/plugin-setup.test.ts`
and the verify-pstack live drive. It has no tool home.

## Differences from the Cursor plugin

- One skill frontmatter `name` field was normalized to its directory name
  (`Poteto Mode` → `poteto-mode`), because
  OpenCode requires the frontmatter `name` to equal the skill directory name.
- The two agents are registered with `mode: subagent`; Cursor used its own
  `is_background` flag which OpenCode does not understand.
- The Cursor `automations/benny` directory is not ported. Those are Slack issue
  automations that depend on Cursor's automation runtime; OpenCode has no
  equivalent.
- Cursor's pstack writes a model rule to `~/.cursor/rules/pstack-models.mdc`.
  This port writes `.opencode/pstack-models.md` or the global
  `~/.config/opencode/pstack-models.md`, and every skill passes the role's
  `model` on the `subagent` call. OpenCode has a `max` variant above `xhigh`, so
  the large budget uses `max` when available.
- Six skills are opencode-native additions with no Cursor counterpart in pstack:
  `deslop` (diff cleanup before commit), `control-ui` and `control-cli` (drive
  the real UI or CLI and capture evidence), `text-tree-diagrams` (draw code flow
  as a tree), and `writing-for-agents` and `writing-great-skills` (author
  agent-facing prose and skills).
- `setup-pstack` is ported. It writes the pstack model rule for OpenCode and
  offers the same verification-skill setup. `make-bot-ui` depends on Cursor
  webhook routines. `poteto-help` links into the Cursor plugin layout, so the
  guide covers that material for this fork.
- Stacking uses plain `git` branches plus `gh` (`gh pr create`, `gh pr edit
  --base`, bottom-up `gh` merges). There is no `gt` CLI and no Graphite UI,
  merge-when-ready, or `graphite-base` refs. Loops use background subagents
  instead of a built-in loop command, and goals live in a goal file the run
  re-reads. Session history comes from the opencode session API, not
  `~/.cursor/projects` transcript paths.
- The content is synced to Cursor pstack `0.15.51` at
  `a19705b938adff9da71d626b13e8c7901370f8ef`. See [UPSTREAM.md](UPSTREAM.md) for
  the merge base, the skip list, and the update procedure.

## Development

```bash
pnpm install
pnpm check
```

`pnpm check` runs typecheck, build, and the `node --test` suite against the
bundled skills and agents. It then runs `pnpm smoke`, which drives sandboxed
locations through the real CLI: `none` (empty config, built-ins boot clean),
`manual` (a native v2 `skills` config entry is accepted and the location boots)
and `plugin` (the checkout symlinked under `.opencode/plugins`, which boots and
registers both subagents). It skips rather than fails when `opencode` is not on
`PATH` outside CI. CI treats a missing or unusable OpenCode binary as a failed
smoke test. Skill content is proved by `test/plugin-setup.test.ts`, and
end-to-end skill proof (a live session loading `poteto-mode`) lives in the
verify-pstack skill, which needs model auth that CI smoke deliberately avoids.

For a quick validity check without a model call, run `pnpm verify` after
`pnpm build`. It reads every skill through the built catalog, checks that each
frontmatter name equals its directory, then boots the checkout through
`opencode --standalone debug agents` as a project-local plugin symlink under a
private `XDG_CONFIG_HOME`. The private config keeps the user's global config and
plugins out of the catalog, so both registered agent descriptions must match
this checkout.
It also calls `opencode api skill.list` to prove the server answers. The script
exits non-zero on the first failed assertion and prints one line per check.

## Release

Update `package.json` to the release version, then push a matching version tag:

```bash
pnpm version patch --no-git-tag-version
git add package.json
git commit -m "release: v0.1.1"
git tag v0.1.1
git push origin main v0.1.1
```

The publish workflow accepts tags in the `v<version>` format. It runs the full
check suite and publishes the package to npm with provenance.

Publishing uses npm trusted publishing, so the repository stores no publish
token. Set up the trusted publisher once on npmjs.com. Trust the GitHub
repository `falentio/opencode-pstack`, the workflow file `publish.yml`, and the
`npm publish` action. Publishing then authenticates with the GitHub Actions
OIDC identity from that workflow.

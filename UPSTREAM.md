# Upstream sync

This fork tracks [cursor/plugins `pstack`](https://github.com/cursor/plugins/tree/main/pstack) through the OpenCode port in [`falentio/opencode-pstack`](https://github.com/falentio/opencode-pstack).

## Current sync point

| Field | Value |
| --- | --- |
| Cursor pstack version | `0.15.51` |
| Cursor pstack commit | `a19705b938adff9da71d626b13e8c7901370f8ef` |
| Cursor commit date | 2026-12-04 |
| Port baseline version | `0.15.15` |
| Port baseline commit | `df581122cde17e6e27686b5a448bde23e4ad4318` |
| Sync date | 2026-12-05 |

The baseline is the upstream revision the original port was built from. Every file changed between the baseline and the sync point was merged three ways: the port's adapted file as local, the baseline as the common ancestor, and `0.15.51` as upstream. Local changes survived where upstream did not touch the same lines. Conflicts were resolved toward upstream prose unless the local side carried an OpenCode adaptation.

## Not ported

| Item | Reason |
| --- | --- |
| `make-bot-ui` skill | Depends on Cursor webhook routines and its bot runtime. |
| `poteto-help` skill | Links into the Cursor plugin install layout. The [guide](docs/guide/README.md) covers the same material for this fork. |
| `automations/benny` | Cursor automation pack for Slack triage. There is no OpenCode equivalent. |
| `poteto-mode/scripts/watch-pr`, `scripts/orch`, `scripts/check-plan`, `scripts/worktree-audit.sh` | Replaced by native `poteto_*` tools registered by the plugin. |

## Port additions

These skills have no upstream counterpart in pstack:

- `deslop` strips AI-generated diff noise before commit.
- `control-ui` and `control-cli` drive a real UI or CLI and capture evidence.
- `text-tree-diagrams` draws code flow as a tree.
- `writing-for-agents` and `writing-great-skills` cover agent-facing prose and skill authoring.
- The `orchestrate` playbook and the `poteto_orch_*` tools support long-running coordinated work.

## Known adaptations

- Skill frontmatter `name` equals the skill directory, as OpenCode requires.
- Both agents use `mode: subagent`; Cursor's `is_background` field is not applied. A subagent inherits the parent model unless a call passes `model`.
- `agent: "general"` replaces Cursor's `generalPurpose`. The `subagent` tool takes `agent`, `description`, `prompt`, and an optional `model`.
- `setup-pstack` writes `.opencode/pstack-models.md` or the global `~/.config/opencode/pstack-models.md` instead of `~/.cursor/rules/pstack-models.mdc`. It reads chat models and variants from `opencode api get /api/model`. The role labels are unchanged, and `auto`/`inherit-parent` still means omit `model`.
- OpenCode exposes a `max` variant above `xhigh`, so the large budget maps to `max` when the model has it and to the closest level at or below it otherwise. Cursor's hard-coded model defaults are replaced by a proposal from the user's available models.
- Cursor slash commands in prose map to the same skill names invoked through OpenCode's `skill` tool.
- `.cursor/skills/`, `.agents/skills/`, and `~/.cursor/...` paths map to `.opencode/skills/`, `~/.config/opencode/skills/`, and `~/.config/opencode/plugins/`.
- Stacking uses plain `git` plus `gh`; there is no Graphite or `gt` requirement.
- Loops use background subagents instead of Cursor's `/loop`, and transcripts come from the OpenCode session API instead of `~/.cursor/projects`.

## Updating this fork

1. Resolve the new upstream version and commit in `cursor/plugins`.
2. Diff the current upstream commit in this file against the new one for `pstack/skills`, `pstack/agents`, and `pstack/docs`.
3. Three-way merge each changed file with the previous upstream commit as the base.
4. Copy new host-neutral skills. Keep the skip list above unless the reason changes.
5. Run `pnpm build`, `pnpm test`, `pnpm verify`, and `pnpm smoke`. Then drive a live session that loads `poteto-mode` and one changed skill.
6. When syncing `setup-pstack`, keep the OpenCode paths and the `scripts/models.mjs` helper. Do not restore Cursor model slugs or `~/.cursor/rules`.
7. Update this file and the version in `package.json`.

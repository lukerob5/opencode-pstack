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
| `setup-pstack` skill | Writes a Cursor model rule. OpenCode has no per-subagent model selection, so the port omits `Task.model` everywhere. |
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
- Both agents use `mode: subagent`; Cursor's `is_background` and `model` fields are not applied.
- `subagent_type: "general"` replaces Cursor's `generalPurpose`.
- Cursor slash commands in prose map to the same skill names invoked through OpenCode's `skill` tool.
- `.cursor/skills/`, `.agents/skills/`, and `~/.cursor/...` paths map to `.opencode/skills/`, `~/.config/opencode/skills/`, and `~/.config/opencode/plugins/`.
- Stacking uses plain `git` plus `gh`; there is no Graphite or `gt` requirement.
- Loops use background Tasks with a poll instead of Cursor's `/loop`, and transcripts come from the OpenCode session API instead of `~/.cursor/projects`.

## Updating this fork

1. Resolve the new upstream version and commit in `cursor/plugins`.
2. Diff the current upstream commit in this file against the new one for `pstack/skills`, `pstack/agents`, and `pstack/docs`.
3. Three-way merge each changed file with the previous upstream commit as the base.
4. Copy new host-neutral skills. Keep the skip list above unless the reason changes.
5. Run `pnpm build`, `pnpm test`, and `pnpm verify`. Then drive a live session that loads `poteto-mode` and one changed skill.
6. Update this file and the version in `package.json`.

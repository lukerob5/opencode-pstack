---
name: setup-pstack
description: Configure which models pstack uses per role and at what reasoning budget. Detects your available OpenCode models, writes the pstack model rule, and offers verification skills. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Write the pstack model rule. Every pstack skill reads it before spawning a subagent, so one file controls which model each role runs on. Resolve `scripts/models.mjs` relative to this skill's base directory.

## 1. Detect models

Run `node scripts/models.mjs list --table` from the project root. The helper asks the OpenCode server for `/api/model`, keeps chat models, and shows each model's variants. If the API is unavailable it falls back to `opencode models`; then variants are unknown, so write no variants.

Never write a slug the helper did not list. `auto` and `inherit-parent` are always valid.

## 2. Load current state

Read `.opencode/pstack-models.md` in the project first, then `~/.config/opencode/pstack-models.md`. If neither exists, read `~/.cursor/rules/pstack-models.mdc` and import the choices whose role labels this skill knows and whose slugs the helper listed. Drop retired roles and unavailable models, and tell the user which ones you dropped.

Keep the user's existing role lines. A role with no line inherits the parent model.

## 3. Budget and map

Ask for a budget with the `question` tool. Offer these options:

- `large — max reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

`large` matches the current defaults. On a model with no `max` variant, the helper uses the closest level at or below it.

Build the proposed table with `node scripts/models.mjs propose --budget <label>`. It uses the default chat model for code and judgment, and picks distinct model families for panels. Show every role and every panel seat.

Ask whether to accept, change a role, or reset a role to `inherit-parent`. Offer the detected models when the user wants to change one. A single role takes one entry. `arena runners` and `interrogate reviewers` take a comma-separated list and run one subagent per entry. `arena cross-judge pool` is also a list, but arena picks one judge from it.

The budget applies to entries without an explicit `#variant`. Keep a variant the user already chose. Remove it only when the user asks to reapply the budget.

## 4. Validate

Run `node scripts/models.mjs check <path>` after writing. It rejects unknown roles, unavailable models, invalid variants, and lists on non-panel roles. Fix the file and rerun until it passes.

## 5. Write

Write the project file `.opencode/pstack-models.md` when the user wants this project only. Write the global file `~/.config/opencode/pstack-models.md` otherwise. The project file wins when both exist.

Use the helper so formatting and validation stay consistent:

```bash
node scripts/models.mjs write <path> --budget large \
  --role 'feature, refactoring=opencode-go/deepseek-v4.1-flash' \
  --role 'arena runners=opencode-go/deepseek-v4.1-flash,google/gemini-4-carbon,opencode-go/kimi-k3'
```

Pass one `--role` per role. The helper merges with an existing rule, applies the budget to entries that have no variant, and writes the file atomically. Use `--dry-run` first when the user wants to see the exact file.

The result looks like this:

```md
# pstack model configuration
# One line per role. Delete a line to inherit the parent chat model.
# `auto` and `inherit-parent` omit the model, so the role uses the parent model.
# A comma-separated line is a panel. Runners and reviewers run one subagent per entry; the cross-judge pool picks one.

# defaults: 3
# budget: large (max)

feature, refactoring: opencode-go/deepseek-v4.1-flash#max
bug-fix: opencode-go/deepseek-v4.1-flash#max
arena runners: opencode-go/deepseek-v4.1-flash#max, google/gemini-4-carbon#high, opencode-go/kimi-k3
```

## 6. Confirm

Tell the user the path, that the project file wins, and that a missing role or an `inherit-parent` line uses the parent model. Rerunning this skill updates the file. A rule change applies to the next subagent call; no restart is needed.

If `subagent` rejects a model from the rule, never pass that model again. Fall back to the role's line, then omit `model`, and tell the user. Rerun this skill to replace it.

## 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof: a `verify-*` skill under `.opencode/skills/`, or an existing harness. If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with `/create-verification-skill`." On yes, invoke the **create-verification-skill** skill. On no, move on without pushing.

## 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill: a project skill that runs a model checker, a proof, or another verifier against the code. If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with `/create-formal-verification-skill`." On yes, invoke the **create-formal-verification-skill** skill. On no, move on without pushing.

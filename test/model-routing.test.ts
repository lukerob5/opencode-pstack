import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
}

const files = [
  ...walk(join(root, "skills")),
  ...walk(join(root, "agents")),
  ...walk(join(root, "docs")),
  join(root, "README.md"),
  join(root, "UPSTREAM.md"),
];

const STALE = [
  /inherited parent model/i,
  /Task\.model/,
  /no per-(?:role|subagent) model/i,
  /OpenCode has no per-/i,
  /subagent_type/,
];

test("skills and docs contain no stale model-selection claims", () => {
  const hits: string[] = [];
  for (const path of files) {
    const text = readFileSync(path, "utf8");
    for (const pattern of STALE) {
      if (pattern.test(text)) hits.push(`${path.slice(root.length + 1)} matches ${pattern}`);
    }
  }
  assert.deepEqual(hits, []);
});

test("the setup skill is present and owns the model rule", () => {
  const skill = readFileSync(join(root, "skills/setup-pstack/SKILL.md"), "utf8");
  assert.match(skill, /^name: setup-pstack$/m);
  assert.match(skill, /scripts\/models\.mjs/);
  assert.match(skill, /pstack-models\.md/);
  assert.match(skill, /inherit-parent/);
});

test("the router names every role a playbook or routed skill reads", () => {
  const router = readFileSync(join(root, "skills/poteto-mode/SKILL.md"), "utf8");
  for (const role of [
    "feature, refactoring",
    "bug-fix",
    "perf-issue",
    "hillclimb",
    "judgment and prose",
    "swarm workers",
    "arena runners",
    "arena cross-judge pool",
    "interrogate reviewers",
  ]) {
    assert.ok(router.includes(role), `router is missing role: ${role}`);
  }
  assert.match(router, /pstack model rule/);
});

test("every routed spawn site reads the model rule", () => {
  const routed = [
    "skills/arena/SKILL.md",
    "skills/swarm/SKILL.md",
    "skills/interrogate/SKILL.md",
    "skills/architect/SKILL.md",
    "skills/how/SKILL.md",
    "skills/recall/SKILL.md",
    "skills/show-me-your-work/SKILL.md",
    "skills/maintain-verification-skill/SKILL.md",
    "skills/no-comments/SKILL.md",
    "skills/poteto-mode/playbooks/feature.md",
    "skills/poteto-mode/playbooks/refactoring.md",
    "skills/poteto-mode/playbooks/bug-fix.md",
    "skills/poteto-mode/playbooks/perf-issue.md",
    "skills/poteto-mode/playbooks/hillclimb.md",
    "skills/poteto-mode/playbooks/multi-phase-plan.md",
    "skills/poteto-mode/playbooks/eval.md",
    "skills/poteto-mode/playbooks/shipping.md",
    "skills/poteto-mode/playbooks/orchestrate.md",
    "skills/poteto-mode/playbooks/autopilot-full.md",
    "skills/poteto-mode/playbooks/autopilot-stack.md",
    "skills/poteto-mode/playbooks/autonomous-run.md",
    "skills/poteto-mode/playbooks/worktree-cleanup.md",
    "skills/poteto-mode/playbooks/runtime-forensics.md",
    "skills/poteto-mode/playbooks/trace-forensics.md",
    "skills/poteto-mode/playbooks/opening-a-pr.md",
  ];
  const misses = routed.filter((path) => !readFileSync(join(root, path), "utf8").includes("pstack model rule"));
  assert.deepEqual(misses, []);
});

test("the guide explains the project and global rule paths", () => {
  const guide = readFileSync(join(root, "docs/guide/01-setup.md"), "utf8");
  assert.match(guide, /\.opencode\/pstack-models\.md/);
  assert.match(guide, /~\/\.config\/opencode\/pstack-models\.md/);
  assert.match(guide, /\/setup-pstack/);
});



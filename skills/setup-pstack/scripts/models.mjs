#!/usr/bin/env node
// Model rule for pstack roles: parse, validate, propose, and write the file
// that every pstack skill reads before it spawns a subagent.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROLE_ORDER = [
  "feature, refactoring",
  "bug-fix",
  "perf-issue",
  "hillclimb",
  "judgment and prose",
  "arena runners",
  "arena cross-judge pool",
  "swarm workers",
  "interrogate reviewers",
];

export const PANEL_ROLES = new Set([
  "arena runners",
  "arena cross-judge pool",
  "interrogate reviewers",
]);

export const INHERIT_ALIASES = new Set(["auto", "inherit", "inherit-parent"]);

// OpenCode exposes a `max` variant above `xhigh`, so large uses max when the
// model has it and falls back to the closest level at or below it.
export const BUDGETS = {
  large: { label: "large", effort: "max" },
  medium: { label: "medium", effort: "high" },
  small: { label: "small", effort: "medium" },
};

const EFFORT_LADDER = ["none", "low", "medium", "high", "xhigh", "max"];

// Deep-research, robotics, and small open models are chat models too, but they
// are poor seats for a coding or design panel. Rank general models first.
const SPECIALIZED = /(?:^|[-_/])(deep[-_]?research|robotics|gemma|embed|moderation|rerank|image|video|audio|tts|whisper|ocr|transcribe)(?:$|[-_/])/i;

function modelScore(model) {
  const text = `${model.slug} ${model.family} ${model.name}`;
  let score = 0;
  if (!SPECIALIZED.test(text)) score += 100;
  if (model.variants.length) score += 20;
  if (model.tools !== false) score += 10;
  score += Math.min(model.costInput ?? 0, 4);
  return score;
}

export function normalizeModels(payload) {
  const data = Array.isArray(payload) ? payload : (payload?.data ?? []);
  const seen = new Set();
  const models = [];
  for (const raw of data) {
    if (!raw || raw.type !== "chat" || raw.enabled === false) continue;
    const providerID = raw.providerID ?? raw.provider;
    const modelID = raw.modelID ?? raw.id;
    if (!providerID || !modelID) continue;
    const slug = `${providerID}/${modelID}`;
    if (seen.has(slug)) continue;
    seen.add(slug);
    const variants = Array.isArray(raw.variants)
      ? raw.variants.map((variant) => (typeof variant === "string" ? variant : variant?.id)).filter(Boolean)
      : [];
    models.push({
      slug,
      providerID,
      modelID,
      name: raw.name ?? modelID,
      family: raw.family ?? providerID,
      variants: [...new Set(variants.map((variant) => String(variant).toLowerCase()))],
      costInput: Array.isArray(raw.cost) && raw.cost[0] ? (raw.cost[0].input ?? null) : null,
      context: raw.limit?.context ?? null,
      tools: raw.capabilities?.tools !== false,
    });
  }
  return models.sort((a, b) => a.slug.localeCompare(b.slug));
}

export function parseRule(text) {
  const roles = new Map();
  const errors = [];
  let budget = null;
  let defaults = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const budgetMatch = line.match(/^#\s*budget:\s*([a-z]+)(?:\s*\(([^)]+)\))?/i);
    if (budgetMatch) {
      budget = budgetMatch[1].toLowerCase();
      continue;
    }
    const defaultsMatch = line.match(/^#\s*defaults:\s*(\d+)/i);
    if (defaultsMatch) {
      defaults = Number(defaultsMatch[1]);
      continue;
    }
    if (line.startsWith("#")) continue;
    const separator = line.indexOf(":");
    if (separator === -1) {
      errors.push(`not a role line: ${line}`);
      continue;
    }
    const role = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (!role || !value) {
      errors.push(`empty role or model: ${line}`);
      continue;
    }
    if (roles.has(role)) errors.push(`duplicate role: ${role}`);
    roles.set(role, value.split(",").map((entry) => entry.trim()).filter(Boolean));
  }
  return { budget, defaults, roles, errors };
}

export function formatRule({ budget = "large", defaults = 3, roles }) {
  const label = typeof budget === "string" ? budget : budget.label;
  const named = BUDGETS[label];
  if (!named) throw new Error(`unknown budget: ${label}`);
  const lines = [
    "# pstack model configuration",
    "# One line per role. Delete a line to inherit the parent chat model.",
    "# `auto` and `inherit-parent` omit the model, so the role uses the parent model.",
    "# A comma-separated line is a panel. Runners and reviewers run one subagent per entry; the cross-judge pool picks one.",
    "",
    `# defaults: ${defaults}`,
    `# budget: ${named.label} (${named.effort})`,
    "",
  ];
  const known = ROLE_ORDER.filter((role) => roles.has(role));
  const extra = [...roles.keys()].filter((role) => !ROLE_ORDER.includes(role)).sort();
  for (const role of [...known, ...extra]) {
    lines.push(`${role}: ${roles.get(role).join(", ")}`);
  }
  return `${lines.join("\n")}\n`;
}

export function splitEntry(entry) {
  const [slug, ...rest] = String(entry).trim().split("#");
  return { slug, variant: rest.length ? rest.join("#") : null };
}

export function selectVariant(model, effort) {
  const target = EFFORT_LADDER.indexOf(effort);
  if (target === -1) throw new Error(`unknown effort: ${effort}`);
  const variants = model.variants.map((variant) => variant.toLowerCase());
  if (!variants.length) return null;
  if (variants.includes(effort)) return effort;
  let best = null;
  let bestIndex = -1;
  for (const variant of variants) {
    const index = EFFORT_LADDER.indexOf(variant);
    if (index === -1 || index > target || index <= bestIndex) continue;
    best = variant;
    bestIndex = index;
  }
  return best;
}

export function applyBudget(entry, modelsBySlug, effort) {
  const value = String(entry).trim();
  if (INHERIT_ALIASES.has(value.toLowerCase())) return value;
  const { slug, variant } = splitEntry(value);
  const model = modelsBySlug.get(slug);
  if (!model || variant) return value;
  const selected = selectVariant(model, effort);
  return selected ? `${slug}#${selected}` : slug;
}

export function validateRule(rule, models) {
  const errors = [...rule.errors];
  const warnings = [];
  const bySlug = new Map(models.map((model) => [model.slug, model]));
  if (rule.budget && !BUDGETS[rule.budget]) errors.push(`unknown budget: ${rule.budget}`);
  if (!rule.budget) warnings.push("no # budget line");
  if (rule.defaults == null) warnings.push("no # defaults line");
  else if (rule.defaults < 3) warnings.push(`# defaults: ${rule.defaults} is older than 3; rerun @setup-pstack`);
  for (const [role, entries] of rule.roles) {
    if (!ROLE_ORDER.includes(role)) {
      errors.push(`unknown role: ${role}`);
      continue;
    }
    if (!entries.length) errors.push(`role has no model: ${role}`);
    if (!PANEL_ROLES.has(role) && entries.length > 1) {
      errors.push(`role takes one model, got ${entries.length}: ${role}`);
    }
    for (const entry of entries) {
      if (INHERIT_ALIASES.has(entry.toLowerCase())) continue;
      const { slug, variant } = splitEntry(entry);
      const model = bySlug.get(slug);
      if (!model) {
        errors.push(`model not available: ${slug}`);
        continue;
      }
      if (model.tools === false) errors.push(`model cannot call tools: ${slug}`);
      if (variant && !model.variants.includes(variant.toLowerCase())) {
        const available = model.variants.length ? model.variants.join(", ") : "none";
        errors.push(`model ${slug} has no variant ${variant} (available: ${available})`);
      }
    }
  }
  return { errors, warnings };
}

export function proposeRule(models, { budget = "large", defaultSlug = null } = {}) {
  const named = BUDGETS[budget];
  if (!named) throw new Error(`unknown budget: ${budget}`);
  const usable = models.filter((model) => model.tools !== false);
  if (!usable.length) throw new Error("no chat model can run subagents");
  const primary =
    usable.find((model) => model.slug === defaultSlug) ??
    usable.find((model) => model.providerID === defaultSlug?.split("/")[0]) ??
    usable[0];

  const ranked = [...usable].sort((a, b) => modelScore(b) - modelScore(a) || a.slug.localeCompare(b.slug));
  const panel = [primary];
  const families = new Set([primary.family]);
  for (const model of ranked) {
    if (panel.length >= 3) break;
    if (families.has(model.family) || panel.some((seat) => seat.slug === model.slug)) continue;
    families.add(model.family);
    panel.push(model);
  }
  for (const model of ranked) {
    if (panel.length >= 3) break;
    if (!panel.some((seat) => seat.slug === model.slug)) panel.push(model);
  }

  const judge = [];
  const judgeFamilies = new Set([primary.family]);
  for (const model of ranked) {
    if (judge.length >= 2) break;
    if (judgeFamilies.has(model.family) || judge.some((seat) => seat.slug === model.slug)) continue;
    judgeFamilies.add(model.family);
    judge.push(model);
  }
  if (!judge.length) {
    for (const model of ranked) {
      if (judge.length >= 2) break;
      if (model.slug !== primary.slug && !judge.some((seat) => seat.slug === model.slug)) judge.push(model);
    }
  }
  if (!judge.length) judge.push(primary);

  const roles = new Map([
    ["feature, refactoring", [primary.slug]],
    ["bug-fix", [primary.slug]],
    ["perf-issue", [primary.slug]],
    ["hillclimb", [primary.slug]],
    ["judgment and prose", [primary.slug]],
    ["arena runners", panel.map((model) => model.slug)],
    ["arena cross-judge pool", judge.map((model) => model.slug)],
    ["swarm workers", [primary.slug]],
    ["interrogate reviewers", panel.map((model) => model.slug)],
  ]);
  return { budget, defaults: 3, roles };
}

export function loadModels({ cwd = process.cwd(), exec = execFileSync } = {}) {
  const options = { cwd, encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "pipe"] };
  try {
    const output = exec("opencode", ["api", "get", "/api/model"], options);
    const models = normalizeModels(JSON.parse(output));
    if (!models.length) throw new Error("no chat models returned");
    return { models, source: "api", warning: null };
  } catch (error) {
    const output = exec("opencode", ["models"], options);
    const models = String(output)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^[^/\s]+\/[^/\s]+$/.test(line))
      .map((slug) => ({
        slug,
        providerID: slug.slice(0, slug.indexOf("/")),
        modelID: slug.slice(slug.indexOf("/") + 1),
        name: slug,
        family: slug.slice(0, slug.indexOf("/")),
        variants: [],
        costInput: null,
        context: null,
        tools: true,
      }));
    if (!models.length) throw error;
    return {
      models,
      source: "cli",
      warning: `model variants unavailable; opencode api failed: ${error.message}`,
    };
  }
}

export function loadDefaultModelSlug({ cwd = process.cwd(), exec = execFileSync } = {}) {
  try {
    const output = exec(
      "opencode",
      ["api", "get", "/api/model/default"],
      { cwd, encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "pipe"] },
    );
    const payload = JSON.parse(output);
    const model = payload.data ?? payload;
    if (!model?.providerID || !model?.modelID) return null;
    return `${model.providerID}/${model.modelID}`;
  } catch {
    return null;
  }
}

function displayTable(models) {
  const rows = [
    "| Model | Family | Variants | Cost in | Context |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const model of models) {
    rows.push(
      `| ${model.slug} | ${model.family} | ${model.variants.join(", ") || "none"} | ${model.costInput ?? "?"} | ${model.context ?? "?"} |`,
    );
  }
  return rows.join("\n");
}

function roleTable(rule, models) {
  const bySlug = new Map(models.map((model) => [model.slug, model]));
  const label = (slug) => {
    const model = bySlug.get(slug);
    if (!model) return slug;
    const cost = model.costInput == null ? "cost ?" : `$${model.costInput}/1M in`;
    return `${slug} (${model.name}, ${cost})`;
  };
  const rows = ["| Role | Model |", "| --- | --- |"];
  for (const [role, entries] of rule.roles) rows.push(`| ${role} | ${entries.map(label).join("; ")} |`);
  return rows.join("\n");
}

function parseArgs(argv) {
  const flags = { roles: [] };
  const positional = [];
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--budget") flags.budget = argv[++index];
    else if (arg === "--role") flags.roles.push(argv[++index]);
    else if (arg === "--defaults") flags.defaults = Number(argv[++index]);
    else if (arg === "--default") flags.default = argv[++index];
    else if (arg === "--dry-run") flags.dryRun = true;
    else if (arg === "--json") flags.json = true;
    else if (arg === "--table") flags.table = true;
    else if (arg === "--help" || arg === "-h") flags.help = true;
    else if (arg.startsWith("--")) throw new Error(`unknown flag: ${arg}`);
    else positional.push(arg);
  }
  return { flags, positional };
}

function usage() {
  return `Usage:
  models.mjs list [--table|--json]
  models.mjs propose [--budget large|medium|small] [--default <slug>] [--table|--json]
  models.mjs check <rule-file> [--json]
  models.mjs write <rule-file> [--budget large|medium|small] [--role "<role>=<model[,model]>"]... [--defaults 3] [--dry-run]

The rule file is .opencode/pstack-models.md in a project or
~/.config/opencode/pstack-models.md globally. A project file wins.
A role line is "role: model[, model]". auto and inherit-parent omit the model.
Panel roles take a comma-separated list. Runners and reviewers run one subagent per entry; the cross-judge pool picks one entry.`;
}

function main(argv) {
  const { flags, positional } = parseArgs(argv);
  if (flags.help || !positional.length) {
    console.log(usage());
    return 0;
  }
  const command = positional[0];
  const path = positional[1];
  if (command === "list") {
    const { models, warning, source } = loadModels();
    if (warning) console.error(`warning: ${warning}`);
    if (flags.table) {
      console.log(displayTable(models));
      console.log(`\n${models.length} chat models from ${source}.`);
    } else {
      console.log(JSON.stringify({ source, models }, null, 2));
    }
    return 0;
  }
  if (command === "propose") {
    const slug = flags.default ?? loadDefaultModelSlug();
    const { models, warning } = loadModels();
    if (warning) console.error(`warning: ${warning}`);
    const rule = proposeRule(models, { budget: flags.budget ?? "large", defaultSlug: slug });
    if (flags.json) console.log(JSON.stringify({ budget: rule.budget, roles: Object.fromEntries(rule.roles) }, null, 2));
    else {
      console.log(roleTable(rule, models));
      console.log(`\n# budget: ${rule.budget} (${BUDGETS[rule.budget].effort})`);
    }
    return 0;
  }
  if (!path) {
    console.error(`missing rule file for ${command}`);
    console.error(usage());
    return 2;
  }
  if (command === "check") {
    const { models, warning } = loadModels();
    if (warning) console.error(`warning: ${warning}`);
    const rule = parseRule(readFileSync(path, "utf8"));
    const { errors, warnings } = validateRule(rule, models);
    if (flags.json) console.log(JSON.stringify({ ok: !errors.length, errors, warnings }, null, 2));
    else {
      for (const message of warnings) console.error(`warning: ${message}`);
      for (const message of errors) console.error(`error: ${message}`);
      if (!errors.length) console.log(`ok: ${path} is valid`);
    }
    return errors.length ? 1 : 0;
  }
  if (command === "write") {
    const { models, warning } = loadModels();
    if (warning) console.error(`warning: ${warning}`);
    const existing = existsSync(path) ? parseRule(readFileSync(path, "utf8")).roles : new Map();
    const roles = new Map();
    for (const [role, entries] of existing) {
      if (!ROLE_ORDER.includes(role)) {
        console.error(`warning: dropping retired role: ${role}`);
        continue;
      }
      roles.set(role, entries);
    }
    for (const line of flags.roles) {
      const separator = line.indexOf("=");
      if (separator === -1) throw new Error(`--role needs <role>=<model[,model]>: ${line}`);
      const role = line.slice(0, separator).trim();
      const entries = line.slice(separator + 1).split(",").map((entry) => entry.trim()).filter(Boolean);
      roles.set(role, entries);
    }
    if (!roles.size) throw new Error("no roles to write");
    const budget = flags.budget ?? "large";
    const effort = BUDGETS[budget]?.effort;
    if (!effort) throw new Error(`unknown budget: ${budget}`);
    const bySlug = new Map(models.map((model) => [model.slug, model]));
    const resolved = new Map(
      [...roles].map(([role, entries]) => [role, entries.map((entry) => applyBudget(entry, bySlug, effort))]),
    );
    const rule = { budget, defaults: flags.defaults ?? 3, roles: resolved, errors: [] };
    const { errors, warnings } = validateRule(rule, models);
    for (const message of warnings) console.error(`warning: ${message}`);
    if (errors.length) {
      for (const message of errors) console.error(`error: ${message}`);
      return 1;
    }
    const text = formatRule(rule);
    if (flags.dryRun) {
      console.log(text);
      return 0;
    }
    mkdirSync(dirname(resolve(path)), { recursive: true });
    const temporary = `${path}.tmp-${process.pid}`;
    writeFileSync(temporary, text);
    renameSync(temporary, path);
    console.log(`wrote ${path}`);
    return 0;
  }
  console.error(`unknown command: ${command}`);
  console.error(usage());
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exitCode = 1;
  }
}

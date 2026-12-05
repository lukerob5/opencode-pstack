import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BUDGETS,
  applyBudget,
  formatRule,
  normalizeModels,
  parseRule,
  proposeRule,
  selectVariant,
  validateRule,
} from "../skills/setup-pstack/scripts/models.mjs";

const MODELS = [
  {
    slug: "alpha/one",
    providerID: "alpha",
    modelID: "one",
    name: "Alpha One",
    family: "alpha",
    variants: ["low", "medium", "high", "xhigh", "max"],
    costInput: 1,
    context: 100000,
    tools: true,
  },
  {
    slug: "beta/two",
    providerID: "beta",
    modelID: "two",
    name: "Beta Two",
    family: "beta",
    variants: ["low", "high"],
    costInput: 0.2,
    context: 200000,
    tools: true,
  },
  {
    slug: "gamma/three",
    providerID: "gamma",
    modelID: "three",
    name: "Gamma Three",
    family: "gamma",
    variants: [],
    costInput: 0.1,
    context: 50000,
    tools: true,
  },
  {
    slug: "delta/four",
    providerID: "delta",
    modelID: "four",
    name: "Delta Four",
    family: "delta",
    variants: ["medium"],
    costInput: 0.3,
    context: 50000,
    tools: true,
  },
];

function rule(overrides = {}) {
  return {
    budget: "large",
    defaults: 3,
    roles: new Map([["feature, refactoring", ["alpha/one"]]]),
    errors: [],
    ...overrides,
  };
}

test("normalizeModels keeps chat models and maps variants", () => {
  const models = normalizeModels({
    data: [
      {
        providerID: "alpha",
        modelID: "one",
        type: "chat",
        name: "Alpha One",
        family: "alpha",
        variants: [{ id: "high" }, { id: "low" }],
        cost: [{ input: 1 }],
        limit: { context: 1000 },
        capabilities: { tools: true },
      },
      { providerID: "alpha", modelID: "one", type: "chat" },
      { providerID: "alpha", modelID: "image", type: "image" },
      { providerID: "alpha", modelID: "off", type: "chat", enabled: false },
    ],
  });
  assert.deepEqual(models.map((model) => model.slug), ["alpha/one"]);
  assert.deepEqual(models[0]!.variants, ["high", "low"]);
  assert.equal(models[0]!.context, 1000);
  assert.equal(models[0]!.tools, true);
});

test("parseRule reads budget, defaults, aliases, and panels", () => {
  const parsed = parseRule(`# pstack model configuration
# budget: medium (high)
# defaults: 3

feature, refactoring: alpha/one#xhigh
arena runners: alpha/one, beta/two#high, inherit-parent
`);
  assert.equal(parsed.budget, "medium");
  assert.equal(parsed.defaults, 3);
  assert.deepEqual(parsed.roles.get("feature, refactoring"), ["alpha/one#xhigh"]);
  assert.deepEqual(parsed.roles.get("arena runners"), ["alpha/one", "beta/two#high", "inherit-parent"]);
  assert.deepEqual(parsed.errors, []);
});

test("formatRule round-trips through parseRule", () => {
  const source = rule({
    roles: new Map([
      ["arena runners", ["alpha/one", "beta/two#high"]],
      ["feature, refactoring", ["alpha/one"]],
    ]),
  });
  const parsed = parseRule(formatRule(source));
  assert.equal(parsed.budget, "large");
  assert.equal(parsed.defaults, 3);
  assert.deepEqual(parsed.roles.get("feature, refactoring"), ["alpha/one"]);
  assert.deepEqual(parsed.roles.get("arena runners"), ["alpha/one", "beta/two#high"]);
});

test("large uses the max variant OpenCode exposes", () => {
  assert.equal(BUDGETS.large.effort, "max");
  assert.equal(applyBudget("alpha/one", new Map([["alpha/one", MODELS[0]!]]), BUDGETS.large.effort), "alpha/one#max");
});

test("selectVariant uses the target or the closest lower level", () => {
  assert.equal(selectVariant(MODELS[0]!, "xhigh"), "xhigh");
  assert.equal(selectVariant(MODELS[1]!, "xhigh"), "high");
  assert.equal(selectVariant(MODELS[2]!, "xhigh"), null);
  assert.equal(selectVariant(MODELS[3]!, "xhigh"), "medium");
  assert.equal(selectVariant({ ...MODELS[0]!, variants: ["max"] }, "xhigh"), null);
});

test("applyBudget adds a variant and leaves explicit choices alone", () => {
  const bySlug = new Map(MODELS.map((model) => [model.slug, model]));
  assert.equal(applyBudget("alpha/one", bySlug, "xhigh"), "alpha/one#xhigh");
  assert.equal(applyBudget("beta/two", bySlug, "xhigh"), "beta/two#high");
  assert.equal(applyBudget("alpha/one#max", bySlug, "medium"), "alpha/one#max");
  assert.equal(applyBudget("inherit-parent", bySlug, "xhigh"), "inherit-parent");
  assert.equal(applyBudget("gamma/three", bySlug, "xhigh"), "gamma/three");
  assert.equal(applyBudget("missing/model", bySlug, "xhigh"), "missing/model");
});

test("validateRule rejects unknown roles, models, variants, and list misuse", () => {
  const unknownRole = validateRule(rule({ roles: new Map([["retired role", ["alpha/one"]]]) }), MODELS);
  assert.ok(unknownRole.errors.some((error) => error.includes("unknown role")));

  const unknownModel = validateRule(rule({ roles: new Map([["bug-fix", ["nope/model"]]]) }), MODELS);
  assert.ok(unknownModel.errors.some((error) => error.includes("model not available")));

  const badVariant = validateRule(rule({ roles: new Map([["bug-fix", ["beta/two#xhigh"]]]) }), MODELS);
  assert.ok(badVariant.errors.some((error) => error.includes("no variant")));

  const listOnSingleRole = validateRule(
    rule({ roles: new Map([["feature, refactoring", ["alpha/one", "beta/two"]]]) }),
    MODELS,
  );
  assert.ok(listOnSingleRole.errors.some((error) => error.includes("takes one model")));

  const panel = validateRule(
    rule({ roles: new Map([["arena runners", ["alpha/one", "beta/two"]]]) }),
    MODELS,
  );
  assert.deepEqual(panel.errors, []);
});

test("validateRule warns on missing metadata and accepts aliases", () => {
  const parsed = validateRule(
    rule({
      budget: null,
      defaults: null,
      roles: new Map([
        ["feature, refactoring", ["inherit-parent"]],
        ["arena runners", ["auto", "alpha/one"]],
      ]),
    }),
    MODELS,
  );
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.warnings.length, 2);
});

test("proposeRule uses the default model and distinct families for panels", () => {
  const proposed = proposeRule(MODELS, { budget: "medium", defaultSlug: "alpha/one" });
  assert.equal(proposed.budget, "medium");
  assert.deepEqual(proposed.roles.get("feature, refactoring"), ["alpha/one"]);
  assert.deepEqual(proposed.roles.get("swarm workers"), ["alpha/one"]);
  assert.deepEqual(proposed.roles.get("feature, refactoring"), proposed.roles.get("judgment and prose"));
  assert.equal(proposed.roles.get("arena runners")!.length, 3);
  assert.equal(new Set(proposed.roles.get("arena runners")!.map((slug) => slug.split("/")[0])).size, 3);
  const judge = proposed.roles.get("arena cross-judge pool")!;
  assert.ok(judge.every((slug) => !slug.startsWith("alpha/")));
  const judgeFamilies = judge.map((slug) => MODELS.find((model) => model.slug === slug)!.family);
  assert.equal(new Set(judgeFamilies).size, judgeFamilies.length);
  assert.deepEqual(proposed.roles.get("interrogate reviewers"), proposed.roles.get("arena runners"));
});

test("proposeRule keeps specialized models out of panels", () => {
  const proposed = proposeRule(
    [
      ...MODELS,
      {
        slug: "google/deep-research-preview",
        providerID: "google",
        modelID: "deep-research-preview",
        name: "Deep Research",
        family: "gemini-deep-research",
        variants: [],
        costInput: 2,
        context: 1000000,
        tools: true,
      },
    ],
    { defaultSlug: "alpha/one" },
  );
  assert.ok(!proposed.roles.get("arena runners")!.includes("google/deep-research-preview"));
  assert.ok(!proposed.roles.get("arena cross-judge pool")!.includes("google/deep-research-preview"));
});

test("proposeRule degrades to the only model", () => {
  const proposed = proposeRule([MODELS[2]!], { defaultSlug: "gamma/three" });
  assert.deepEqual(proposed.roles.get("arena runners"), ["gamma/three"]);
  assert.deepEqual(proposed.roles.get("arena cross-judge pool"), ["gamma/three"]);
});

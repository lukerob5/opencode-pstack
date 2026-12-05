#!/usr/bin/env node
// Meta-verification for the fork package.
//
// Two layers:
//   static  the built catalog loader reads every skill and agent the package ships
//   cli     the real opencode binary boots the checkout as a global plugin symlink
//           and registers both agents, with a private config root so a globally
//           installed pstack cannot mask a broken package.
//
// Run `pnpm build` first. This never calls a model.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

if (!existsSync(join(packageRoot, "dist", "src", "catalog.js"))) {
  console.error("verify: FAIL dist/src/catalog.js is missing, run pnpm build first");
  process.exit(1);
}
const { loadCatalog, loadSkillDefs, splitFrontmatter } = await import("../dist/src/catalog.js");

function fail(message) {
  failures.push(message);
  console.error(`FAIL ${message}`);
}

function pass(message) {
  console.log(`ok   ${message}`);
}

function skillDirs() {
  return readdirSync(join(packageRoot, "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

// Static: every skill directory must load with a name equal to its directory and
// a non-empty description. OpenCode rejects a skill whose frontmatter name and
// directory disagree, so this catches the one mistake the runtime loader cannot.
const dirs = skillDirs();
const skills = loadSkillDefs(join(packageRoot, "skills"));
if (skills.length !== dirs.length) {
  fail(`skill loader read ${skills.length} of ${dirs.length} skill directories`);
} else {
  pass(`skill loader read ${skills.length} skills`);
}
for (const id of dirs) {
  const path = join(packageRoot, "skills", id, "SKILL.md");
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    fail(`skill ${id} has no SKILL.md`);
    continue;
  }
  const { data, body } = splitFrontmatter(text);
  if ((data.name ?? "").trim() !== id) {
    fail(`skill ${id} frontmatter name is ${JSON.stringify(data.name ?? "")}`);
  }
  if ((data.description ?? "").trim() === "") {
    fail(`skill ${id} has an empty description`);
  }
  if (body.trim() === "") {
    fail(`skill ${id} has an empty body`);
  }
}

// Static: both agents parse, carry a description, and register as subagents.
const catalog = loadCatalog(packageRoot);
const wanted = ["comment-sicko", "poteto-agent"];
for (const name of wanted) {
  const agent = catalog.agents.find((entry) => entry.name === name);
  if (!agent) {
    fail(`agent ${name} did not parse from agents/`);
    continue;
  }
  if (agent.mode !== "subagent") fail(`agent ${name} mode is ${agent.mode}`);
  if (agent.description === "") fail(`agent ${name} has an empty description`);
  pass(`agent ${name} parses as ${agent.mode}`);
}

// CLI: boot the checkout through the real binary in a sandbox project, using
// the project-local install shape: a symlink under .opencode/plugins. The
// private XDG_CONFIG_HOME keeps the user's global config and plugins out of the
// catalog, so both agent descriptions must equal the files in this checkout.
const sandbox = mkdtempSync(join(tmpdir(), "pstack-verify-"));
const configHome = join(sandbox, "xdg-config");
try {
  mkdirSync(join(sandbox, ".opencode", "plugins"), { recursive: true });
  mkdirSync(join(configHome, "opencode"), { recursive: true });
  writeFileSync(join(sandbox, "opencode.json"), '{\n  "$schema": "https://opencode.ai/config.json"\n}\n');
  writeFileSync(
    join(configHome, "opencode", "opencode.json"),
    '{\n  "$schema": "https://opencode.ai/config.json"\n}\n',
  );
  symlinkSync(packageRoot, join(sandbox, ".opencode", "plugins", "opencode-pstack"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: sandbox, stdio: "ignore" });
  } catch {
    fail("sandbox is not a git work tree; opencode location services may return empty");
  }

  const env = { ...process.env, XDG_CONFIG_HOME: configHome };
  for (const key of Object.keys(env)) {
    if (key === "OPENCODE" || key.startsWith("OPENCODE_")) delete env[key];
  }

  let agentsOut;
  try {
    agentsOut = execFileSync("opencode", ["--standalone", "debug", "agents"], {
      cwd: sandbox,
      env,
      encoding: "utf8",
      timeout: 180000,
    });
  } catch (error) {
    if (error?.code === "ENOENT") {
      fail("opencode is not on PATH");
    } else {
      fail(`opencode debug agents failed: ${String(error?.stderr ?? error?.message ?? error).slice(0, 500)}`);
    }
  }

  if (agentsOut) {
    let listed;
    try {
      const parsed = JSON.parse(agentsOut);
      listed = Array.isArray(parsed) ? parsed : (parsed.data ?? []);
    } catch {
      fail("opencode debug agents did not print JSON");
    }
    if (listed) {
      const byId = new Map(listed.map((entry) => [entry.id ?? entry.name, entry]));
      for (const name of wanted) {
        const fileAgent = catalog.agents.find((entry) => entry.name === name);
        const live = byId.get(name);
        if (!live) {
          fail(`opencode did not register agent ${name}`);
        } else if (fileAgent && String(live.description ?? "").trim() !== fileAgent.description) {
          fail(`opencode registered a ${name} that does not match agents/${name}.md`);
        } else {
          pass(`opencode registered agent ${name}`);
        }
      }
      console.log(`     ${listed.length} agents visible in the sandbox`);
    }
  }

  let skillListOut;
  try {
    skillListOut = execFileSync("opencode", ["--standalone", "api", "skill.list"], {
      cwd: sandbox,
      env,
      encoding: "utf8",
      timeout: 180000,
    });
    JSON.parse(skillListOut);
    pass("opencode api skill.list answered");
  } catch (error) {
    if (error?.code === "ENOENT") {
      // The agents probe already reported a missing binary.
    } else {
      fail(`opencode api skill.list failed: ${String(error?.stderr ?? error?.message ?? error).slice(0, 500)}`);
    }
  }
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\nverify: FAIL (${failures.length})`);
  process.exit(1);
}
console.log(`\nverify: PASS (${dirs.length} skills, ${catalog.agents.length} agents)`);

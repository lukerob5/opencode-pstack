import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const skillIDs = readdirSync(join(root, "skills"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort((a, b) => b.length - a.length);
const slashSkill = new RegExp(`(?<![\\w@./-])/(${skillIDs.join("|")})(?![\\w-])`, "g");

function walk(path: string, out: string[] = []): string[] {
  const stat = statSync(path);
  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) {
      if (entry === "node_modules" || entry === ".git" || entry === "dist") continue;
      walk(join(path, entry), out);
    }
  } else if (/\.(md|mjs)$/.test(path)) {
    out.push(path);
  }
  return out;
}

test("docs invoke skills with @ mentions, not Cursor slash syntax", () => {
  const files = ["README.md", "UPSTREAM.md", ...walk(join(root, "docs")), ...walk(join(root, "skills")), ...walk(join(root, "agents"))];
  const hits: string[] = [];
  for (const path of files) {
    const text = readFileSync(path, "utf8");
    for (const [index, line] of text.split("\n").entries()) {
      for (const match of line.matchAll(slashSkill)) {
        hits.push(`${path.slice(root.length + 1)}:${index + 1} ${match[0]}`);
      }
    }
  }
  assert.deepEqual(hits, []);
});

test("the setup guide explains the @ mention", () => {
  const guide = readFileSync(join(root, "docs/guide/01-setup.md"), "utf8");
  assert.match(guide, /@setup-pstack/);
  assert.match(guide, /`@` and picking it from the menu/);
});

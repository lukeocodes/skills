#!/usr/bin/env node
// Lists every SKILL.md in the repo, relative to the repo root, sorted.
// Usage: node scripts/list-skills.mjs
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const out = [];
const walk = (d) => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === "SKILL.md") out.push(relative(repo, p).split("\\").join("/"));
  }
};
walk(join(repo, "skills"));
console.log(out.sort().join("\n"));

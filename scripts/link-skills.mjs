#!/usr/bin/env node
// NOTE: dev-only, for maintainers of this repo. Not a supported installer.
//
// Links every shipped skill into local harness skill folders, so a `git pull`
// keeps them current. `deprecated/` is skipped.
//
// Usage: node scripts/link-skills.mjs
// Destinations default to ~/.claude/skills and ~/.agents/skills. Override with
// LINK_SKILLS_DESTS, separated by the OS path delimiter (`:` or `;` on Windows).
//
// Exit: 0 linked, 3 runtime error, 4 limitation.

import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmSync, symlinkSync, mkdtempSync } from "node:fs";
import { delimiter, join, relative, sep } from "node:path";
import { homedir, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const PLATFORM = { win32: "Windows", darwin: "macOS", linux: "Linux" }[process.platform] || process.platform;
const repo = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "");
const dests = (process.env.LINK_SKILLS_DESTS || [join(homedir(), ".claude", "skills"), join(homedir(), ".agents", "skills")].join(delimiter))
  .split(delimiter).filter(Boolean);

// Preflight: Node 18+, and the OS lets this user create directory links.
const limits = [];
if (Number(process.versions.node.split(".")[0]) < 18) limits.push(`Node ${process.versions.node} is too old, on ${PLATFORM}. Install Node 18 or later.`);
try {
  const t = mkdtempSync(join(tmpdir(), "link-skills-"));
  symlinkSync(t, join(t, "probe"), "junction");
  rmSync(t, { recursive: true, force: true });
} catch (e) {
  limits.push(`cannot create links, on ${PLATFORM} (${e.code || e.message}). On Windows, turn on Developer Mode or run as administrator.`);
}
if (limits.length) { for (const l of limits) console.log(`LIMITATION: ${l}`); process.exit(4); }

const skills = [];
const walk = (d) => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (!e.isDirectory() || ["node_modules", "deprecated"].includes(e.name)) continue;
    const p = join(d, e.name);
    if (existsSync(join(p, "SKILL.md"))) skills.push(p);
    else walk(p);
  }
};
walk(join(repo, "skills"));

try {
  for (const dest of dests) {
    // A destination that is itself a link into this repo would write links back into the repo.
    if (existsSync(dest) && lstatSync(dest).isSymbolicLink()) {
      const real = realpathSync(dest);
      if (real === repo || real.startsWith(repo + sep)) {
        console.log(`ERROR ${dest} is a link into this repo (${real}). Remove it and re-run.`);
        process.exit(3);
      }
    }
    mkdirSync(dest, { recursive: true });
    for (const src of skills) {
      const name = src.split(sep).pop();
      const target = join(dest, name);
      if (existsSync(target) || (() => { try { return lstatSync(target).isSymbolicLink(); } catch { return false; } })()) rmSync(target, { recursive: true, force: true });
      symlinkSync(src, target, "junction");
      console.log(`linked ${name} -> ${relative(repo, src)} (${dest})`);
    }
  }
} catch (e) {
  console.log(`ERROR ${e.message}`);
  process.exit(3);
}

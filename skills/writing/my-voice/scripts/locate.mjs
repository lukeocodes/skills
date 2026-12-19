#!/usr/bin/env node
// Prints the folder of the my-voice profile to read or edit.
//
// Usage: node locate.mjs [--for-write]
//
// Order:
//   1. $MY_VOICE_DIR, if set and it holds a SKILL.md.
//   2. A personal copy in the harness's personal skills folder, if one exists.
//   3. This skill's own folder.
//
// The harness is told by which home folder this copy sits under:
//   ~/.claude/...            Claude Code   personal skills in ~/.claude/skills
//   ~/.codex/... ~/.agents/  Codex         personal skills in ~/.agents/skills
//   ~/.copilot/...           Copilot       personal skills in ~/.copilot/skills
//
// With --for-write, if the answer would be a plugin cache (a path containing plugins/cache,
// plugins/marketplaces or plugins/repos, replaced on every plugin update), the profile is
// copied once into the personal skills folder and that copy is printed instead.
//
// Exit: 0 = printed, 2 = usage error, 3 = the copy failed, 4 = this environment cannot run it.

import { copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { checkNode, checkWritable, limitation, preflight } from "./lib/preflight.mjs";

preflight(checkNode(18));

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--for-write")) {
  console.error("usage: locate.mjs [--for-write]");
  process.exit(2);
}
const FOR_WRITE = args[0] === "--for-write";

// This skill's folder, as it was reached (a symlinked install keeps its link path, like `pwd`).
const real = dirname(dirname(fileURLToPath(import.meta.url)));
let SELF = real;
if (process.argv[1]) {
  const viaArg = dirname(dirname(resolve(process.argv[1])));
  try {
    if (realpathSync(viaArg) === realpathSync(real)) SELF = viaArg;
  } catch {
    /* keep the real path */
  }
}

const isFile = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

const env = process.env.MY_VOICE_DIR;
if (env && isFile(join(env, "SKILL.md"))) {
  console.log(env);
  process.exit(0);
}

const win = process.platform === "win32";
const key = (p) => (win ? resolve(p).toLowerCase() : resolve(p));
const under = (child, parent) => {
  const rel = relative(key(parent), key(child));
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
};
const same = (a, b) => key(a) === key(b);

let HOME = "";
try {
  HOME = homedir();
} catch {
  HOME = "";
}

// Which harness installed this copy, and where its personal skills live.
function personalDir() {
  if (!HOME) return "";
  const harnesses = [
    [".claude", join(HOME, ".claude", "skills")],
    [".codex", join(HOME, ".agents", "skills")],
    [".agents", join(HOME, ".agents", "skills")],
    [".copilot", join(HOME, ".copilot", "skills")],
  ];
  for (const [folder, skills] of harnesses) if (under(SELF, join(HOME, folder))) return skills;
  return "";
}

const inPluginCache = () => {
  const p = SELF.split(sep).join("/");
  return new RegExp("/plugins/(cache|marketplaces|repos)/", win ? "i" : "").test(p);
};

const PERSONAL = personalDir();

if (PERSONAL && isFile(join(PERSONAL, "my-voice", "SKILL.md")) && !same(join(PERSONAL, "my-voice"), SELF)) {
  console.log(join(PERSONAL, "my-voice"));
  process.exit(0);
}

if (!inPluginCache() || !FOR_WRITE) {
  console.log(SELF);
  process.exit(0);
}

if (!PERSONAL) {
  preflight(
    limitation(
      "my-voice is in a plugin cache and the personal skills folder is unknown",
      `this copy (${SELF}) is replaced on every plugin update, so edits must go elsewhere`,
      "Set MY_VOICE_DIR to a my-voice folder in your harness's personal skills path and re-run.",
    ),
  );
}
const DEST = join(PERSONAL, "my-voice");
preflight(checkWritable(DEST, "the profile is copied there so edits survive plugin updates"));

function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const a = join(from, e.name);
    const b = join(to, e.name);
    if (e.isDirectory()) copyTree(a, b);
    else if (e.isFile()) copyFileSync(a, b);
    else if (e.isSymbolicLink()) {
      const t = statSync(a);
      if (t.isDirectory()) copyTree(a, b);
      else if (t.isFile()) copyFileSync(a, b);
    }
  }
}

try {
  copyTree(SELF, DEST);
} catch (e) {
  console.error(`error: could not copy my-voice to ${DEST}: ${e.message}`);
  process.exit(3);
}
if (!existsSync(join(DEST, "SKILL.md"))) {
  console.error(`error: copied to ${DEST} but SKILL.md is missing there`);
  process.exit(3);
}
console.error(`copied my-voice from plugin cache to ${DEST}`);
console.log(DEST);

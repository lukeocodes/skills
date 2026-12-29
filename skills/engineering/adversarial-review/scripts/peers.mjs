#!/usr/bin/env node
// Finds the peer skills this review can lean on, and records the user's answer
// about each missing one so the review asks about it once, ever.
//
// Usage: node scripts/peers.mjs status [--lens LENS...]
//        node scripts/peers.mjs record NAME installed|skipped
//        node scripts/peers.mjs forget [NAME]
//   status  one PEER line per peer: its lens, where it was found (or -), and the
//           recorded decision (or -). Then one ASK line: the missing peers with no
//           recorded decision, or "none". With --lens, only peers for those lenses.
//   record  saves the user's answer for one peer.
//   forget  clears one recorded answer, or all of them.
// A peer is found when its SKILL.md is in a known skill folder and carries the
// peer's fingerprint, so a different skill with the same name is not mistaken for it.
// State: ADVERSARIAL_REVIEW_STATE, else %APPDATA%\adversarial-review\peers.json on
// Windows, else $XDG_CONFIG_HOME or ~/.config, then adversarial-review/peers.json.
// Skill folders searched: ADVERSARIAL_REVIEW_SKILL_DIRS (path-list) if set, else the
// usual harness folders under the project and the home folder.
// Exit: 0 ok, 2 usage, 3 cannot write state, 4 limitation.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { nodeOk, preflight, safePath } from "./lib/common.mjs";

const MATT = "mattpocock/skills";
const LUKE = "lukeocodes/skills";

// The single list of peers. `text` is a fingerprint inside SKILL.md; `file` is a
// file the skill ships. Either one confirms the folder holds this peer.
export const PEERS = [
  { name: "prove-root-cause", source: LUKE, lens: "refute", file: "scripts/probes.mjs" },
  { name: "diagnosing-bugs", source: MATT, lens: "refute", text: "red-capable" },
  { name: "code-review", source: MATT, lens: "standards", text: "smell baseline" },
  { name: "tdd", source: MATT, lens: "tests", text: "Tautological" },
  { name: "codebase-design", source: MATT, lens: "design", text: "deep modules" },
  { name: "domain-modeling", source: MATT, lens: "design", text: "Domain Modeling" },
  { name: "no-claudisms", source: LUKE, lens: "prose", file: "scripts/validate.mjs" },
  { name: "elements-of-style", source: LUKE, lens: "prose", file: "scripts/check.mjs" },
  { name: "writing-formula", source: LUKE, lens: "prose", file: "scripts/check-structure.mjs" },
  { name: "diataxis", source: LUKE, lens: "prose", file: "scripts/check-mode.mjs" },
  { name: "seo", source: LUKE, lens: "prose", file: "scripts/seo-check.mjs" },
  { name: "aeo", source: LUKE, lens: "prose", file: "scripts/aeo-check.mjs" },
  // Not a review lens: step 8 asks for it when the user wants a comment drafted.
  { name: "my-voice", source: LUKE, lens: "voice", file: "scripts/locate.mjs" },
];

export function statePath(env = process.env) {
  if (env.ADVERSARIAL_REVIEW_STATE) return env.ADVERSARIAL_REVIEW_STATE;
  if (process.platform === "win32" && env.APPDATA) return join(env.APPDATA, "adversarial-review", "peers.json");
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "adversarial-review", "peers.json");
}

export function readState(file) {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    return data && typeof data.peers === "object" && data.peers !== null ? data : { version: 1, peers: {} };
  } catch {
    return { version: 1, peers: {} };
  }
}

export function writeState(file, state) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(state, null, 2) + "\n");
}

export function skillRoots(env = process.env, cwd = process.cwd(), home = homedir()) {
  if (env.ADVERSARIAL_REVIEW_SKILL_DIRS) return env.ADVERSARIAL_REVIEW_SKILL_DIRS.split(delimiter).filter(Boolean);
  const local = [".claude/skills", ".agents/skills", ".opencode/skills", ".codex/skills", ".github/skills", ".cursor/skills"];
  const user = [".claude/skills", ".agents/skills", ".config/opencode/skills", ".codex/skills", ".copilot/skills", ".cursor/skills", ".claude/plugins", ".codex/plugins", ".copilot/plugins"];
  return [...local.map((p) => join(cwd, p)), ...user.map((p) => join(home, p))];
}

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

function matches(dir, peer) {
  const skill = join(dir, "SKILL.md");
  if (!existsSync(skill)) return false;
  if (peer.file) return existsSync(join(dir, peer.file));
  try { return readFileSync(skill, "utf8").includes(peer.text); } catch { return false; }
}

// Looks for a folder named after the peer, up to `depth` levels below each root
// (plugin caches nest skills a few levels down). Returns the first match.
export function findPeer(peer, roots, depth = 6) {
  const seen = new Set();
  const walk = (dir, left) => {
    if (left < 0 || seen.has(dir)) return null;
    seen.add(dir);
    const direct = join(dir, peer.name);
    if (isDir(direct) && matches(direct, peer)) return direct;
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return null; }
    for (const e of entries) {
      if (e.name === "node_modules" || e.name === ".git") continue;
      if (!e.isDirectory() && !e.isSymbolicLink()) continue;
      const child = join(dir, e.name);
      if (!isDir(child)) continue;
      const hit = walk(child, left - 1);
      if (hit) return hit;
    }
    return null;
  };
  for (const root of roots) {
    if (!isDir(root)) continue;
    const hit = walk(root, depth);
    if (hit) return hit;
  }
  return null;
}

export function status(peers, roots, state) {
  const rows = peers.map((p) => ({ ...p, found: findPeer(p, roots), decision: state.peers[p.name]?.status ?? null }));
  const ask = rows.filter((r) => !r.found && !r.decision).map((r) => r.name);
  return { rows, ask };
}

export const installHint = (peer) =>
  peer.source === MATT
    ? `npx skills@latest add ${MATT} --skill ${peer.name} -a <agent>`
    : `install the lukeocodes-skills plugin, or npx skills@latest add ${LUKE} --skill ${peer.name} -a <agent>`;

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node scripts/peers.mjs status [--lens LENS...] | record NAME installed|skipped | forget [NAME]");
  process.exit(2);
}

function main(argv) {
  preflight([nodeOk()]);
  const [cmd, ...rest] = argv;
  const file = safePath(statePath());
  const state = readState(file);

  if (cmd === "status") {
    let lenses = null;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--lens") { lenses = lenses ?? []; continue; }
      if (lenses === null) usage(`unknown argument: ${rest[i]}`);
      lenses.push(rest[i]);
    }
    const peers = lenses ? PEERS.filter((p) => lenses.includes(p.lens)) : PEERS;
    const { rows, ask } = status(peers, skillRoots().map(safePath), state);
    for (const r of rows) {
      console.log(`PEER ${r.name} lens=${r.lens} found=${r.found ?? "-"} decision=${r.decision ?? "-"}`);
    }
    console.log(`ASK ${ask.length ? ask.join(" ") : "none"}`);
    for (const name of ask) console.log(`INSTALL ${name}: ${installHint(PEERS.find((p) => p.name === name))}`);
    console.log(`STATE ${file}`);
    return 0;
  }

  if (cmd === "record") {
    const [name, decision] = rest;
    if (!PEERS.some((p) => p.name === name)) usage(`not a peer: ${name ?? "(none)"}`);
    if (decision !== "installed" && decision !== "skipped") usage("decision must be installed or skipped");
    state.peers[name] = { status: decision, at: new Date().toISOString() };
    try { writeState(file, state); } catch (e) { console.log(`ERROR cannot write ${file}: ${e.message}`); return 3; }
    console.log(`RECORDED ${name} ${decision}`);
    return 0;
  }

  if (cmd === "forget") {
    const [name] = rest;
    if (name) delete state.peers[name]; else state.peers = {};
    try { writeState(file, state); } catch (e) { console.log(`ERROR cannot write ${file}: ${e.message}`); return 3; }
    console.log(`FORGOT ${name ?? "all"}`);
    return 0;
  }

  usage();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));

#!/usr/bin/env node
// Finds temporary instrumentation tagged with the marker PROVE-IT.
//
// Usage: node scripts/probes.mjs <list|check> [dir, default .]
//   list:  print every tagged line as file:line: text
//   check: same, then exit 1 if any remain (run before finishing)
//
// Tag every temporary probe line with a comment containing PROVE-IT:
//   print("cache hit", key)  # PROVE-IT
//   console.log({ queueDepth }) // PROVE-IT
// Exit: 0 none (or list), 1 probes remain (check), 2 usage, 4 limitation.

import { openSync, readSync, closeSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { PLATFORM, nodeOk, preflight } from "./lib/env.mjs";

const [mode, dirArg = "."] = process.argv.slice(2);
if (!["list", "check"].includes(mode)) {
  console.error("usage: node scripts/probes.mjs <list|check> [dir]");
  process.exit(2);
}
const root = resolve(dirArg);
let isDir = false;
try { isDir = statSync(root).isDirectory(); } catch {}
preflight([nodeOk(), [isDir, `${root} is not a readable directory, on ${PLATFORM}. Pass the project folder.`]]);

const SKIP = new Set([".git", "node_modules", ".venv", "venv", "__pycache__", "dist", "build", "target", ".next"]);
const MARK = "PROVE-IT";

function isBinary(file) {
  const fd = openSync(file, "r");
  const buf = Buffer.alloc(8000);
  const n = readSync(fd, buf, 0, buf.length, 0);
  closeSync(fd);
  return buf.subarray(0, n).includes(0);
}

const hits = [];
function walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP.has(e.name) || e.name === "prove-root-cause") continue;
      walk(p);
    } else if (e.isFile()) {
      try {
        if (statSync(p).size > 5_000_000 || isBinary(p)) continue;
        const lines = readFileSync(p, "utf8").split(/\r?\n/);
        lines.forEach((l, i) => { if (l.includes(MARK)) hits.push(`${relative(root, p)}:${i + 1}: ${l.trim()}`); });
      } catch {}
    }
  }
}
walk(root);

for (const h of hits) console.log(h);
console.log(`PROBES: ${hits.length}`);
process.exit(mode === "check" && hits.length > 0 ? 1 : 0);

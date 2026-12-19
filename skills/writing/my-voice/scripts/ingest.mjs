#!/usr/bin/env node
// Adds writing samples to the profile and refreshes every measured block.
//
// Usage: node ingest.mjs <my-voice dir> [samples.jsonl ...]   (reads stdin when no file is given)
//   <my-voice dir> is the folder locate.mjs prints; it must hold profile.md.
//   Each line: {"register": "dm", "text": "...", "source": "..."}
//
// Samples are stored in <dir>/samples/<register>.jsonl, de-duplicated by
// text. Every register with samples gets its `<register>.measured` block
// rewritten from the full stored set, not just this batch.
//
// Exit: 0 = stored, 2 = usage error or bad input, 3 = could not write, 4 = this environment
// cannot run it.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { REGISTERS, measure, readSamples } from "./measure.mjs";
import { checkNode, checkWritable, preflight, readText, safePath, splitLines } from "./lib/preflight.mjs";

preflight(checkNode(18));

const [dir, ...files] = process.argv.slice(2);
if (!dir || !existsSync(join(dir, "profile.md"))) {
  console.error("usage: ingest.mjs <my-voice dir> [samples.jsonl ...]  (else stdin)");
  process.exit(2);
}
preflight(checkWritable(join(dir, "samples"), "samples are stored in the profile folder"));

const hash = (t) => createHash("sha256").update(t.trim()).digest("hex");
const sdir = join(dir, "samples");
mkdirSync(sdir, { recursive: true });

const load = (r) => {
  const f = join(sdir, `${r}.jsonl`);
  if (!existsSync(f)) return [];
  return splitLines(readText(safePath(f)))
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
};

let store;
try {
  store = Object.fromEntries(REGISTERS.map((r) => [r, load(r)]));
} catch (e) {
  console.error(`a stored samples file in ${sdir} is not valid JSONL: ${e.message}`);
  process.exit(3);
}
const seen = Object.fromEntries(REGISTERS.map((r) => [r, new Set(store[r].map((s) => hash(s.text)))]));
const added = Object.fromEntries(REGISTERS.map((r) => [r, 0]));

for (const s of readSamples(files)) {
  if (!REGISTERS.includes(s.register)) {
    console.error(`skipping unknown register "${s.register}"`);
    continue;
  }
  if (typeof s.text !== "string" || !s.text.trim()) continue;
  const h = hash(s.text);
  if (seen[s.register].has(h)) continue;
  seen[s.register].add(h);
  store[s.register].push({ text: s.text, source: s.source || "" });
  added[s.register]++;
}

const writeBlock = fileURLToPath(new URL("./write-block.mjs", import.meta.url));
for (const r of REGISTERS) {
  if (store[r].length === 0) continue;
  try {
    writeFileSync(safePath(join(sdir, `${r}.jsonl`)), store[r].map((s) => JSON.stringify(s)).join("\n") + "\n");
  } catch (e) {
    console.error(`could not write ${join(sdir, `${r}.jsonl`)}: ${e.message}`);
    process.exit(3);
  }
  const m = measure(store[r].map((s) => s.text));
  const block = "```json\n" + JSON.stringify(m, null, 2) + "\n```";
  const res = spawnSync(process.execPath, [writeBlock, join(dir, "profile.md"), `${r}.measured`], {
    input: block,
    stdio: ["pipe", "inherit", "inherit"],
    shell: false,
  });
  if (res.status !== 0) {
    console.error(`write-block.mjs failed for ${r}.measured (${res.error ? res.error.message : `exit ${res.status}`})`);
    process.exit(res.status === 4 ? 4 : 3);
  }
  console.log(`${r}: +${added[r]} new, ${store[r].length} total`);
}

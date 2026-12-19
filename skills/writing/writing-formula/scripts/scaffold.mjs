#!/usr/bin/env node
// Print the section skeleton for a content type, read from references/types.tsv.
//
// Usage:
//   node scaffold.mjs <type>    print a markdown skeleton with role markers for <type>
//   node scaffold.mjs --list    print the type names
//   node scaffold.mjs --table   print every type as a markdown table (type, sections in order, jobs)
//   add --out <file> to write UTF-8 to a file instead of stdout (safe on every shell)
//
// Exit: 0 = printed, 2 = usage error or unknown type, 3 = could not write --out, 4 = this environment cannot run it.

import { writeFileSync } from "node:fs";
import { checkNode, preflight, safePath } from "./lib/preflight.mjs";
import { TYPES_FILE, loadRows, num, typeNames } from "./lib/types.mjs";

preflight(checkNode(18));

const usage = () => {
  console.error("usage: scaffold.mjs <type> | --list | --table  [--out <file>]");
  process.exit(2);
};

const argv = process.argv.slice(2);
const o = argv.indexOf("--out");
const outFile = o === -1 ? null : argv.splice(o, 2)[1];
if (argv.length !== 1 || (o !== -1 && !outFile)) usage();
const rows = loadRows();
if (!rows) {
  console.error(`missing ${TYPES_FILE}`);
  process.exit(2);
}

const out = [];
const arg = argv[0];
if (arg === "--list") {
  out.push(...typeNames(rows));
} else if (arg === "--table") {
  out.push("| Type | Section (in order) | Count | Job |", "|---|---|---|---|");
  let last = null;
  for (const r of rows) {
    const t = r.type === last ? "" : `**${r.type}**`;
    last = r.type;
    out.push(`| ${t} | ${r.order}. \`${r.role}\` | ${r.count} | ${r.job} |`);
  }
} else if (arg.startsWith("-")) {
  usage();
} else {
  const mine = rows.filter((r) => r.type === arg);
  if (mine.length === 0) {
    console.error(`unknown type: ${arg} (run with --list)`);
    process.exit(2);
  }
  for (const r of mine) {
    const reps = r.count === "2+" ? 2 : 1;
    for (let k = 0; k < reps; k++) {
      out.push(`<!-- role: ${r.role} -->`);
      if (r.heading === "yes") out.push(`## [${r.role} heading]`);
      out.push("");
      let limits = "";
      if (num(r.maxWords) > 0) limits += ` max ${r.maxWords} words.`;
      if (num(r.maxSentences) > 0) limits += ` max ${r.maxSentences} sentences.`;
      out.push(`[${r.job}${limits} Count: ${r.count}.]`);
      out.push("");
    }
  }
}
const text = out.map((l) => l + "\n").join("");
if (outFile) {
  try {
    writeFileSync(safePath(outFile), text, "utf8");
  } catch (e) {
    console.error(`could not write ${outFile}: ${e.message}`);
    process.exit(3);
  }
} else process.stdout.write(text);

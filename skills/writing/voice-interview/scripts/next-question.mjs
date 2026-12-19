#!/usr/bin/env node
// Prints the next interview question whose profile block is still empty.
// Usage: node next-question.mjs <my-voice profile.md> [--all]
// Output: `<key>\t<question>` per line, or `DONE` when every block has content.
// Exit: 0 = printed, 2 = usage error, 3 = questions.tsv is missing, 4 = this environment cannot run it.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkNode, preflight, readText, safePath, splitLines } from "./lib/preflight.mjs";

preflight(checkNode(18));

const [file, flag] = process.argv.slice(2);
if (!file || (flag !== undefined && flag !== "--all")) {
  console.error("usage: next-question.mjs <my-voice profile.md> [--all]");
  process.exit(2);
}
if (!existsSync(file)) {
  console.error(`no such file: ${file}`);
  process.exit(2);
}
const questions = fileURLToPath(new URL("../references/questions.tsv", import.meta.url));
if (!existsSync(questions)) {
  console.error(`missing ${questions}`);
  process.exit(3);
}
const profile = readText(safePath(file)).replace(/\r\n?/g, "\n");
const tsv = readText(questions);
// Plain text search, not a regex: the key never becomes a pattern.
const empty = (key) => {
  const begin = `<!-- begin:${key} -->`;
  const start = profile.indexOf(begin);
  if (start < 0) return false;
  const end = profile.indexOf(`<!-- end:${key} -->`, start + begin.length);
  return end < 0 ? false : profile.slice(start + begin.length, end).trim() === "";
};
const rows = splitLines(tsv.trim()).slice(1).filter((l) => l.trim()).map((l) => l.split("\t")).sort((a, b) => a[0] - b[0]);
const open = rows.filter(([, key]) => empty(key));
if (open.length === 0) console.log("DONE");
else for (const [, key, q] of flag === "--all" ? open : open.slice(0, 1)) console.log(`${key}\t${q}`);

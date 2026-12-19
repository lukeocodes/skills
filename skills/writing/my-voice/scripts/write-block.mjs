#!/usr/bin/env node
// Replaces or appends to one marked block in the my-voice profile.
//
// Usage: node write-block.mjs <profile.md> <key> [--append] [--text "<content>" | --file <path>]
//
// The content comes from --text, from --file (UTF-8), or else from stdin. --text and --file
// avoid shells that re-encode piped text (Windows PowerShell 5.1 sends ASCII to native commands).
// A block is the text between `<!-- begin:<key> -->` and `<!-- end:<key> -->`.
// --append adds the content as new lines after what is there, skipping lines
// that are already present. Without it, the block is replaced.
//
// Exit: 0 = written, 2 = usage error or no such block, 3 = could not read or write, 4 = this
// environment cannot run it.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { checkNode, checkWritable, preflight, readText, safePath } from "./lib/preflight.mjs";

preflight(checkNode(18));

const usage = () => {
  console.error('usage: write-block.mjs <profile.md> <key> [--append] [--text "<content>" | --file <path>] (else stdin)');
  process.exit(2);
};

const argv = process.argv.slice(2);
const take = (name) => {
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  const v = argv[i + 1];
  if (v === undefined) usage();
  argv.splice(i, 2);
  return v;
};
const text = take("--text");
const from = take("--file");
const ai = argv.indexOf("--append");
const append = ai !== -1;
if (append) argv.splice(ai, 1);
const [file, key, extra] = argv;
if (!file || !key || extra !== undefined || (text !== undefined && from !== undefined)) usage();
if (!existsSync(file)) {
  console.error(`no such file: ${file}`);
  process.exit(2);
}
if (from !== undefined && !existsSync(from)) {
  console.error(`no such file: ${from}`);
  process.exit(2);
}
preflight(checkWritable(dirname(file), "the profile is rewritten in place"));

let raw;
try {
  raw = text !== undefined ? text : from !== undefined ? readText(safePath(from)) : readFileSync(0, "utf8").replace(/^﻿/, "");
} catch (e) {
  console.error(`could not read the content: ${e.message}`);
  process.exit(3);
}
const input = raw.replace(/\r\n?/g, "\n").replace(/\s+$/, "");
const src = readText(file).replace(/\r\n?/g, "\n");
const begin = `<!-- begin:${key} -->`;
const end = `<!-- end:${key} -->`;
const i = src.indexOf(begin);
const j = src.indexOf(end);
if (i === -1 || j === -1 || j < i) {
  console.error(`no block "${key}" in ${file}`);
  process.exit(2);
}

const current = src.slice(i + begin.length, j).replace(/^\n|\n$/g, "");
let next;
if (append) {
  const have = new Set(current.split("\n").map((l) => l.trim()).filter(Boolean));
  const add = input.split("\n").filter((l) => l.trim() && !have.has(l.trim()));
  next = [current, ...add].filter((s) => s !== "").join("\n");
  console.log(`${key}: appended ${add.length} line(s)`);
} else {
  next = input;
  console.log(`${key}: replaced`);
}

try {
  writeFileSync(file, src.slice(0, i + begin.length) + "\n" + next + "\n" + src.slice(j));
} catch (e) {
  console.error(`could not write ${file}: ${e.message}`);
  process.exit(3);
}

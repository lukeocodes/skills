#!/usr/bin/env node
// Print a draft with its <!-- role: NAME --> marker lines removed, ready to publish.
//
// Usage: node strip-roles.mjs <file.md> > clean.md
//        node strip-roles.mjs <file.md> --out clean.md
//
// --out writes UTF-8 directly, which avoids shells that re-encode redirected output
// (Windows PowerShell 5.1 writes UTF-16 with `>`).
// Exit: 0 = printed, 2 = usage error, 3 = could not write --out, 4 = this environment cannot run it.

import { existsSync, statSync, writeFileSync } from "node:fs";
import { checkNode, preflight, readText, safePath, splitLines } from "./lib/preflight.mjs";

preflight(checkNode(18));

const argv = process.argv.slice(2);
const o = argv.indexOf("--out");
const out = o === -1 ? null : argv.splice(o, 2)[1];
if (argv.length !== 1 || (o !== -1 && !out) || !existsSync(argv[0]) || !statSync(argv[0]).isFile()) {
  console.error("usage: strip-roles.mjs <file.md> [--out clean.md]");
  process.exit(2);
}

const MARKER = /^[ \t\v\f\r]*<!--[ \t\v\f\r]*role:[ \t\v\f\r]*[A-Za-z0-9_-]+[ \t\v\f\r]*-->[ \t\v\f\r]*$/;
const lines = splitLines(readText(safePath(argv[0])));
if (lines.length && lines[lines.length - 1] === "") lines.pop();
const text = lines.filter((l) => !MARKER.test(l)).map((l) => l + "\n").join("");

if (out) {
  try {
    writeFileSync(safePath(out), text, "utf8");
  } catch (e) {
    console.error(`could not write ${out}: ${e.message}`);
    process.exit(3);
  }
} else process.stdout.write(text);

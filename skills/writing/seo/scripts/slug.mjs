#!/usr/bin/env node
// Turns a title or query into a URL slug: lower case, words joined by hyphens,
// punctuation dropped. Letters outside ASCII are kept (the server percent-encodes them);
// pass --ascii to fold accents away instead (gemüse -> gemuse).
//
// Usage: slug.mjs "<title or primary query>" [--ascii] [--max <chars>]
//
// --max (default 75) trims whole words from the end until the slug fits.
//
// Exit: 0 = printed, 2 = usage error, 4 = this environment cannot run it (old Node).

import { checkNode, preflight } from "./lib/preflight.mjs";

preflight(checkNode(18));

const argv = process.argv.slice(2);
const ascii = argv.includes("--ascii");
const mi = argv.indexOf("--max");
const max = mi !== -1 ? parseInt(argv[mi + 1], 10) : 75;
const input = argv.filter((a, i) => !a.startsWith("--") && !(mi !== -1 && i === mi + 1)).join(" ");
if (!input.trim() || !(max > 0)) {
  console.error('usage: slug.mjs "<title or query>" [--ascii] [--max <chars>]');
  process.exit(2);
}

let s = input.normalize("NFKC").toLowerCase();
if (ascii) s = s.normalize("NFKD").replace(/[̀-ͯ]/g, "");
s = s
  .replace(/&/g, " and ")
  .replace(/['’]/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, "-")
  .replace(/^-+|-+$/g, "");
if (ascii) s = s.replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "");

const parts = s.split("-");
while (parts.join("-").length > max && parts.length > 1) parts.pop();
console.log(parts.join("-"));

#!/usr/bin/env node
// Checks an llms.txt file against the format in the llmstxt.org proposal (v2.1).
// llms.txt is a proposal, not a standard; Google Search ignores it.
//
// Usage: llms-txt-check.mjs <llms.txt file | URL>
//
// Order the proposal sets: optional BOM, H1 (the only required part), blockquote summary,
// optional `Base URL:` line, free-form blocks (H3 and deeper only), then H2 sections whose
// lists hold `[name](url)` links with optional `: notes`.
//
// Prints HIT and NOTE lines and a summary. Exits 1 on any HIT, 2 on bad usage, 3 on a fetch
// failure, 4 when this environment cannot run it (no network, old Node).

import { readFileSync, existsSync } from "node:fs";
import { checkNetwork, checkNode, preflight, safePath } from "./lib/preflight.mjs";

preflight(checkNode(18));

const src = process.argv[2];
if (!src) {
  console.error("usage: llms-txt-check.mjs <llms.txt file | URL>");
  process.exit(2);
}
let text;
if (existsSync(src)) text = readFileSync(safePath(src), "utf8");
else {
  let ok = false;
  try {
    ok = /^https?:\/\//i.test(src) && Boolean(new URL(src).hostname);
  } catch {
    ok = false;
  }
  if (!ok) {
    console.error(`llms-txt-check: ${src} is not a file or an http(s) URL`);
    process.exit(2);
  }
  preflight(
    await checkNetwork(new URL(src).hostname, "the llms.txt is fetched over HTTPS", "Run where outbound HTTPS is allowed, or save the file and pass its path instead."),
  );
  try {
    const res = await fetch(src);
    if (!res.ok) {
      console.error(`llms-txt-check: ${src} returned ${res.status}`);
      process.exit(3);
    }
    text = await res.text();
  } catch (e) {
    console.error(`llms-txt-check: could not fetch ${src}: ${e.cause?.message || e.message}`);
    process.exit(3);
  }
}

let hits = 0;
let notes = 0;
const hit = (k, v) => (hits++, console.log(`HIT ${k}: ${v}`));
const note = (k, v) => (notes++, console.log(`NOTE ${k}: ${v}`));

const lines = text.replace(/^﻿/, "").split(/\r?\n/);
let i = 0;
const skipBlank = () => {
  while (i < lines.length && /^\s*$/.test(lines[i])) i++;
};

// H1
skipBlank();
if (!/^# \S/.test(lines[i] || "")) hit("h1", "the file must start with an H1 naming the project or site");
else i++;

// Blockquote
skipBlank();
if (/^>/.test(lines[i] || "")) while (i < lines.length && /^>/.test(lines[i])) i++;
else note("summary", "no blockquote summary after the H1. The proposal expects one");

// Rest
let inFence = false;
let section = null;
const sections = [];
let h1Count = 1;
for (; i < lines.length; i++) {
  const line = lines[i];
  if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
  if (inFence) continue;
  if (/^# /.test(line)) h1Count++;
  const h2 = line.match(/^## (.*)$/);
  if (h2) {
    section = { name: h2[1].trim(), links: 0, bad: [] };
    sections.push(section);
    continue;
  }
  if (/^Base URL:/i.test(line) && section) hit("base-url", "`Base URL:` must sit in the top section, before the first H2");
  if (/^Base URL:/i.test(line) && !/^Base URL:\s*https?:\/\/\S+$/i.test(line)) hit("base-url", `not an absolute URL: ${line}`);
  if (section && /^\s*[-*+]\s+/.test(line)) {
    if (/^\s*[-*+]\s+\[[^\]]+\]\([^)\s]+\)(\s*:.*)?\s*$/.test(line)) section.links++;
    else section.bad.push(line.trim());
  }
}
if (h1Count > 1) hit("h1.count", "more than one H1. H1 is reserved for the title");
if (!sections.length) note("sections", "no H2 sections with file lists. Valid, but the file then points agents at nothing");
for (const s of sections) {
  if (!s.links) hit("section.empty", `"${s.name}" has no file list of [name](url) links`);
  for (const b of s.bad) hit("section.item", `"${s.name}": list item is not "[name](url): notes": ${b.slice(0, 70)}`);
}
const words = text.split(/\s+/).length;
if (words > 5000) note("size", `${words} words. The proposal wants the file small enough to fit in context; move detail behind links`);
console.log(`llms-txt-check: ${hits} HIT, ${notes} NOTE`);
process.exit(hits ? 1 : 0);

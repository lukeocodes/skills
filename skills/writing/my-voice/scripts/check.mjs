#!/usr/bin/env node
// Checks a draft against the my-voice profile for one register.
//
// Usage: node check.mjs <draft file> <register> [<my-voice dir>]
//
// Prints one line per hit as `HIT <check>: <detail>` and exits 1 on any hit.
// Prints `NOTE ...` for things worth a look that are not failures.
// Measured checks only run when the register has 20 or more samples.
// Without a dir, the profile is found with locate.mjs. With no profile yet, only the checks that
// need no profile data run.
//
// Exit: 0 = clean, 1 = hits, 2 = usage error, 3 = the profile could not be read,
// 4 = this environment cannot run it.

import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { REGISTERS, measure } from "./measure.mjs";
import { checkNode, preflight, readText, safePath } from "./lib/preflight.mjs";

preflight(checkNode(18));

const [draftPath, register, dirArg] = process.argv.slice(2);
if (!draftPath || !REGISTERS.includes(register)) {
  console.error(`usage: check.mjs <draft> <${REGISTERS.join("|")}> [<my-voice dir>]`);
  process.exit(2);
}
if (!existsSync(draftPath) || !statSync(draftPath).isFile()) {
  console.error(`no such file: ${draftPath}`);
  process.exit(2);
}

function locate() {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./locate.mjs", import.meta.url))], {
    encoding: "utf8",
    shell: false,
  });
  if (r.status === 1) {
    console.log(`NOTE no profile yet (${r.stderr.trim()}); only profile-free checks ran`);
    return null;
  }
  if (r.status !== 0) {
    process.stderr.write(r.stderr || `locate.mjs failed: ${r.error ? r.error.message : `exit ${r.status}`}\n`);
    process.exit(r.status === 4 ? 4 : 3);
  }
  return r.stdout.trim();
}

const dir = dirArg || locate();
if (dirArg && !existsSync(join(dir, "profile.md"))) {
  console.error(`no profile.md in ${dir}`);
  process.exit(2);
}
const PROFILE = dir ? join(dir, "profile.md") : "";
const profile = dir ? readText(safePath(PROFILE)).replace(/\r\n?/g, "\n") : "";
const draft = readText(safePath(draftPath)).replace(/\r\n?/g, "\n");
const lower = draft.toLowerCase();

// Plain text search, not a regex: the key never becomes a pattern.
const block = (key) => {
  const begin = `<!-- begin:${key} -->`;
  const start = profile.indexOf(begin);
  if (start < 0) return "";
  const end = profile.indexOf(`<!-- end:${key} -->`, start + begin.length);
  return end < 0 ? "" : profile.slice(start + begin.length, end).trim();
};

let hits = 0;
const hit = (check, detail) => {
  hits++;
  console.log(`HIT ${check}: ${detail}`);
};
const note = (detail) => console.log(`NOTE ${detail}`);

// 1. Literal never-strings: any `backticked` text in a never block.
for (const key of ["rules.never", `${register}.never`]) {
  for (const [, phrase] of block(key).matchAll(/`([^`]+)`/g)) {
    if (lower.includes(phrase.toLowerCase())) hit("never", `"${phrase}" (from ${key})`);
  }
}

// 2. Measured checks.
const mText = block(`${register}.measured`).replace(/^```json\n?|```$/g, "").trim();
let target = null;
try {
  target = mText ? JSON.parse(mText) : null;
} catch (e) {
  console.error(`the ${register}.measured block in ${PROFILE} is not JSON (${e.message}). Re-run ingest.mjs to rewrite it.`);
  process.exit(3);
}
if (!target || target.samples < 20) {
  note(`${register} has ${target ? target.samples : 0} samples; measured checks skipped (need 20)`);
} else {
  const d = measure([draft]);
  const sw = target.sentence_words;
  const tol = Math.max(1.5 * sw.sd, 3);
  const lo = Math.max(1, sw.mean - tol);
  const hi = sw.mean + tol;
  if (d.sentence_words.mean < lo || d.sentence_words.mean > hi)
    hit("sentence-length", `mean ${d.sentence_words.mean} words, profile ${sw.mean} (allowed ${lo.toFixed(1)} to ${hi.toFixed(1)})`);
  const mw = target.message_words;
  if (register !== "publication" && d.words > mw.p90 * 1.5)
    hit("length", `${d.words} words, profile p90 is ${mw.p90}`);
  if (target.em_dash_per_100w === 0 && d.em_dash_per_100w > 0) hit("em-dash", "profile never uses em dashes");
  if (target.emoji_per_100w === 0 && d.emoji_per_100w > 0) hit("emoji", "profile never uses emoji in this register");
  if (target.bullet_line_share === 0 && d.bullet_line_share > 0) hit("bullets", "profile never uses bullet lists in this register");
  if (target.signoff_share < 0.1 && d.signoff_share > 0) hit("sign-off", `profile signs off ${target.signoff_share * 100}% of the time`);
  if (target.greeting_share < 0.1 && d.greeting_share > 0) hit("greeting", `profile greets ${target.greeting_share * 100}% of the time`);
  if (target.lowercase_start_share < 0.2 && d.lowercase_start_share > 0) hit("capitalisation", "profile starts with a capital letter");
  if (target.lowercase_start_share > 0.8 && d.lowercase_start_share === 0) note("profile usually starts lowercase in this register");
  if (target.contractions_per_100w > 1 && d.contractions_per_100w === 0 && d.words > 40) note("profile uses contractions; draft has none");
}

if (hits > 0) {
  console.log(`RESULT: ${hits} hit(s)`);
  process.exit(1);
}
console.log("RESULT: clean");

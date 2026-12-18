#!/usr/bin/env node
// Check a markdown draft against the section shape of a content type in references/types.tsv.
//
// Usage: node check-structure.mjs <file.md> <type>
//
// The draft marks each section with a line of its own:  <!-- role: NAME -->
// (scaffold.mjs prints these). Everything after a marker belongs to that section
// until the next marker. Only an H1 title and blank lines may come before the first marker.
//
// Output: one line per finding, then a RESULT line.
//   FAIL  <check>: <detail>   the draft breaks the shape; fix it
//   WARN  <check>: <detail>   a judgement call; review it
//   PASS  <check>             the check ran clean
// Exit: 0 = no FAIL, 1 = at least one FAIL, 2 = usage error, 4 = this environment cannot run it.

import { existsSync, statSync } from "node:fs";
import { checkNode, preflight, readText, splitLines } from "./lib/preflight.mjs";
import { TYPES_FILE, loadRows, num, typeNames } from "./lib/types.mjs";

preflight(checkNode(18));

const argv = process.argv.slice(2);
const rowsAll = loadRows();
if (argv.length !== 2) {
  const list = rowsAll ? typeNames(rowsAll).map((t) => t + " ").join("") : "";
  console.error(`usage: check-structure.mjs <file.md> <type>   (types: ${list})`);
  process.exit(2);
}
const [file, T] = argv;
if (!existsSync(file) || !statSync(file).isFile()) {
  console.error(`no such file: ${file}`);
  process.exit(2);
}
if (!rowsAll) {
  console.error(`missing ${TYPES_FILE}`);
  process.exit(2);
}

// The type's sections, in order.
const R = [];
const IDX = {}, CNT = {}, MW = {}, MS = {}, HD = {};
for (const row of rowsAll) {
  if (row.type !== T) continue;
  R.push(row.role);
  IDX[row.role] = R.length;
  CNT[row.role] = row.count;
  MW[row.role] = num(row.maxWords);
  MS[row.role] = num(row.maxSentences);
  HD[row.role] = row.heading;
}
if (R.length === 0) {
  console.error(`unknown type: ${T}`);
  process.exit(2);
}
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const words = (s) => s.split(/[ \t]+/).filter((w) => w !== "").length;
const trim = (s) => s.replace(/^[ \t]+/, "").replace(/[ \t]+$/, "");

// A sentence ends at . ! or ? (optionally followed by a closing quote or bracket) then a space or the end.
let LAST = "";
function sentences(s) {
  s = trim(s);
  let n = 0;
  let last = s;
  let rest = s;
  const re = /[.!?]["')\]]*( |$)/;
  for (let m = rest.match(re); m; m = rest.match(re)) {
    n++;
    const after = rest.slice(m.index + m[0].length);
    if (trim(after) !== "") last = trim(after);
    rest = after;
  }
  if (trim(rest) !== "") n++;
  LAST = last;
  return n;
}

// A concrete anchor: a digit, inline code, a link, a quotation, or a capitalised word after the first word.
function anchored(s) {
  if (/[0-9]/.test(s) || s.includes("`") || s.includes("](") || /https?:\/\//.test(s) || s.includes('"') || s.includes("“"))
    return true;
  const body = s.replace(/^[^ ]+ /, "");
  return /(^| )[A-Z][A-Za-z]/.test(body) && !/^(I|I'[a-z]+)( |$)/.test(body);
}

let fails = 0;
let warns = 0;
const report = (kind, msg) => {
  console.log(`${kind}  ${msg}`);
  if (kind === "FAIL") fails++;
  if (kind === "WARN") warns++;
};

// Per block (1-based, like the markers): role, marker line, words, sentences, first line, H2 count.
const B = [], BL = [], BW = [], BS = [], FIRST = [], H2 = [];
let nb = 0;
let para = "";
let pline = 0;
let fence = false;
let pre = 0;

function endpara() {
  if (para === "" || nb === 0) {
    para = "";
    return;
  }
  BS[nb] += sentences(para);
  if (B[nb] !== "verdict" && !anchored(LAST))
    report("WARN", `verdict-like ending (line ${pline}): paragraph in "${B[nb]}" ends without a fact: "${LAST}"`);
  para = "";
}

const lines = splitLines(readText(file));
if (lines.length && lines[lines.length - 1] === "") lines.pop();

lines.forEach((line, k) => {
  const FNR = k + 1;
  if (/^[ \t]*(```|~~~)/.test(line)) {
    endpara();
    fence = !fence;
    return;
  }
  if (fence) {
    if (nb) BW[nb] += words(line);
    return;
  }
  const marker = line.match(/^[ \t]*<!--[ \t]*role:[ \t]*([A-Za-z0-9_-]+)[ \t]*-->[ \t]*$/);
  if (marker) {
    endpara();
    nb++;
    B[nb] = marker[1];
    BL[nb] = FNR;
    BW[nb] = 0;
    BS[nb] = 0;
    FIRST[nb] = "";
    H2[nb] = 0;
    return;
  }
  if (/^[ \t]*$/.test(line)) {
    endpara();
    return;
  }
  if (nb === 0) {
    if (/^# /.test(line)) return;
    if (!pre++) report("FAIL", `unmarked content (line ${FNR}): text before the first role marker`);
    return;
  }
  if (FIRST[nb] === "") FIRST[nb] = line;
  if (/^\[.*\]$/.test(line) || /^##+ \[.*\]$/.test(line)) {
    endpara();
    if (/^## /.test(line)) H2[nb]++;
    report("FAIL", `placeholder (line ${FNR}): scaffold text left in: ${line}`);
    return;
  }
  if (/^## /.test(line)) {
    endpara();
    H2[nb]++;
    if (H2[nb] > 1) report("FAIL", `unmarked section (line ${FNR}): H2 without its own role marker: ${line}`);
    return;
  }
  if (/^#+ /.test(line)) {
    endpara();
    return;
  }
  if (/^[ \t]*([-*+>|]|[0-9]+[.)])/.test(line)) {
    endpara();
    BW[nb] += words(line);
    return;
  }
  BW[nb] += words(line);
  para = para === "" ? line : `${para} ${line}`;
  pline = FNR;
});

endpara();
if (nb === 0) report("FAIL", `no role markers: add <!-- role: NAME --> lines (run scaffold.mjs ${T})`);

// Roles known, in order, with the right counts.
const OCC = {};
const occ = (r) => OCC[r] || 0;
let prev = "";
const structStart = fails;
for (let i = 1; i <= nb; i++) {
  if (!has(IDX, B[i])) {
    report("FAIL", `unknown role (line ${BL[i]}): "${B[i]}" is not a section of ${T}`);
    continue;
  }
  OCC[B[i]] = occ(B[i]) + 1;
  if (prev !== "" && IDX[B[i]] < IDX[prev]) report("FAIL", `order (line ${BL[i]}): "${B[i]}" comes after "${prev}"`);
  prev = B[i];
}
for (const r of R) {
  const c = CNT[r];
  const o = occ(r);
  if ((c === "1" || c === "1+") && o < 1) report("FAIL", `missing section: "${r}"`);
  if (c === "2+" && o < 2) report("FAIL", `count: "${r}" needs at least 2, found ${o}`);
  if ((c === "1" || c === "0-1") && o > 1) report("FAIL", `count: "${r}" allowed once, found ${o}`);
}
const structOk = fails === structStart;

// Per-section limits, headings, and emptiness.
for (let i = 1; i <= nb; i++) {
  const r = B[i];
  if (!has(IDX, r)) continue;
  if (BW[i] === 0) report("FAIL", `empty section (line ${BL[i]}): "${r}"`);
  if (MW[r] > 0 && BW[i] > MW[r]) report("FAIL", `length (line ${BL[i]}): "${r}" has ${BW[i]} words, limit ${MW[r]}`);
  if (MS[r] > 0 && BS[i] > MS[r]) report("FAIL", `length (line ${BL[i]}): "${r}" has ${BS[i]} sentences, limit ${MS[r]}`);
  if (HD[r] === "yes" && !/^## /.test(FIRST[i])) report("FAIL", `heading (line ${BL[i]}): "${r}" must open with an H2`);
  if (HD[r] === "no" && H2[i] > 0) report("FAIL", `heading (line ${BL[i]}): "${r}" takes no H2`);
}

// The piece stops when it is done: the last section is the type's last section.
// An optional last section that is absent moves the expected ending back one.
let endj = R.length - 1;
while (endj > 0 && CNT[R[endj]] === "0-1" && occ(R[endj]) === 0) endj--;
if (nb > 0 && B[nb] !== R[endj]) report("FAIL", `ending: last section is "${B[nb]}", the piece must end on "${R[endj]}"`);
else if (nb > 0) report("PASS", `ending: ends on "${R[endj]}"`);

if (structOk && nb > 0) report("PASS", `sections: order and counts match ${T}`);
if (has(IDX, "verdict") && CNT.verdict === "0-1" && occ("verdict") === 0)
  report("PASS", `verdict: optional for ${T} and left out; every WARN verdict-like ending above is a candidate to cut`);
else if (has(IDX, "verdict")) report("PASS", 'verdict: one place for it, the "verdict" section');
else report("PASS", `verdict: ${T} carries none; every WARN verdict-like ending above is a candidate to cut`);

console.log(`RESULT: ${fails ? "fail" : "pass"} (${fails} fail, ${warns} warn)`);
process.exit(fails ? 1 : 0);

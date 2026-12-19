#!/usr/bin/env node
// classify-licenses.mjs: map licence ids to PASS / FLAG / LEGAL-REVIEW.
//
// Usage:
//   node classify-licenses.mjs <file> [--policy <policy.tsv>] [--only-problems]
//   node classify-licenses.mjs - < file
//
// <file> may be any of:
//   - plain text: one entry per line, "<package><TAB><licence expression>"
//     or just "<licence expression>"; "#" lines are skipped
//   - go-licenses report CSV: "<package>,<url>,<licence>"
//   - JSON from: license-checker(-rseidelsohn), pnpm licenses list --json,
//     pip-licenses --format=json, cargo license --json, licensee detect --json,
//     scancode --json-pp, a GitHub dependency-graph SBOM (SPDX JSON)
//
// Output (stdout), tab separated, one row per package:
//   <VERDICT> <TAB> <package> <TAB> <licence as reported> <TAB> <class> <TAB> <note>
// then "SUMMARY" rows and a final "OVERALL <verdict>" row.
// Exit: 0 every entry PASS; 1 at least one FLAG or LEGAL-REVIEW; 2 usage
// (bad arguments, unreadable file or policy); 3 input not understood (invalid
// or unrecognised JSON); 4 limitation (Node too old).
//
// The policy is a default for publishing permissively licensed projects.
// It is not law and not legal advice. No dependencies beyond Node itself.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT, Preflight, safePath } from "./lib/common.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const RANK = { PASS: 0, FLAG: 1, "LEGAL-REVIEW": 2 };

function usage(msg) {
  if (msg) console.error(`classify-licenses: ${msg}`);
  console.error("usage: node classify-licenses.mjs <file|-> [--policy <tsv>] [--only-problems]");
  process.exit(EXIT.USAGE);
}
function badInput(msg) {
  console.error(`classify-licenses: ${msg}`);
  process.exit(EXIT.RUNTIME);
}

const pf = new Preflight();
pf.node();
pf.finish();

const args = process.argv.slice(2);
let input = null;
let policyPath = join(here, "..", "references", "license-policy.tsv");
let onlyProblems = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--policy") policyPath = args[++i] ?? usage("--policy needs a file");
  else if (args[i] === "--only-problems") onlyProblems = true;
  else if (args[i] === "-h" || args[i] === "--help") usage();
  else if (input === null) input = args[i];
  else usage(`unexpected argument: ${args[i]}`);
}
if (input === null) usage("no input file");

// ---- policy ---------------------------------------------------------------
function loadPolicy(path) {
  let text;
  try { text = readFileSync(safePath(path), "utf8").replace(/^\uFEFF/, ""); } catch { usage(`cannot read policy ${path}`); }
  const rules = [];
  text.split(/\r?\n/).forEach((line, n) => {
    if (!line.trim() || line.startsWith("#")) return;
    const [pattern, verdict, cls = "", note = ""] = line.split("\t");
    if (!(verdict in RANK)) usage(`policy line ${n + 1}: bad verdict "${verdict}"`);
    if (pattern.startsWith("re:")) {
      let re;
      try { re = new RegExp(pattern.slice(3), "i"); } catch (e) { usage(`policy line ${n + 1}: ${e.message}`); }
      rules.push({ test: (s) => re.test(s), verdict, cls, note });
    } else {
      const id = pattern.toLowerCase();
      rules.push({ test: (s) => s.toLowerCase() === id, verdict, cls, note });
    }
  });
  return rules;
}
const rules = loadPolicy(policyPath);

function classifyId(id) {
  const clean = id.trim().replace(/\+$/, ""); // GPL-2.0+ is the old form of -or-later
  for (const r of rules) if (r.test(clean)) return { verdict: r.verdict, cls: r.cls, note: r.note };
  return { verdict: "LEGAL-REVIEW", cls: "unknown", note: "No policy rule matches. Read the licence; a person decides." };
}

// ---- licence expression -----------------------------------------------------
// Handles SPDX expressions (AND, OR, WITH, parentheses), the legacy "/" for
// OR (old Cargo manifests), and ";" between several reported licences, which
// is treated as AND because it is ambiguous (the conservative reading).
function tokenize(expr) {
  const out = [];
  const re = /\s*(\(|\)|\bAND\b|\bOR\b|\bWITH\b|;|\/|[^()\s;/]+(?:\s+(?![Aa][Nn][Dd]\b|[Oo][Rr]\b|[Ww][Ii][Tt][Hh]\b)[^()\s;/]+)*)\s*/gy;
  let m;
  while (re.lastIndex < expr.length && (m = re.exec(expr))) {
    const t = m[1];
    if (t === ";") out.push("AND");
    else if (t === "/") out.push("OR");
    else if (/^(and|or|with)$/i.test(t)) out.push(t.toUpperCase());
    else out.push(t);
  }
  return out;
}

function parse(tokens) {
  let i = 0;
  const peek = () => tokens[i];
  function primary() {
    const t = tokens[i++];
    if (t === "(") { const e = orExpr(); if (tokens[i] === ")") i++; return e; }
    if (t === undefined || t === ")") return { id: "" };
    let node = { id: t };
    if (peek() === "WITH") { i++; node = { id: t, exception: tokens[i++] ?? "" }; }
    return node;
  }
  function andExpr() {
    let left = primary();
    while (peek() === "AND") { i++; left = { op: "AND", l: left, r: primary() }; }
    return left;
  }
  function orExpr() {
    let left = andExpr();
    while (peek() === "OR") { i++; left = { op: "OR", l: left, r: andExpr() }; }
    return left;
  }
  return orExpr();
}

function evaluate(node) {
  if (node.op) {
    const a = evaluate(node.l), b = evaluate(node.r);
    // OR: you may pick either, so the better option wins. AND: both apply.
    const pickA = node.op === "OR" ? RANK[a.verdict] <= RANK[b.verdict] : RANK[a.verdict] >= RANK[b.verdict];
    const win = pickA ? a : b;
    const note = node.op === "OR" ? `Choose ${win.id} (dual-licensed). ${win.note}` : win.note;
    return { ...win, note };
  }
  const res = { id: node.id, ...classifyId(node.id) };
  if (node.exception !== undefined) {
    // Linking exceptions (Classpath, GCC runtime, LLVM) can change the
    // outcome entirely, so a copyleft id WITH an exception goes to a person.
    if (res.verdict === "FLAG" && /copyleft/.test(res.cls)) res.verdict = "LEGAL-REVIEW";
    res.note = `WITH ${node.exception}: the exception may change this. ${res.note}`;
  }
  return res;
}

function classifyExpr(expr) {
  const s = String(expr ?? "").trim();
  if (!s) return { id: "", ...classifyId("") };
  // A whole string that matches a policy row (eg "GNU General Public License
  // v3 (GPLv3)") is classified as one unit before any tokenising.
  const whole = rules.find((r) => r.test(s));
  if (whole && !/\b(AND|OR|WITH)\b|[;/]/.test(s)) return { id: s, verdict: whole.verdict, cls: whole.cls, note: whole.note };
  try { return evaluate(parse(tokenize(s))); } catch { return { id: s, ...classifyId(s) }; }
}

// ---- input formats ----------------------------------------------------------
const raw = (input === "-" ? readFileSync(0, "utf8") : (() => {
  try { return readFileSync(input, "utf8"); } catch { usage(`cannot read ${input}`); }
})()).replace(/^\uFEFF/, "");

function asList(v) { return Array.isArray(v) ? v.join(" AND ") : v; }

function fromJson(j) {
  const rows = [];
  // GitHub dependency-graph SBOM / SPDX JSON
  const pkgs = j?.sbom?.packages ?? j?.packages;
  if (Array.isArray(pkgs) && pkgs.some((p) => "licenseConcluded" in p || "licenseDeclared" in p)) {
    for (const p of pkgs) {
      const lic = p.licenseConcluded && p.licenseConcluded !== "NOASSERTION" ? p.licenseConcluded : p.licenseDeclared;
      rows.push([`${p.name ?? "?"}${p.versionInfo ? "@" + p.versionInfo : ""}`, lic ?? "NOASSERTION"]);
    }
    return rows;
  }
  // scancode: files[] with per-file detections
  if (Array.isArray(j?.files)) {
    for (const f of j.files) {
      if (f.type && f.type !== "file") continue;
      const lic = f.detected_license_expression_spdx
        ?? (Array.isArray(f.license_expressions) && f.license_expressions.length ? f.license_expressions.join(" AND ") : null)
        ?? (Array.isArray(f.licenses) && f.licenses.length ? f.licenses.map((l) => l.spdx_license_key ?? l.key).join(" AND ") : null);
      if (lic) rows.push([f.path, lic]);
    }
    return rows;
  }
  // licensee detect --json
  if (Array.isArray(j?.matched_files) || (Array.isArray(j?.licenses) && j.licenses.some((l) => "spdx_id" in l))) {
    for (const m of j.matched_files ?? []) {
      const lic = m.matched_license ?? m.matcher?.name ?? "NOASSERTION";
      rows.push([m.filename, lic === "other" ? "NOASSERTION" : lic]);
    }
    if (!rows.length) for (const l of j.licenses ?? []) rows.push(["(repository)", l.spdx_id]);
    return rows;
  }
  // pip-licenses / cargo license: array of objects
  if (Array.isArray(j)) {
    for (const p of j) {
      const name = p.Name ?? p.name ?? p.package ?? "?";
      const ver = p.Version ?? p.version;
      rows.push([`${name}${ver ? "@" + ver : ""}`, asList(p.License ?? p.license ?? p.licenses ?? "NOASSERTION")]);
    }
    return rows;
  }
  if (j && typeof j === "object") {
    const vals = Object.values(j);
    // pnpm licenses list --json: { "<licence>": [ { name, versions } ] }
    if (vals.length && vals.every((v) => Array.isArray(v))) {
      for (const [lic, list] of Object.entries(j)) {
        for (const p of list) rows.push([`${p.name ?? "?"}${p.versions ? "@" + [].concat(p.versions).join(",") : ""}`, lic]);
      }
      return rows;
    }
    // license-checker: { "name@version": { licenses } }
    if (vals.length && vals.every((v) => v && typeof v === "object" && "licenses" in v)) {
      for (const [name, v] of Object.entries(j)) rows.push([name, asList(v.licenses)]);
      return rows;
    }
  }
  badInput("JSON shape not recognised (see the header of this script for supported tools)");
}

function fromText(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (line.includes("\t")) {
      const [name, lic] = line.split("\t");
      rows.push([name, lic ?? ""]);
    } else if (/^[^,\s]+,[^,]*,[^,]*$/.test(line)) {
      // go-licenses report: package,url,licence
      const [name, , lic] = line.split(",");
      rows.push([name, lic]);
    } else {
      rows.push(["-", line.trim()]);
    }
  }
  return rows;
}

let rows;
const trimmed = raw.trim();
if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
  let j;
  try { j = JSON.parse(trimmed); } catch (e) { badInput(`invalid JSON: ${e.message}`); }
  rows = fromJson(j);
} else {
  rows = fromText(raw);
}

// ---- output -----------------------------------------------------------------
const counts = { PASS: 0, FLAG: 0, "LEGAL-REVIEW": 0 };
let overall = "PASS";
const clean = (s) => String(s ?? "").replace(/[\t\r\n]+/g, " ");
for (const [name, lic] of rows) {
  const r = classifyExpr(lic);
  counts[r.verdict]++;
  if (RANK[r.verdict] > RANK[overall]) overall = r.verdict;
  if (onlyProblems && r.verdict === "PASS") continue;
  console.log([r.verdict, clean(name), clean(lic), r.cls, clean(r.note)].join("\t"));
}
console.log(`SUMMARY\tPASS\t${counts.PASS}`);
console.log(`SUMMARY\tFLAG\t${counts.FLAG}`);
console.log(`SUMMARY\tLEGAL-REVIEW\t${counts["LEGAL-REVIEW"]}`);
console.log(`OVERALL\t${rows.length ? overall : "PASS"}\t${rows.length} entries`);
process.exitCode = rows.length && overall !== "PASS" ? EXIT.FINDINGS : EXIT.OK;

#!/usr/bin/env node
// Compares a piece's current anatomy (its tagged sentences) with a suggested one
// (writing-anatomy's --json output), row by row, and lists the sentences behind each gap.
//
//   node scripts/diff.mjs --tags tagged.json --suggested suggested.json [--claudisms validate-output.txt] [--json]
//
// Exit codes: 0 no MAJOR gap, 1 at least one MAJOR gap or a tagging error, 2 usage, 3 runtime error, 4 limitation.

import { EXIT, checkNode, isMain, preflight, readText, safePath } from "./lib/preflight.mjs";

export const FAMILY = {
  HEADING: "frame", RITUAL: "frame", SIGNPOST: "frame",
  FACT: "inform", CONTEXT: "inform", DEFINITION: "inform", MECHANISM: "inform", NARRATION: "inform", DESCRIPTION: "inform",
  CLAIM: "argue", EXAMPLE: "argue", QUOTE: "argue", CONCESSION: "argue", TURN: "argue", QUESTION: "argue",
  VERDICT: "judge", OVERTURE: "judge",
  DIRECTIVE: "act", PROMISE: "act",
  DIALOGUE: "voice", ASIDE: "voice",
};

const r1 = (x) => Math.round(x * 10) / 10;
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// The current anatomy, measured from tagged units.
export function current(units) {
  const body = units.filter((u) => u.fn !== "HEADING" && u.fn !== "RITUAL");
  const words = units.reduce((a, u) => a + u.n, 0) || 1;
  const count = {};
  for (const u of body) count[u.fn] = (count[u.fn] || 0) + 1;
  const paras = {};
  for (const u of body) (paras[u.p] ||= []).push(u);
  const multi = Object.values(paras).filter((p) => p.length > 1);
  const endsVerdict = multi.filter((p) => p[p.length - 1].fn === "VERDICT").map((p) => p[p.length - 1]);
  let same = 0;
  for (let i = 1; i < body.length; i++) if (body[i].fn === body[i - 1].fn) same++;
  const lens = body.map((u) => u.n);
  const m = mean(lens);
  const sd = Math.sqrt(mean(lens.map((x) => (x - m) ** 2)));
  return {
    words,
    sentences: body.length,
    paragraphs: Object.keys(paras).length,
    sections: Math.max(0, units.filter((u) => u.fn === "HEADING").length - (units[0]?.fn === "HEADING" && units[0].p === 0 ? 1 : 0)),
    count,
    sentenceLength: r1(m),
    lengthVariety: Math.round((sd / (m || 1)) * 100) / 100,
    sentencesPerParagraph: r1(body.length / (Object.keys(paras).length || 1)),
    verdictsPer1k: r1((1000 * (count.VERDICT || 0)) / words),
    parasEndingVerdict: endsVerdict,
    multiParas: multi.length,
    runs: Math.round((100 * same) / Math.max(1, body.length - 1)),
  };
}

const sev = (gap, ok, minor) => (Math.abs(gap) <= ok ? "OK" : Math.abs(gap) <= minor ? "MINOR" : "MAJOR");

// Rows of suggested vs current. Job rows compare shares of sentences, so length differences cancel.
export function compare(units, suggested, claudisms = null) {
  const cur = current(units);
  const want = suggested.budget || {};
  const wantTotal = Object.values(want).reduce((a, b) => a + b, 0) || 1;
  const rows = [];
  const push = (measure, s, c, severity, note = "") => rows.push({ measure, suggested: s, current: c, severity, note });
  push("words", suggested.options.words, cur.words, sev((cur.words - suggested.options.words) / suggested.options.words, 0.1, 0.25));
  push("sentences per paragraph", suggested.options.sentencesPerParagraph, cur.sentencesPerParagraph, sev(cur.sentencesPerParagraph - suggested.options.sentencesPerParagraph, 1, 2));
  push("words per sentence", suggested.options.sentenceLength, cur.sentenceLength, sev(cur.sentenceLength - suggested.options.sentenceLength, 3, 6));
  push("length variety", suggested.options.lengthVariety, cur.lengthVariety, sev(cur.lengthVariety - suggested.options.lengthVariety, 0.1, 0.2));
  push("sections", suggested.numbers.sections, cur.sections, sev(cur.sections - suggested.numbers.sections, 1, 2));
  const vWant = want.VERDICT || 0, vHave = cur.count.VERDICT || 0;
  push("VERDICT (count)", vWant, vHave, vHave <= vWant ? "OK" : vHave - vWant === 1 ? "MINOR" : "MAJOR", vHave < vWant ? "fewer than budget is fine" : "");
  const oWant = want.OVERTURE || 0, oHave = cur.count.OVERTURE || 0;
  push("OVERTURE (count)", oWant, oHave, oHave <= oWant ? "OK" : "MAJOR");
  push("paragraphs ending on a verdict", 0, `${cur.parasEndingVerdict.length} of ${cur.multiParas}`, cur.parasEndingVerdict.length ? "MAJOR" : "OK");
  const jobs = [...new Set([...Object.keys(want), ...Object.keys(cur.count)])].filter((j) => j !== "VERDICT" && j !== "OVERTURE");
  for (const j of jobs.sort((a, b) => (want[b] || 0) - (want[a] || 0))) {
    const s = Math.round((100 * (want[j] || 0)) / wantTotal);
    const c = Math.round((100 * (cur.count[j] || 0)) / (cur.sentences || 1));
    const n = Math.abs((cur.count[j] || 0) - Math.round(((want[j] || 0) * cur.sentences) / wantTotal));
    push(`${j} (% of sentences)`, s, c, n <= 1 ? "OK" : sev(c - s, 5, 12));
  }
  const t = tells(cur, claudisms);
  rows.push(...t.rows);
  const flagged = units.filter((u) => u.fn === "VERDICT" || u.fn === "OVERTURE").map((u) => ({
    at: `p${u.p} s${u.s}`, fn: u.fn, endsParagraph: cur.parasEndingVerdict.includes(u), text: u.text,
  }));
  return { current: cur, rows, flagged, slop: t.slop, check: checkable(units) };
}

// Slop tells that hold for any form. Thresholds and their evidence: references/tells.md.
export const TELLS = { minSentences: 10, minCount: 2, verdictsPer1k: 3.7, endsVerdictShare: 10, overturesPer1k: 1, runsBelow: 30, varietyBelow: 0.33, claudismsPer1k: 5, claudismsMinWords: 300 };

export function tells(cur, claudisms = null) {
  const rows = [];
  const tooShort = cur.sentences < TELLS.minSentences;
  const grade = (bad) => (tooShort ? "INFO" : bad ? "MAJOR" : "OK");
  const note = tooShort ? `too short to judge (under ${TELLS.minSentences} sentences)` : "";
  const endsShare = cur.multiParas ? Math.round((100 * cur.parasEndingVerdict.length) / cur.multiParas) : 0;
  const ov1k = Math.round((10000 * (cur.count.OVERTURE || 0)) / cur.words) / 10;
  const voice = {
    "tell: verdicts per 1k": [`<= ${TELLS.verdictsPer1k}`, cur.verdictsPer1k, cur.verdictsPer1k > TELLS.verdictsPer1k],
    "tell: paragraphs ending on a verdict (%)": [`<= ${TELLS.endsVerdictShare}`, endsShare, endsShare > TELLS.endsVerdictShare && cur.parasEndingVerdict.length >= TELLS.minCount],
    "tell: overtures per 1k": [`<= ${TELLS.overturesPer1k}`, ov1k, ov1k > TELLS.overturesPer1k && (cur.count.OVERTURE || 0) >= TELLS.minCount],
    "tell: same job as the sentence before (%)": [`>= ${TELLS.runsBelow}`, cur.runs, cur.runs < TELLS.runsBelow],
  };
  const template = { "tell: length variety": [`>= ${TELLS.varietyBelow}`, cur.lengthVariety, cur.lengthVariety < TELLS.varietyBelow] };
  let v = 0, tp = 0;
  for (const [m, [want, have, bad]] of Object.entries(voice)) { rows.push({ measure: m, suggested: want, current: have, severity: grade(bad), note }); if (bad && !tooShort) v++; }
  for (const [m, [want, have, bad]] of Object.entries(template)) { rows.push({ measure: m, suggested: want, current: have, severity: grade(bad), note }); if (bad && !tooShort) tp++; }
  // One voice tell alone is common in real writing, so it is MINOR; two or more make it MAJOR.
  if (v === 1) for (const r of rows) if (r.measure in voice && r.severity === "MAJOR") r.severity = "MINOR";
  let w = false;
  if (claudisms) {
    const per1k = Math.round((10000 * claudisms.hits) / cur.words) / 10;
    const short = cur.words < TELLS.claudismsMinWords;
    w = !short && per1k > TELLS.claudismsPer1k;
    rows.push({ measure: "tell: claudism hits per 1k (no-claudisms)", suggested: `<= ${TELLS.claudismsPer1k}`, current: per1k, severity: short ? "INFO" : w ? "MAJOR" : "OK", note: short ? `too short to judge (under ${TELLS.claudismsMinWords} words)` : claudisms.checks.join(", ") });
  }
  const kinds = [v >= 2 && "voice", tp && "template", w && "word"].filter(Boolean);
  const slop = tooShort && !w ? "too short to judge" : kinds.length ? kinds.join(" and ") : "none";
  return { rows, slop };
}

// Reads no-claudisms' validate.mjs output: the SUMMARY block's non-zero checks.
export function parseClaudisms(text) {
  const at = text.indexOf("SUMMARY");
  if (at === -1) return null;
  const checks = [];
  let hits = 0;
  for (const line of text.slice(at).split(/\r?\n/)) {
    const m = line.match(/^\s+([a-z][a-z-]*)\s+(\d+)\s*$/);
    if (m && m[2] !== "0") { checks.push(`${m[1]} ${m[2]}`); hits += Number(m[2]); }
  }
  return { hits, checks };
}

// Sentences that state something a reader could check: numbers, names, quotes, citations.
export function checkable(units) {
  return units
    .filter((u) => ["FACT", "EXAMPLE", "QUOTE", "DEFINITION", "NARRATION", "CONTEXT"].includes(u.fn))
    .filter((u) => /\d/.test(u.text) || /["“]/.test(u.text) || /\s\p{Lu}[\p{Ll}\p{Lu}]+/u.test(u.text.slice(1)))
    .map((u) => ({ at: `p${u.p} s${u.s}`, text: u.text }));
}

export function validate(units) {
  return units.filter((u) => !(u.fn in FAMILY)).map((u) => `p${u.p} s${u.s}: ${u.fn === null ? "untagged" : `unknown job ${u.fn}`}`);
}

function main() {
  preflight(checkNode(18));
  const args = process.argv.slice(2);
  let tags, suggested, claudismsFile, json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--tags") tags = args[++i];
    else if (args[i] === "--suggested") suggested = args[++i];
    else if (args[i] === "--json") json = true;
    else if (args[i] === "--claudisms") claudismsFile = args[++i];
    else {
      console.error(`unknown argument: ${args[i]}\nusage: node scripts/diff.mjs --tags tagged.json --suggested suggested.json [--claudisms validate-output.txt] [--json]`);
      process.exit(EXIT.USAGE);
    }
  }
  if (!tags || !suggested) {
    console.error("usage: node scripts/diff.mjs --tags tagged.json --suggested suggested.json [--claudisms validate-output.txt] [--json]");
    process.exit(EXIT.USAGE);
  }
  let units, want;
  try {
    units = JSON.parse(readText(safePath(tags))).units;
    want = JSON.parse(readText(safePath(suggested)));
  } catch (e) {
    console.error(`cannot read input: ${e.message}`);
    process.exit(EXIT.RUNTIME);
  }
  if (!Array.isArray(units) || !want.budget || !want.options || !want.numbers) {
    console.error("--tags needs measure.mjs --out output with every fn filled; --suggested needs writing-anatomy --json output");
    process.exit(EXIT.USAGE);
  }
  const bad = validate(units);
  if (bad.length) {
    for (const b of bad) console.log(`TAG ${b}`);
    console.log(`RESULT: ${bad.length} sentence(s) need a valid job before the diff can run`);
    process.exit(EXIT.FINDINGS);
  }
  let claudisms = null;
  if (claudismsFile !== undefined) {
    try {
      claudisms = parseClaudisms(readText(safePath(claudismsFile)));
    } catch (e) {
      console.error(`cannot read ${claudismsFile}: ${e.message}`);
      process.exit(EXIT.RUNTIME);
    }
    if (!claudisms) {
      console.error(`${claudismsFile} has no SUMMARY block: save the full output of no-claudisms' validate.mjs`);
      process.exit(EXIT.USAGE);
    }
  }
  const res = compare(units, want, claudisms);
  if (json) {
    process.stdout.write(JSON.stringify({ ...res, current: { ...res.current, parasEndingVerdict: res.current.parasEndingVerdict.map((u) => `p${u.p} s${u.s}`) } }, null, 2) + "\n");
  } else {
    console.log("SEVERITY\tMEASURE\tSUGGESTED\tCURRENT\tNOTE");
    for (const row of res.rows) console.log([row.severity, row.measure, row.suggested, row.current, row.note].join("\t"));
    for (const f of res.flagged) console.log(`FLAG ${f.at} ${f.fn}${f.endsParagraph ? " (ends paragraph)" : ""}: ${f.text}`);
    for (const c of res.check) console.log(`CHECK ${c.at}: ${c.text}`);
    console.log(`SLOP: ${res.slop}`);
  }
  const major = res.rows.filter((x) => x.severity === "MAJOR").length;
  const minor = res.rows.filter((x) => x.severity === "MINOR").length;
  if (!json) console.log(`RESULT: ${major} major, ${minor} minor`);
  process.exit(major ? EXIT.FINDINGS : EXIT.OK);
}

if (isMain(import.meta.url)) main();

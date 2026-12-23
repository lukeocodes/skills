#!/usr/bin/env node
// Measures a piece of writing: words, sentences, paragraphs, the numbers writing-anatomy matches
// forms on, and the author's voice markers. Writes the sentences out for tagging.
//
//   node scripts/measure.mjs <file> [--out units.json]
//   node scripts/measure.mjs <file> --baseline units.json     (voice drift against an earlier run)
//
// Exit codes: 0 ok, 1 voice drift found (with --baseline), 2 usage, 3 runtime error, 4 limitation.

import { writeFileSync } from "node:fs";
import { EXIT, checkNode, isMain, preflight, readText, safePath } from "./lib/preflight.mjs";
import { measure, parse } from "./lib/text.mjs";

const USAGE = "usage: node scripts/measure.mjs <file> [--out units.json] [--baseline units.json]";

// Voice markers that moved more than the allowed amount. Small counts get an absolute allowance.
export function drift(before, after) {
  const rows = [];
  const check = (name, a, b, absolute) => {
    const moved = Math.abs(b - a);
    const allowed = Math.max(absolute, Math.abs(a) * 0.25);
    rows.push({ name, before: a, after: b, ok: moved <= allowed });
  };
  check("sentenceLength", before.sentenceLength, after.sentenceLength, 3);
  check("contractionsPer1k", before.contractionsPer1k, after.contractionsPer1k, 3);
  check("firstPersonPer1k", before.firstPersonPer1k, after.firstPersonPer1k, 3);
  check("secondPersonPer1k", before.secondPersonPer1k, after.secondPersonPer1k, 3);
  check("exclamations", before.exclamations, after.exclamations, 1);
  const top = (v) => v.topOpeners.map((x) => x.split(" ")[0]);
  const kept = top(before).filter((w) => top(after).includes(w)).length;
  rows.push({ name: "topOpenersKept", before: top(before).length, after: kept, ok: kept >= Math.min(3, top(before).length) });
  return rows;
}

function main() {
  preflight(checkNode(18));
  const args = process.argv.slice(2);
  let file, out, baseline;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out") out = args[++i];
    else if (args[i] === "--baseline") baseline = args[++i];
    else if (args[i].startsWith("--")) {
      console.error(`unknown option: ${args[i]}\n${USAGE}`);
      process.exit(EXIT.USAGE);
    } else if (!file) file = args[i];
    else {
      console.error(`unexpected argument: ${args[i]}\n${USAGE}`);
      process.exit(EXIT.USAGE);
    }
  }
  if (!file || (out !== undefined && !out) || (baseline !== undefined && !baseline)) {
    console.error(USAGE);
    process.exit(EXIT.USAGE);
  }
  let text;
  try {
    text = readText(safePath(file));
  } catch (e) {
    console.error(`cannot read ${file}: ${e.message}`);
    process.exit(EXIT.RUNTIME);
  }
  const units = parse(text);
  if (!units.some((u) => !u.heading)) {
    console.error(`no sentences found in ${file}`);
    process.exit(EXIT.USAGE);
  }
  const m = measure(units);
  const f = m.features, v = m.voice;
  console.log(`WORDS ${m.words}  SENTENCES ${m.sentences}  PARAGRAPHS ${m.paragraphs}  HEADINGS ${m.headings}`);
  console.log(`FEATURES words/sentence ${f.sentenceLength}  variety ${f.lengthVariety}  sentences/paragraph ${f.sentencesPerParagraph}  headings/1k ${f.headingsPer1k}  quotes/1k ${f.quotesPer1k}  questions/1k ${f.questionsPer1k}  and-but-so openers ${f.conjunctionOpeners}%`);
  console.log(`VOICE length ${v.sentenceLength} (${v.shortest}-${v.longest})  contractions/1k ${v.contractionsPer1k}  I-we/1k ${v.firstPersonPer1k}  you/1k ${v.secondPersonPer1k}  exclamations ${v.exclamations}  openers ${v.topOpeners.join(", ")}`);

  if (out !== undefined) {
    const path = safePath(out);
    const doc = { file, measure: m, units: units.map((u) => ({ ...u, fn: u.heading ? "HEADING" : null })) };
    try {
      writeFileSync(path, JSON.stringify(doc, null, 1) + "\n", "utf8");
    } catch (e) {
      console.error(`cannot write ${path}: ${e.message}`);
      process.exit(EXIT.RUNTIME);
    }
    console.log(`WROTE ${path}`);
  }

  if (baseline !== undefined) {
    let before;
    try {
      before = JSON.parse(readText(safePath(baseline))).measure.voice;
    } catch (e) {
      console.error(`cannot read baseline ${baseline}: ${e.message}`);
      process.exit(EXIT.RUNTIME);
    }
    const rows = drift(before, v);
    for (const row of rows) console.log(`${row.ok ? "KEPT " : "DRIFT"} ${row.name} ${row.before} -> ${row.after}`);
    if (rows.some((row) => !row.ok)) process.exit(EXIT.FINDINGS);
  }
}

if (isMain(import.meta.url)) main();

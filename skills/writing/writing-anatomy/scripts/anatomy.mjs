#!/usr/bin/env node
// Designs a writing anatomy from a measured form and prints the prompt that asks an agent to follow it.
//
//   node scripts/anatomy.mjs --list
//   node scripts/anatomy.mjs --bounds --words 1200
//   node scripts/anatomy.mjs --match measured.json     (forms nearest to a measured piece)
//   node scripts/anatomy.mjs --form blog --words 1200 --subject "..." --reader "..." --question "..."
//                            [--sections N] [--paragraph N] [--length N] [--variety N]
//                            [--inform N] [--argue N] [--act N] [--voice N]
//                            [--quotes N] [--questions N] [--verdicts N] [--verdict-place end|open|quote]
//                            [--answer first|para|end] [--ending stop|verdict|act|coda] [--close fact|turn|free]
//                            [--overture] [--fragments|--no-fragments] [--you|--no-you] [--we|--no-we]
//                            [--json] [--out FILE]
//
// Exit codes: 0 ok, 2 usage, 3 runtime error, 4 limitation. Values outside their limits are
// clamped, with a NOTE line on stderr for each.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EXIT, checkNode, isMain, preflight, readText, safePath } from "./lib/preflight.mjs";
import { CHOICES, bounds, defaults, design, match } from "./lib/anatomy.mjs";

const PRESETS_FILE = fileURLToPath(new URL("../references/presets.json", import.meta.url));

const NUMBER = {
  words: "words", sections: "sections", paragraph: "sentencesPerParagraph", length: "sentenceLength", variety: "lengthVariety",
  quotes: "quotes", questions: "questions", verdicts: "verdicts",
  inform: "mix.inform", argue: "mix.argue", act: "mix.act", voice: "mix.voice",
};
const TEXT = { subject: "subject", reader: "reader", question: "question", form: "form", out: "out", match: "match" };
const CHOICE = { "verdict-place": "verdictPlace", answer: "answer", ending: "ending", close: "close" };
const FLAG = { overture: "overture", fragments: "fragments", you: "you", we: "we" };
const MODE = ["list", "bounds", "json", "help"];

const USAGE = `usage: node scripts/anatomy.mjs --list
       node scripts/anatomy.mjs --bounds --words N
       node scripts/anatomy.mjs --match FILE
       node scripts/anatomy.mjs --form ID --words N [--subject T] [--reader T] [--question T] [options] [--json] [--out FILE]
options: --sections --paragraph --length --variety --inform --argue --act --voice --quotes --questions --verdicts (numbers)
         --verdict-place ${CHOICES.verdictPlace.join("|")}  --answer ${CHOICES.answer.join("|")}  --ending ${CHOICES.ending.join("|")}  --close ${CHOICES.close.join("|")}
         --overture  --fragments|--no-fragments  --you|--no-you  --we|--no-we`;

function usage(msg) {
  if (msg) console.error(msg);
  console.error(USAGE);
  process.exit(EXIT.USAGE);
}

export function parseArgs(argv) {
  const out = { mode: {}, set: {}, text: {} };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (!raw.startsWith("--")) return { error: `unexpected argument: ${raw}` };
    const eq = raw.indexOf("=");
    let key = eq === -1 ? raw.slice(2) : raw.slice(2, eq);
    const inline = eq === -1 ? undefined : raw.slice(eq + 1);
    const value = () => {
      if (inline !== undefined) return inline;
      if (i + 1 >= argv.length) return undefined;
      return argv[++i];
    };
    if (MODE.includes(key)) out.mode[key] = true;
    else if (key in FLAG) out.set[FLAG[key]] = true;
    else if (key.startsWith("no-") && key.slice(3) in FLAG && key !== "no-overture") out.set[FLAG[key.slice(3)]] = false;
    else if (key === "no-overture") out.set.overture = false;
    else if (key in NUMBER) {
      const v = value();
      const n = Number(v);
      if (v === undefined || v === "" || !Number.isFinite(n)) return { error: `--${key} needs a number` };
      out.set[NUMBER[key]] = n;
    } else if (key in CHOICE) {
      const v = value();
      if (!CHOICES[CHOICE[key]].includes(v)) return { error: `--${key} must be one of ${CHOICES[CHOICE[key]].join(", ")}` };
      out.set[CHOICE[key]] = v;
    } else if (key in TEXT) {
      const v = value();
      if (v === undefined) return { error: `--${key} needs a value` };
      out.text[TEXT[key]] = v;
    } else return { error: `unknown option: --${key}` };
  }
  return out;
}

// Applies parsed settings on top of a preset's defaults.
export function optionsFor(preset, parsed) {
  const words = parsed.set.words ?? 1200;
  const o = defaults(preset, words);
  o.words = words;
  for (const [k, v] of Object.entries(parsed.set)) {
    if (k.startsWith("mix.")) o.mix[k.slice(4)] = v;
    else o[k] = v;
  }
  for (const k of ["subject", "reader", "question"]) if (parsed.text[k] !== undefined) o[k] = parsed.text[k];
  if (parsed.set.ending === "verdict" && parsed.set.verdicts === undefined && o.verdicts === 0) o.verdicts = 1;
  return o;
}

function loadPresets() {
  try {
    return JSON.parse(readText(PRESETS_FILE)).presets;
  } catch (e) {
    console.error(`cannot read ${PRESETS_FILE}: ${e.message}`);
    process.exit(EXIT.RUNTIME);
  }
}

function main() {
  preflight(checkNode(18));
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) usage(parsed.error);
  if (parsed.mode.help) {
    console.log(USAGE);
    return;
  }
  const presets = loadPresets();

  if (parsed.mode.list) {
    console.log("FORM\tLABEL\tMEASURED WORDS\tWORDS/SENTENCE\tSENTENCES/PARAGRAPH\tVERDICTS/1K");
    for (const [id, p] of Object.entries(presets))
      console.log([id, p.label, p.measured.words, p.sentenceLength, p.sentencesPerParagraph, p.verdictsPer1k].join("\t"));
    return;
  }
  if (parsed.text.match !== undefined) {
    let doc;
    try {
      doc = JSON.parse(readText(safePath(parsed.text.match)));
    } catch (e) {
      console.error(`cannot read ${parsed.text.match}: ${e.message}`);
      process.exit(EXIT.RUNTIME);
    }
    const features = doc.measure?.features ?? doc.features ?? doc;
    const rows = match(features, presets);
    if (parsed.mode.json) process.stdout.write(JSON.stringify(rows, null, 2) + "\n");
    else {
      console.log("FORM\tDISTANCE\tLABEL");
      for (const r of rows) console.log([r.form, r.distance, r.label].join("\t"));
    }
    return;
  }
  if (parsed.mode.bounds) {
    const w = parsed.set.words;
    if (w === undefined) usage("--bounds needs --words");
    const b = bounds(Math.max(150, Math.min(6000, Math.round(w))));
    console.log(`words ${w}: sections 0-${b.sections}, quotes 0-${b.quotes}, questions 0-${b.questions}, verdicts 0-${b.verdicts}`);
    return;
  }

  const id = parsed.text.form;
  if (!id) usage("--form is required (see --list)");
  const preset = presets[id];
  if (!preset) usage(`unknown form: ${id}. Forms: ${Object.keys(presets).join(", ")}`);

  const result = design(optionsFor(preset, parsed), preset);
  for (const n of result.notes) console.error(`NOTE: ${n}`);
  const text = parsed.mode.json ? JSON.stringify({ form: id, ...result }, null, 2) + "\n" : result.prompt;
  if (parsed.text.out !== undefined) {
    const file = safePath(parsed.text.out);
    try {
      writeFileSync(file, text, "utf8");
    } catch (e) {
      console.error(`cannot write ${file}: ${e.message}`);
      process.exit(EXIT.RUNTIME);
    }
    console.log(`WROTE ${file}`);
  } else process.stdout.write(text);
}

if (isMain(import.meta.url)) main();

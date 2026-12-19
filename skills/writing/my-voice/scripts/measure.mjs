#!/usr/bin/env node
// Measures writing samples per register.
//
// Usage: node measure.mjs [samples.jsonl ...]   (reads stdin when no file is given)
//   Each line: {"register": "dm", "text": "...", "source": "..."}
// Registers: dm, public-channel, private-channel, publication, formal.
//
// Prints one JSON object per register, keyed by register name. Each object
// is what goes in that register's `<register>.measured` block.
//
// Exit: 0 = printed, 2 = usage error or a line that is not JSON, 4 = this environment cannot run it.

import { existsSync, readFileSync } from "node:fs";
import { checkNode, isMain, preflight, readText, safePath, splitLines } from "./lib/preflight.mjs";

export const REGISTERS = ["dm", "public-channel", "private-channel", "publication", "formal"];

const SIGNOFF = /^(cheers|thanks|thank you|best|regards|kind regards|best regards|many thanks|ta|thx|speak soon|talk soon|all the best|sincerely)[,!. ]*([a-z]+)?$/i;
const GREETING = /^(hi|hey|hello|dear|morning|good (morning|afternoon|evening)|yo|hiya)\b/i;
const EMOJI = /\p{Extended_Pictographic}/gu;
const CONTRACTION = /\b\w+'(s|re|ve|ll|d|t|m)\b/gi;

export function sentences(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, "x")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /\w/.test(s));
}

export function words(text) {
  return (text.match(/[\p{L}\p{N}'_-]+/gu) || []).length;
}

function stats(nums) {
  if (nums.length === 0) return { mean: 0, sd: 0, p10: 0, p90: 0 };
  const sorted = [...nums].sort((a, b) => a - b);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const sd = Math.sqrt(nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  return { mean: +mean.toFixed(1), sd: +sd.toFixed(1), p10: at(0.1), p90: at(0.9) };
}

const per100 = (n, w) => (w === 0 ? 0 : +((n / w) * 100).toFixed(2));
const share = (n, d) => (d === 0 ? 0 : +(n / d).toFixed(2));

export function measure(texts) {
  let w = 0, contractions = 0, emoji = 0, emDash = 0, excl = 0, quest = 0;
  let lowerStart = 0, signoff = 0, greeting = 0, bullets = 0, lines = 0;
  const sentLens = [], msgLens = [], openers = {};
  for (const t of texts) {
    const body = t.trim();
    if (!body) continue;
    const bw = words(body);
    w += bw;
    msgLens.push(bw);
    for (const s of sentences(body)) sentLens.push(words(s));
    contractions += (body.match(CONTRACTION) || []).length;
    emoji += (body.match(EMOJI) || []).length;
    emDash += (body.match(/\u2014/g) || []).length;
    excl += (body.match(/!/g) || []).length;
    quest += (body.match(/\?/g) || []).length;
    const first = body.match(/^[^\p{L}]*(\p{L})/u);
    if (first && first[1] === first[1].toLowerCase()) lowerStart++;
    const ls = body.split("\n").map((l) => l.trim()).filter(Boolean);
    lines += ls.length;
    bullets += ls.filter((l) => /^([-*+]|\d+\.)\s/.test(l)).length;
    if (SIGNOFF.test(ls[ls.length - 1] || "")) signoff++;
    if (GREETING.test(ls[0] || "")) greeting++;
    const op = (ls[0] || "").toLowerCase().split(/\s+/).slice(0, 2).join(" ").replace(/[^\p{L}\p{N} ']/gu, "");
    if (op) openers[op] = (openers[op] || 0) + 1;
  }
  const n = msgLens.length;
  return {
    samples: n,
    words: w,
    message_words: stats(msgLens),
    sentence_words: stats(sentLens),
    contractions_per_100w: per100(contractions, w),
    emoji_per_100w: per100(emoji, w),
    em_dash_per_100w: per100(emDash, w),
    exclamations_per_100w: per100(excl, w),
    questions_per_100w: per100(quest, w),
    lowercase_start_share: share(lowerStart, n),
    greeting_share: share(greeting, n),
    signoff_share: share(signoff, n),
    bullet_line_share: share(bullets, lines),
    top_openers: Object.entries(openers)
      .filter(([, c]) => c > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([o, c]) => `${o} (${c})`),
  };
}

// Reads JSONL sample lines from the given files, or from stdin when there are none.
// Exits 2 on a missing file or a line that is not JSON.
export function readSamples(files) {
  const out = [];
  const sources = files.length ? files : [null];
  for (const f of sources) {
    if (f !== null && !existsSync(f)) {
      console.error(`no such file: ${f}`);
      process.exit(2);
    }
    const text = f === null ? readFileSync(0, "utf8").replace(/^\uFEFF/, "") : readText(safePath(f));
    splitLines(text).forEach((line, i) => {
      if (!line.trim()) return;
      try {
        out.push(JSON.parse(line));
      } catch {
        console.error(`${f || "stdin"} line ${i + 1} is not JSON: ${line.slice(0, 80)}`);
        process.exit(2);
      }
    });
  }
  return out;
}

if (isMain(import.meta.url)) {
  preflight(checkNode(18));
  const byReg = {};
  for (const s of readSamples(process.argv.slice(2))) {
    if (!REGISTERS.includes(s.register)) {
      console.error(`skipping unknown register "${s.register}"`);
      continue;
    }
    (byReg[s.register] ||= []).push(s.text);
  }
  const out = {};
  for (const r of REGISTERS) if (byReg[r]) out[r] = measure(byReg[r]);
  console.log(JSON.stringify(out, null, 2));
}

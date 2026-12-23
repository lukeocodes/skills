// Splits prose (plain text or Markdown) into headings, paragraphs and sentences, and measures it.
// Pure functions, built-ins only.

const ABBREV = new Set([
  "mr", "mrs", "ms", "dr", "st", "jr", "sr", "vs", "etc", "e.g", "i.e", "u.s", "u.k", "a.m", "p.m", "inc", "ltd", "co",
  "no", "fig", "col", "lt", "maj", "gen", "gov", "sen", "rep", "prof", "capt", "sgt", "mt", "approx", "dept", "est", "vol",
  "v", "cir", "supp", "ct", "id", "pp", "corp", "assn",
]);
const CONJ = new Set(["and", "but", "or", "so", "yet", "nor"]);
const CONTRACTION_ENDS = ["n't", "'re", "'ve", "'ll", "'d", "'m"];
const CONTRACTION_WORDS = new Set(["it's", "that's", "there's", "here's", "what's", "let's", "who's", "he's", "she's", "where's"]);
const FIRST = new Set(["i", "me", "my", "mine", "we", "us", "our", "ours"]);
const SECOND = new Set(["you", "your", "yours"]);

export const words = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
const norm = (w) => w.toLowerCase().replace(/[‘’]/g, "'").replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "");

// Removes front matter, code, HTML comments, images and link targets. Keeps the visible text.
export function clean(md) {
  let t = md.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  if (t.startsWith("---\n")) {
    const end = t.indexOf("\n---", 4);
    if (end !== -1) t = t.slice(t.indexOf("\n", end + 4) + 1);
  }
  t = t.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, "");
  t = t.replace(/<!--[\s\S]*?-->/g, "");
  t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  t = t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  return t;
}

// Ends a sentence at . ! ? (plus closing quotes or brackets) followed by space and a capital,
// digit or opening quote, unless the word before is an abbreviation or a single initial.
export function sentences(paragraph) {
  const out = [];
  const t = paragraph.trim();
  let start = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    let j = i + 1;
    while (j < t.length && "\"'”’)]".includes(t[j])) j++;
    if (j < t.length && !/\s/.test(t[j])) continue;
    let k = j;
    while (k < t.length && /\s/.test(t[k])) k++;
    if (k < t.length && !/[\p{Lu}\p{N}"'“‘(\[]/u.test(t[k])) continue;
    if (ch === ".") {
      const before = t.slice(start, i).split(/\s+/).pop() || "";
      const w = before.toLowerCase().replace(/^[("'“‘]+/, "");
      if (ABBREV.has(w) || /^\p{Lu}$/u.test(before) || /^(\p{L}\.)+\p{L}$/u.test(before)) continue;
    }
    const s = t.slice(start, j).trim();
    if (s) out.push(s);
    start = k;
    i = k - 1;
  }
  const rest = t.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

const isHeadingLine = (line) => /^#{1,6}\s/.test(line);
// A short line with no closing punctuation that starts with a letter and is mostly words.
// Formulas, prices and code-like lines are not subheads.
const looksLikeSubhead = (block) => {
  const s = block.trim();
  if (block.includes("\n") || /[.!?:;,"”]$/.test(s) || !/^\p{L}/u.test(s)) return false;
  const n = words(s).length;
  const letters = (s.match(/[\p{L}\s]/gu) || []).length;
  return n > 0 && n <= 14 && letters / s.length >= 0.8;
};

// Units in reading order: { p, s, n, text, heading }. Paragraph 0 is the title when there is one.
export function parse(md) {
  const blocks = [];
  for (const raw of clean(md).split(/\n\s*\n/)) {
    const lines = raw.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() && !/^\s*\|/.test(l) && !/^\s*([-*_]\s*){3,}$/.test(l));
    if (!lines.length) continue;
    let para = [];
    const flush = () => {
      if (para.length) blocks.push({ text: para.join(" ").replace(/\s+/g, " ").trim(), heading: false });
      para = [];
    };
    for (const line of lines) {
      const l = line.replace(/^\s*>\s?/, "");
      if (isHeadingLine(l)) {
        flush();
        blocks.push({ text: l.replace(/^#+\s*/, "").replace(/\s*#+$/, "").trim(), heading: true });
      } else if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
        flush();
        para.push(l.replace(/^\s*([-*+]|\d+[.)])\s+/, ""));
        flush();
      } else para.push(l.trim());
    }
    flush();
  }
  for (const b of blocks) if (!b.heading && looksLikeSubhead(b.text)) b.heading = true;
  const units = [];
  let p = blocks.length && blocks[0].heading ? 0 : 1;
  for (const b of blocks) {
    if (b.heading) units.push({ p, s: 1, n: words(b.text).length, text: b.text, heading: true });
    else sentences(b.text).forEach((text, i) => units.push({ p, s: i + 1, n: words(text).length, text, heading: false }));
    p++;
  }
  return units;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};
const r = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const hasQuote = (s) => /["“][^"”]{0,400}["”]/.test(s) && words((s.match(/["“]([^"”]*)["”]/) || ["", ""])[1]).length >= 4;

// The numbers writing-anatomy matches on, plus the author's voice markers.
export function measure(units) {
  const body = units.filter((u) => !u.heading);
  const heads = units.filter((u) => u.heading);
  const all = units.flatMap((u) => words(u.text));
  const total = all.length || 1;
  const lens = body.map((u) => u.n);
  const paras = new Set(body.map((u) => u.p)).size || 1;
  const titled = units.length && units[0].heading && units[0].p === 0;
  const per1k = (x) => r((1000 * x) / total);
  const bodyWords = body.flatMap((u) => words(u.text)).map(norm);
  const contractions = bodyWords.filter((w) => CONTRACTION_WORDS.has(w) || CONTRACTION_ENDS.some((e) => w.endsWith(e))).length;
  const openers = {};
  for (const u of body) {
    const w = norm(words(u.text)[0] || "");
    if (w) openers[w] = (openers[w] || 0) + 1;
  }
  return {
    words: total,
    sentences: body.length,
    paragraphs: paras,
    headings: heads.length,
    features: {
      sentenceLength: r(mean(lens)),
      lengthVariety: r(sd(lens) / (mean(lens) || 1), 2),
      sentencesPerParagraph: r(body.length / paras),
      headingsPer1k: per1k(Math.max(0, heads.length - (titled ? 1 : 0))),
      quotesPer1k: per1k(body.filter((u) => hasQuote(u.text)).length),
      questionsPer1k: per1k(body.filter((u) => /\?["'”’)]*$/.test(u.text)).length),
      conjunctionOpeners: Math.round((100 * body.filter((u) => CONJ.has(norm(words(u.text)[0] || ""))).length) / (body.length || 1)),
    },
    voice: {
      sentenceLength: r(mean(lens)),
      shortest: lens.length ? Math.min(...lens) : 0,
      longest: lens.length ? Math.max(...lens) : 0,
      contractionsPer1k: per1k(contractions),
      firstPersonPer1k: per1k(bodyWords.filter((w) => FIRST.has(w)).length),
      secondPersonPer1k: per1k(bodyWords.filter((w) => SECOND.has(w)).length),
      exclamations: body.filter((u) => /![\"'”’)]*$/.test(u.text)).length,
      topOpeners: Object.entries(openers).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w, c]) => `${w} ${c}`),
    },
  };
}

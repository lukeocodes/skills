#!/usr/bin/env node
// Checks one page for passages an answer engine can lift and cite on their own.
//
// Usage: aeo-check.mjs <page.md|page.html>
//
// Prints `INFO`, `HIT` and `NOTE` lines, then a summary. Exits 1 on any HIT, 2 on bad usage,
// 4 when this environment cannot run it (old Node).
// Word-count limits here are this skill's working targets. No answer engine publishes them.

import { homedir, tmpdir } from "node:os";
import { resolve, sep } from "node:path";
import { checkNode, preflight } from "./lib/preflight.mjs";
import { loadPage, words, norm, ldNodes, typesOf, reporter, args, requireFile } from "./page.mjs";

preflight(checkNode(18));

const { pos } = args(process.argv.slice(2));
if (!pos[0]) {
  console.error("usage: aeo-check.mjs <page.md|page.html>");
  process.exit(2);
}
const file = resolve(pos[0]);
if (!(file.startsWith(process.cwd() + sep) || file.startsWith(homedir() + sep) || file.startsWith(tmpdir() + sep))) { console.error("aeo-check: path outside the current, home or temp folder"); process.exit(2); }
requireFile(file);
const page = loadPage(file);
const r = reporter("aeo-check");
const B = page.blocks;
const cut = (s, n = 60) => (s.length > n ? s.slice(0, n) + "..." : s);

const QWORD = /^(what|how|why|when|where|which|who|whom|whose|can|could|does|do|did|is|are|was|were|should|will|would|has|have)\b/i;
const isQuestion = (t) => /\?\s*$/.test(t) || QWORD.test(t.trim());
const PREAMBLE =
  /^(in this (article|post|guide|tutorial|piece)|this (article|post|guide|tutorial) (will|explains|covers|looks|walks)|today,? (we|i)\b|have you ever|are you (looking|wondering|struggling)|welcome to|let'?s (take a look|look at|dive|explore|start)|when it comes to|in today'?s|before we (begin|start|dive))/i;
const BACKREF =
  /\b(as (mentioned|noted|discussed|described|shown|explained|covered|stated|seen) (above|earlier|before|previously|below)|see (above|below)|the above|mentioned (earlier|above)|in the (previous|last|next) section|as we('ve| have)? (said|seen|discussed)|refer(ring)? back to)\b/i;
const PRONOUN_START = /^(it|this|that|these|those|they|he|she)\b/i;

// ---------- opening answer passage
const h1Index = B.findIndex((b) => b.type === "heading" && b.level === 1);
const start = h1Index === -1 ? 0 : h1Index + 1;
let opening = null;
for (let i = start; i < B.length; i++) {
  if (B[i].type === "heading" && B[i].level === 1) continue;
  if (B[i].type === "heading") break;
  if (B[i].type === "paragraph") {
    opening = B[i];
    break;
  }
}
if (!opening) r.hit("opening.missing", "no paragraph between the title and the first section heading. Open with the answer");
else {
  const n = words(opening.text).length;
  r.info("opening", `${n} words: "${cut(opening.text, 80)}"`);
  if (PREAMBLE.test(opening.text.trim())) r.hit("opening.preamble", "opens with set-up, not the answer. Start with the answer itself");
  if (n > 80) r.hit("opening.long", `${n} words. Keep the answer passage to 80 words or fewer; move detail to the body`);
  if (n < 15) r.hit("opening.short", `${n} words. Too short to stand alone as an answer`);
  if (PRONOUN_START.test(opening.text.trim())) r.hit("opening.pronoun", "starts with a pronoun. Name the subject so the passage stands alone");
}

// ---------- sections
const sections = [];
B.forEach((b, i) => {
  if (b.type === "heading" && b.level >= 2) {
    const body = [];
    for (let j = i + 1; j < B.length && !(B[j].type === "heading" && B[j].level <= b.level); j++) body.push(B[j]);
    sections.push({ heading: b, body, direct: body.filter((x) => x.section === b.section) });
  }
});
const qs = sections.filter((s) => s.heading.level <= 3 && isQuestion(s.heading.text));
r.info("question-headings", `${qs.length} of ${sections.filter((s) => s.heading.level <= 3).length} H2/H3`);
if (sections.length >= 3 && qs.length === 0)
  r.note("headings.no-questions", "no question-shaped H2/H3. Check whether a reader's question is the natural frame for any section");
for (const s of qs) {
  if (/\?\s*$/.test(s.heading.text) === false && /^(how|what|why)\s+to\b/i.test(s.heading.text) === false && QWORD.test(s.heading.text))
    r.note("question.mark", `"${s.heading.text}" reads as a question but has no question mark`);
  const first = s.direct[0];
  if (!first) {
    r.hit("question.no-answer", `"${cut(s.heading.text)}" has no text under it`);
    continue;
  }
  if (first.type !== "paragraph") r.note("question.lead", `"${cut(s.heading.text)}" opens with a ${first.type}. Put a one or two sentence answer first`);
  else {
    const n = words(first.text).length;
    if (n > 80) r.hit("question.long-answer", `"${cut(s.heading.text)}": first paragraph is ${n} words. Answer in 80 or fewer, then expand`);
    if (PRONOUN_START.test(first.text.trim())) r.note("question.pronoun", `"${cut(s.heading.text)}": answer starts with a pronoun. Name the subject`);
  }
}
for (const s of sections) {
  const first = s.direct.find((x) => x.type === "paragraph");
  if (first && !isQuestion(s.heading.text) && PRONOUN_START.test(first.text.trim()))
    r.note("section.pronoun", `"${cut(s.heading.text)}": first sentence starts with a pronoun. Name the subject`);
}

// ---------- back-references anywhere
for (const b of B) {
  const m = b.text.match(BACKREF);
  if (m && b.type !== "heading") r.hit("passage.backref", `"${m[0]}" in "${cut(b.text)}". Restate the point; a quoted passage has no "above"`);
}

// ---------- FAQ
const faq = sections.find((s) => /^(faqs?|frequently asked questions|common questions|questions and answers|q ?& ?a)\b/i.test(s.heading.text.trim()));
let faqQuestions = [];
if (faq) {
  const items = [];
  let cur = null;
  for (const b of faq.body) {
    if (b.type === "heading") {
      cur = { q: b.text, a: [] };
      items.push(cur);
    } else if (cur) cur.a.push(b.text);
  }
  if (!items.length) r.note("faq.format", "FAQ section has no question sub-headings. Put each question in its own H3 so it can be parsed");
  r.info("faq", `${items.length} questions`);
  const seenQ = new Set();
  for (const it of items) {
    faqQuestions.push(it.q);
    const n = words(it.a.join(" ")).length;
    if (!/\?\s*$/.test(it.q)) r.note("faq.question-mark", `"${cut(it.q)}" has no question mark`);
    if (n < 20 || n > 120) r.hit("faq.answer-length", `"${cut(it.q)}": ${n} words. Answers must be 20 to 120 words (aim for 40 to 80)`);
    else if (n < 40 || n > 80) r.note("faq.answer-length", `"${cut(it.q)}": ${n} words. Aim for 40 to 80`);
    const k = norm(it.q);
    if (seenQ.has(k)) r.hit("faq.duplicate", `"${cut(it.q)}" asked twice`);
    seenQ.add(k);
    const firstA = (it.a[0] || "").trim();
    if (PRONOUN_START.test(firstA)) r.note("faq.pronoun", `"${cut(it.q)}": answer starts with a pronoun. Name the subject`);
  }
} else r.info("faq", "none");

// ---------- tables
r.info("tables", String(page.tables));
for (const s of sections) {
  if (/\b(vs\.?|versus|compar\w*|alternatives?|differences?|options)\b/i.test(s.heading.text) && !s.body.some((b) => b.type === "table"))
    r.note("table.missing", `"${cut(s.heading.text)}" compares things but has no table. Use one if the items share attributes`);
}

// ---------- concrete facts
const allWords = words(page.text).length;
const figures = (page.text.match(/\b\d[\d,.]*\s*(%|percent|ms|s|kb|mb|gb|x)?\b/gi) || []).length;
r.info("figures", `${figures} numbers in ${allWords} words`);
for (const s of sections) {
  const t = s.direct.filter((b) => b.type !== "heading").map((b) => b.text).join(" ");
  if (words(t).length >= 120 && !/\d/.test(t))
    r.note("facts.none", `"${cut(s.heading.text)}": ${words(t).length} words and no number, date or version. Check whether a concrete figure belongs here`);
}

// ---------- freshness
const hasDate =
  ["date", "updated", "lastmod", "last_modified", "datePublished", "dateModified", "published"].some((k) => page.front[k]) ||
  ldNodes(page.jsonld).some((n) => n.datePublished || n.dateModified) ||
  /\b(updated|published|last reviewed)\b[^.]{0,30}\b(19|20)\d\d\b/i.test(page.text);
if (!hasDate) r.note("date.none", "no published or updated date found. Show one if the facts can go out of date");

// ---------- snippet controls
if (/\b(noindex|none)\b/.test(page.robots)) r.hit("robots.noindex", "noindex keeps the page out of Google Search, including its AI features");
if (/\bnosnippet\b/.test(page.robots)) r.hit("robots.nosnippet", "nosnippet stops Google using the page as a direct input to AI Overviews and AI Mode; Bing says it may limit Copilot citation quality");
if (/\bnoarchive\b/.test(page.robots)) r.hit("robots.noarchive", "Bing says noarchive keeps the page out of Copilot responses and grounding results");
if (/\bnocache\b/.test(page.robots)) r.note("robots.nocache", "Bing says nocache limits Copilot to the URL, title and snippet");
const ms = page.robots.match(/max-snippet\s*:\s*(-?\d+)/);
if (ms && +ms[1] >= 0) r.note("robots.max-snippet", `max-snippet:${ms[1]} limits how much text Google can quote, including in AI features`);
if (/data-nosnippet/i.test(page.raw)) r.note("robots.data-nosnippet", "data-nosnippet text is kept out of snippets, including those in Google AI features");

// ---------- content an engine may not see
if (/<details\b/i.test(page.raw)) r.note("hidden.collapsed", "collapsed <details> content. Microsoft says AI systems may not render hidden content; keep key answers visible");
const textImgs = page.images.filter((i) => i.alt && words(i.alt).length > 25);
for (const i of textImgs) r.note("image.text", `${i.src}: long alt suggests text inside an image. Bing says images should not be the only source of key information`);

// ---------- structured data
for (const j of page.jsonld) if (j.error) r.hit("jsonld.invalid", `JSON-LD does not parse: ${j.error}`);
const nodes = ldNodes(page.jsonld);
r.info("jsonld.types", nodes.length ? nodes.map((n) => typesOf(n).join("/")).join(", ") : "none");
const visible = norm(page.text);
for (const n of nodes) {
  const t = typesOf(n);
  if (t.includes("FAQPage")) {
    if (!faq) r.hit("jsonld.faq-not-visible", "FAQPage markup but no visible FAQ section. Markup must describe content readers can see");
    for (const q of [].concat(n.mainEntity || [])) {
      const name = q && q.name ? String(q.name) : "";
      const ans = q && q.acceptedAnswer && q.acceptedAnswer.text ? String(q.acceptedAnswer.text) : "";
      if (name && !visible.includes(norm(name))) r.hit("jsonld.faq-question", `"${cut(name)}" is in the markup but not on the page`);
      if (!ans) r.hit("jsonld.faq-answer", `"${cut(name)}" has no acceptedAnswer.text`);
      else if (!visible.includes(norm(ans.replace(/<[^>]*>/g, " ")).slice(0, 80))) r.note("jsonld.faq-answer-text", `"${cut(name)}": answer text differs from the visible answer`);
    }
  }
  if (t.includes("HowTo") && !B.some((b) => b.type === "list")) r.hit("jsonld.howto-not-visible", "HowTo markup but no visible list of steps");
}
if (faq && !nodes.some((n) => typesOf(n).includes("FAQPage")) && page.kind === "html")
  r.note("jsonld.faq-missing", "visible FAQ without FAQPage markup. Optional: no engine documents a citation effect");

r.done();

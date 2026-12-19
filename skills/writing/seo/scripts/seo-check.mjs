#!/usr/bin/env node
// Checks one page against the seo skill's rules.
//
// Usage: seo-check.mjs <page.md|page.html> [--keyword "<primary query>"] [--slug <slug>] [--host <example.com>]
//
// Markdown frontmatter keys read: title, description (or meta_description), slug, keyword
// (or primary_keyword), robots, noindex. Command-line flags win over frontmatter.
//
// Prints `INFO`, `HIT` and `NOTE` lines, then a summary. Exits 1 on any HIT, 2 on bad usage,
// 4 when this environment cannot run it (old Node).
// Every threshold below is this skill's own working limit, not a number any search engine
// publishes, unless the message says otherwise.

import { basename, extname, posix, resolve, sep } from "node:path";
import { checkNode, preflight } from "./lib/preflight.mjs";
import { loadPage, words, norm, countPhrase, ldNodes, typesOf, reporter, args, requireFile } from "./page.mjs";

preflight(checkNode(18));

const { pos, opt } = args(process.argv.slice(2));
if (!pos[0]) {
  console.error('usage: seo-check.mjs <page.md|page.html> [--keyword "<query>"] [--slug <slug>] [--host <host>]');
  process.exit(2);
}
const file = resolve(pos[0]);
if (!file.startsWith(process.cwd() + sep)) { console.error("seo-check: the page must be inside the current folder"); process.exit(2); }
requireFile(file);
const page = loadPage(file);
const r = reporter("seo-check");
const keyword = (opt.keyword !== true && opt.keyword) || page.front.keyword || page.front.primary_keyword || "";
const STOP = new Set("a an and are as at be by for from how i in is it of on or that the this to was what when where which who why with you your".split(" "));

// ---------- title
const h1s = page.headings.filter((h) => h.level === 1);
let title = page.title;
if (!title && page.kind === "markdown" && h1s.length) {
  title = h1s[0].text;
  r.note("title.from-h1", "no frontmatter title, using the H1 as the title. Confirm the site template does the same");
}
if (!title) r.hit("title.missing", "the page has no title");
else {
  r.info("title", `"${title}" (${title.length} chars, ${words(title).length} words)`);
  if (/^(home|untitled|index|page|profile|new page|welcome|blog|post|article)$/i.test(title.trim()) || words(title).length < 2)
    r.hit("title.vague", "title does not describe the page. Name what the page offers; Bing says overly short titles may reduce indexing reliability");
  if (title.length > 60) r.note("title.long", "over 60 chars. Google sets no limit but truncates long titles to fit the screen. Put the words that matter first");
  const counts = {};
  for (const w of norm(title).split(" ")) if (w && !STOP.has(w)) counts[w] = (counts[w] || 0) + 1;
  const rep = Object.entries(counts).filter(([, n]) => n >= 3);
  if (rep.length) r.hit("title.stuffing", `repeats ${rep.map(([w, n]) => `"${w}" x${n}`).join(", ")}`);
  if (keyword && !countPhrase(title, keyword)) r.hit("title.keyword", `title does not contain "${keyword}"`);
}

// ---------- meta description
const desc = page.description;
if (!desc) r.hit("description.missing", "no meta description. Bing says a missing one may reduce indexing reliability; write one or two sentences that summarise this page");
else {
  r.info("description", `"${desc}" (${desc.length} chars)`);
  if (desc.length > 160) r.note("description.long", "over 160 chars. Google sets no limit but truncates snippets to fit the screen");
  if (desc.length < 50) r.note("description.short", "under 50 chars. Bing says overly short descriptions may reduce indexing reliability");
  const segs = desc.split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
  if (segs.length >= 4 && segs.every((s) => words(s).length <= 3)) r.hit("description.keyword-list", "reads as a list of keywords, not a description");
  if (title && norm(desc) === norm(title)) r.hit("description.same-as-title", "description repeats the title");
}

// ---------- headings
if (h1s.length === 0 && !(page.kind === "markdown" && page.title))
  r.hit("h1.count", "no H1. The main title should be the first and most prominent heading");
else if (h1s.length === 0) r.note("h1.from-frontmatter", "no H1 in the body. Confirm the template renders the frontmatter title as the H1");
else if (h1s.length > 1) r.hit("h1.count", `${h1s.length} H1 headings. Keep one main title and demote the rest`);
r.info("headings", page.headings.map((h) => `H${h.level}`).join(" ") || "none");
for (let i = 1; i < page.headings.length; i++) {
  const a = page.headings[i - 1].level;
  const b = page.headings[i].level;
  if (b > a + 1) r.note("heading.skip", `H${a} then H${b} at "${page.headings[i].text}". Google ignores order; screen reader users do not`);
}
const seen = new Map();
for (const h of page.headings) {
  if (!words(h.text).length) r.hit("heading.empty", `empty H${h.level}`);
  const k = norm(h.text);
  if (k && seen.has(k)) r.note("heading.duplicate", `"${h.text}" appears more than once`);
  seen.set(k, true);
}

// ---------- body and keyword
const body = page.blocks.filter((b) => !(b.type === "heading" && b.level === 1)).map((b) => b.text).join(" ");
const bodyWords = words(body);
r.info("words", String(bodyWords.length));
if (keyword) {
  const first100 = bodyWords.slice(0, 100).join(" ");
  if (!countPhrase(first100, keyword)) r.hit("keyword.first-100", `"${keyword}" is not in the first 100 words`);
  const h2s = page.headings.filter((h) => h.level === 2);
  if (h2s.length && !h2s.some((h) => countPhrase(h.text, keyword))) r.note("keyword.h2", `no H2 contains "${keyword}". Add it to one only where it reads naturally`);
  const n = countPhrase(body, keyword);
  const per100 = bodyWords.length ? (n * 100) / bodyWords.length : 0;
  r.info("keyword", `"${keyword}" x${n} (${per100.toFixed(1)} per 100 words)`);
  if (per100 > 3 && n >= 5) r.hit("keyword.stuffing", "the keyword appears more than 3 times per 100 words. Read it aloud and cut repeats a person would not say");
  else if (per100 > 2 && n >= 4) r.note("keyword.repeats", "the keyword appears more than 2 times per 100 words. Read it aloud and check each repeat earns its place");
} else r.note("keyword.none", "no keyword given. Pass --keyword or set `keyword` in frontmatter to run the keyword checks");

// ---------- images
r.info("images", String(page.images.length));
for (const img of page.images) {
  const name = posix.basename(img.src || "").split("?")[0];
  if (img.alt === null) r.hit("image.alt-missing", `${name || "image"} has no alt attribute`);
  else if (!img.alt.trim()) r.note("image.alt-empty", `${name || "image"} has empty alt. Fine only if the image is decorative`);
  else {
    if (img.alt.length > 125) r.note("image.alt-long", `${name}: alt over 125 chars. Describe the image, do not narrate the page`);
    if ((img.alt.match(/,/g) || []).length >= 3) r.hit("image.alt-stuffing", `${name}: alt reads as a keyword list`);
  }
  if (/^(img|image|dsc|screenshot|screen shot|photo|untitled|pic)[-_ ]?\d*\.[a-z0-9]+$/i.test(name) || /^\d+\.[a-z0-9]+$/.test(name))
    r.note("image.filename", `${name}: generic file name. Use short descriptive words, e.g. black-kitten.jpg`);
  if (/\.(tiff?|heic|psd)$/i.test(name)) r.note("image.format", `${name}: Google Search indexes BMP, GIF, JPEG, PNG, WebP, SVG and AVIF`);
}

// ---------- links
const host = (opt.host !== true && opt.host) || "";
let internal = 0;
let external = 0;
for (const l of page.links) {
  const href = l.href.trim();
  const text = l.text.trim();
  const isExternal = /^(https?:)?\/\//i.test(href) && !(host && href.toLowerCase().includes(host.toLowerCase()));
  if (/^(mailto|tel):/i.test(href)) continue;
  if (isExternal) external++;
  else internal++;
  if (/^javascript:/i.test(href)) r.hit("link.javascript", `"${text}" uses a javascript: href. Use a real URL in <a href>`);
  if (!href) r.hit("link.no-href", `"${text}" has no href`);
  if (!text) r.hit("link.empty-text", `link to ${href} has no anchor text`);
  else if (/^(click here|here|read more|more|learn more|this|this link|link|this page|go|see here|details|continue)$/i.test(text))
    r.hit("link.generic-text", `"${text}" -> ${href}. Anchor text should say what the linked page is`);
  else if (/^(https?:\/\/|www\.)/i.test(text)) r.note("link.url-text", `bare URL as anchor text: ${text}`);
  else if (words(text).length > 12) r.note("link.long-text", `anchor text over 12 words: "${text.slice(0, 60)}..."`);
}
r.info("links", `${internal} internal, ${external} external`);
if (internal === 0) r.note("link.no-internal", "no links to other pages on the site. Link related pages in context, or add [link: anchor text] placeholders");

// ---------- slug
let slug = (opt.slug !== true && opt.slug) || page.front.slug || "";
if (!slug && page.kind === "markdown") {
  slug = basename(pos[0], extname(pos[0])).replace(/^\d{4}-\d{2}-\d{2}-/, "");
  if (slug.toLowerCase() === "index" || slug.toLowerCase() === "readme") slug = "";
  else if (slug) r.note("slug.from-filename", `no slug given, checking the file name "${slug}"`);
}
if (slug) {
  const last = slug.replace(/^\/+|\/+$/g, "").split("/").pop();
  r.info("slug", last);
  if (/[A-Z]/.test(last)) r.hit("slug.case", "upper case letters. Google treats /Apple and /apple as different URLs; use lower case");
  if (/_/.test(last)) r.hit("slug.underscore", "underscores. Separate words with hyphens");
  if (/\s/.test(last)) r.hit("slug.space", "spaces. Separate words with hyphens");
  if (/[^\x00-\x7F]/.test(last)) r.note("slug.non-ascii", "non-ASCII characters. Fine in the audience's language; they must be percent-encoded in the served URL");
  if (!/[a-zÀ-￿]{3,}/i.test(last) || /^[0-9a-f-]{12,}$/i.test(last)) r.hit("slug.id", "no readable words. Use words that describe the page");
  if (/[?&=#]/.test(last)) r.note("slug.params", "query parameters or fragments in the slug");
  if (last.length > 75) r.note("slug.long", "over 75 chars. Keep the words that describe the page and drop the rest");
}

// ---------- indexing
if (/\b(noindex|none)\b/.test(page.robots)) r.hit("robots.noindex", "page carries noindex and will be kept out of Google, Bing and Brave results");
if (/\bnosnippet\b/.test(page.robots)) r.note("robots.nosnippet", "nosnippet: Google will show no text snippet for this page");

// ---------- structured data
for (const j of page.jsonld) if (j.error) r.hit("jsonld.invalid", `JSON-LD does not parse: ${j.error}`);
const nodes = ldNodes(page.jsonld);
if (nodes.length) r.info("jsonld.types", nodes.map((n) => typesOf(n).join("/")).join(", "));
for (const n of nodes) {
  const t = typesOf(n);
  if (t.some((x) => /Article$|^BlogPosting$/.test(x))) {
    const miss = ["headline", "image", "datePublished", "dateModified", "author"].filter((k) => !n[k]);
    if (miss.length) r.note("jsonld.article", `${t.join("/")} lacks recommended ${miss.join(", ")}`);
    if (n.headline && title && norm(n.headline) !== norm(title) && norm(n.headline) !== norm(h1s[0]?.text || ""))
      r.note("jsonld.headline", "headline matches neither the title nor the H1. Markup must describe the visible page");
  }
  if (t.includes("FAQPage")) r.note("jsonld.faqpage", "Google stopped showing FAQ rich results in May 2026. Keep only if the page really is an FAQ");
  if (t.includes("HowTo")) r.note("jsonld.howto", "Google stopped showing How-to rich results in 2023");
}

r.done();

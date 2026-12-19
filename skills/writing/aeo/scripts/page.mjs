// Parses a Markdown or HTML page into one shape the checks can read.
// No dependencies. Markdown: .md .markdown .mdx. Anything else is read as HTML.
//
// Shape:
//   kind        "markdown" | "html"
//   front       frontmatter key/value pairs (Markdown only, flat YAML)
//   title       <title> or frontmatter title, else null
//   description meta description or frontmatter description, else null
//   robots      meta robots content (lower case), else ""
//   headings    [{ level, text }]
//   blocks      [{ type: "heading"|"paragraph"|"list"|"table"|"other", text, level?, section }]
//               section is the index of the heading the block sits under (-1 before any)
//   images      [{ alt (null when the attribute is absent), src }]
//   links       [{ text, href, rel }]
//   tables      number of tables
//   jsonld      [{ raw, data, error }]
//   text        visible text, headings included, one string
//   raw         the file as read

import { existsSync, readFileSync, statSync } from "node:fs";
import { extname } from "node:path";

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", deg: "\u00B0", copy: "\u00A9", reg: "\u00AE",
  trade: "\u2122", hellip: "\u2026", ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018", rsquo: "\u2019",
  ldquo: "\u201C", rdquo: "\u201D", times: "\u00D7", euro: "\u20AC", pound: "\u00A3", middot: "\u00B7",
};
export const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

export const words = (s) => (s || "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
export const norm = (s) =>
  (s || "")
    .toLowerCase()
    .replace(/[‐-―-]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
export const countPhrase = (text, phrase) => {
  const t = ` ${norm(text)} `;
  const p = ` ${norm(phrase)} `;
  if (p.trim() === "") return 0;
  let n = 0;
  for (let i = t.indexOf(p); i !== -1; i = t.indexOf(p, i + p.length - 1)) n++;
  return n;
};

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? "") : null;
};
const stripTags = (s) => decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function parseFront(src) {
  const front = {};
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { front, body: src };
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (kv) front[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
  }
  return { front, body: src.slice(m[0].length) };
}

// Markdown inline: pull images and links, return plain text.
function inline(s, images, links) {
  s = s.replace(/<img\b[^>]*>/gi, (tag) => {
    images.push({ alt: attr(tag, "alt"), src: attr(tag, "src") || "" });
    return " ";
  });
  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, a, t) => {
    const tag = `<a ${a}>`;
    links.push({ text: stripTags(t), href: attr(tag, "href") || "", rel: attr(tag, "rel") || "" });
    return stripTags(t);
  });
  s = s.replace(/!\[([^\]]*)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g, (_, alt, src) => {
    images.push({ alt, src });
    return " ";
  });
  s = s.replace(/(?<!!)\[([^\]]+)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g, (_, t, href) => {
    links.push({ text: t.replace(/[*_`]/g, ""), href, rel: "" });
    return t;
  });
  // Placeholders like [link: anchor text] count as internal links to be filled in.
  s = s.replace(/\[link:\s*([^\]]+)\]/gi, (_, t) => {
    links.push({ text: t.trim(), href: "#placeholder", rel: "" });
    return t;
  });
  s = s.replace(/<[^>]+>/g, " ");
  return decode(s.replace(/[*_`~]/g, "")).replace(/\s+/g, " ").trim();
}

// Block-level Markdown parse. Fenced code is skipped.
function parseMarkdownBody(body, images, links) {
  const lines = body.split(/\r?\n/);
  const blocks = [];
  let buf = [];
  let bufType = null;
  let section = -1;
  let headingCount = 0;
  const flush = () => {
    if (!buf.length) return;
    const text = buf.map((l) => inline(l, images, links)).join(" ").replace(/\s+/g, " ").trim();
    if (text || bufType === "table") blocks.push({ type: bufType, text, section });
    buf = [];
    bufType = null;
  };
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(/^\s*(```|~~~)/);
    if (fence) {
      if (f && f[1] === fence) fence = null;
      continue;
    }
    if (f) {
      flush();
      fence = f[1];
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) {
      flush();
      const text = inline(h[2], images, links);
      blocks.push({ type: "heading", level: h[1].length, text, section: headingCount });
      section = headingCount++;
      continue;
    }
    if (/^\s*$/.test(line)) {
      flush();
      continue;
    }
    let type = "paragraph";
    if (/^\s*\|.*\|\s*$/.test(line)) type = "table";
    else if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) type = "list";
    else if (/^\s*>/.test(line)) type = "other";
    else if (/^\s*<\/?(div|figure|picture|section|aside|table|iframe|video)\b/i.test(line)) type = "other";
    if (bufType && bufType !== type && !(bufType === "list" && type === "paragraph")) flush();
    if (!bufType) bufType = type;
    buf.push(type === "table" ? line.replace(/^\s*\|?\s*:?-{3,}.*$/, "") : line.replace(/^\s*(>|[-*+]|\d+[.)])\s*/, ""));
  }
  flush();
  // A paragraph that is only an image is not a paragraph of text.
  for (const b of blocks) if (b.type === "paragraph" && words(b.text).length === 0) b.type = "other";
  return blocks;
}

function htmlToMarkdownish(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, l, t) => `\n\n${"#".repeat(+l)} ${stripTags(t)}\n\n`)
    .replace(/<table\b[\s\S]*?<\/table>/gi, (t) => {
      const rows = t.match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
      return "\n\n" + rows.map((r) => "| " + (r.match(/<t[hd]\b[\s\S]*?<\/t[hd]>/gi) || []).map(stripTags).join(" | ") + " |").join("\n") + "\n\n";
    })
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- ${stripTags(t)}\n`)
    .replace(/<\/?(ul|ol)\b[^>]*>/gi, "\n\n")
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, t) => `\n\n${t.replace(/\s+/g, " ").trim()}\n\n`)
    .replace(/<(dt|dd|blockquote|pre|figure|figcaption|div|section|article|header|main|br)\b[^>]*>/gi, "\n\n")
    .replace(/<\/(dt|dd|blockquote|pre|figure|figcaption|div|section|article|header|main)>/gi, "\n\n");
}

export function loadPage(path) {
  const src = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  const ext = extname(path).toLowerCase();
  const images = [];
  const links = [];
  const jsonld = [];
  let front = {};
  let title = null;
  let description = null;
  let robots = "";
  let blocks;
  let kind;
  if ([".md", ".markdown", ".mdx"].includes(ext)) {
    kind = "markdown";
    const p = parseFront(src);
    front = p.front;
    title = front.title || null;
    description = front.description || front.meta_description || front.summary || null;
    robots = (front.robots || (/^(true|yes)$/i.test(front.noindex || "") ? "noindex" : "")).toLowerCase();
    for (const m of p.body.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) jsonld.push(m[1]);
    blocks = parseMarkdownBody(p.body.replace(/<script\b[\s\S]*?<\/script>/gi, ""), images, links);
  } else {
    kind = "html";
    for (const m of src.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) jsonld.push(m[1]);
    const t = src.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    title = t ? stripTags(t[1]) : null;
    for (const tag of src.match(/<meta\b[^>]*>/gi) || []) {
      const name = (attr(tag, "name") || "").toLowerCase();
      if (name === "description") description = attr(tag, "content");
      if (name === "robots" || name === "googlebot" || name === "bingbot") robots += " " + (attr(tag, "content") || "").toLowerCase();
    }
    robots = robots.trim();
    const bodyMatch = src.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
    const body = (bodyMatch ? bodyMatch[1] : src).replace(/<head\b[\s\S]*?<\/head>/i, " ");
    const mainMatch = body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    const content = mainMatch ? mainMatch[1] : body;
    for (const tag of content.match(/<img\b[^>]*>/gi) || []) images.push({ alt: attr(tag, "alt"), src: attr(tag, "src") || "" });
    for (const m of content.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const tag = `<a ${m[1]}>`;
      const imgAlt = (m[2].match(/<img\b[^>]*>/i) || [null])[0];
      links.push({ text: stripTags(m[2]) || (imgAlt ? attr(imgAlt, "alt") || "" : ""), href: attr(tag, "href") || "", rel: attr(tag, "rel") || "" });
    }
    const md = htmlToMarkdownish(content).replace(/<img\b[^>]*>/gi, " ").replace(/<a\b[^>]*>|<\/a>/gi, "");
    blocks = parseMarkdownBody(md, [], []);
    for (const b of blocks) b.text = stripTags(b.text);
  }
  const headings = blocks.filter((b) => b.type === "heading").map((b) => ({ level: b.level, text: b.text }));
  const parsedLd = jsonld.map((raw) => {
    try {
      return { raw, data: JSON.parse(raw), error: null };
    } catch (e) {
      return { raw, data: null, error: e.message };
    }
  });
  const tables = blocks.filter((b) => b.type === "table").length;
  const text = blocks.map((b) => b.text).join(" ");
  return { kind, raw: src, front, title, description, robots, headings, blocks, images, links, tables, jsonld: parsedLd, text };
}

// Flattens JSON-LD (arrays, @graph) into a list of typed nodes.
export function ldNodes(jsonld) {
  const out = [];
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    if (n["@type"]) out.push(n);
    if (n["@graph"]) walk(n["@graph"]);
  };
  for (const j of jsonld) if (j.data) walk(j.data);
  return out;
}
export const typesOf = (n) => [].concat(n["@type"] || []).map(String);

// Reporter: HIT lines fail the run, NOTE lines are for a human look.
export function reporter(name) {
  let hits = 0;
  let notes = 0;
  return {
    info: (k, v) => console.log(`INFO ${k}: ${v}`),
    hit: (k, v) => {
      hits++;
      console.log(`HIT ${k}: ${v}`);
    },
    note: (k, v) => {
      notes++;
      console.log(`NOTE ${k}: ${v}`);
    },
    done: () => {
      console.log(`${name}: ${hits} HIT, ${notes} NOTE`);
      process.exit(hits ? 1 : 0);
    },
  };
}

// Exits 2 when the page file is missing, so a typo is a usage error rather than a stack trace.
export function requireFile(path, usage) {
  if (!path || !existsSync(path) || !statSync(path).isFile()) {
    console.error(path ? `no such file: ${path}` : usage);
    process.exit(2);
  }
}

// Minimal --flag value parser.
export function args(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      opt[k] = v !== undefined ? v : argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    } else pos.push(a);
  }
  return { pos, opt };
}

#!/usr/bin/env node
// Reports whether search, answer-engine, training and user-triggered crawlers may fetch a
// path under a robots.txt.
//
// Usage: robots-check.mjs <robots.txt file | https://site/robots.txt | site.com> [--path /page] [--only web|answer]
//
//   --only web     classic web search crawlers only (Google, Bing, Brave, DuckDuckGo, Apple)
//   --only answer  answer-engine, AI training and user-triggered crawlers only
//
// Matching follows RFC 9309: the groups naming the crawler's token apply (merged), else the
// `*` groups; the longest matching rule wins and Allow wins a tie; `*` and `$` are supported.
// A robots.txt that returns 4xx means everything is allowed. Two documented fallbacks:
// Applebot obeys Googlebot rules when no group names Applebot, and Brave's crawler has no
// user agent of its own and does not crawl what Googlebot may not.
//
// Prints one line per crawler, then a summary. HIT for a blocked crawler that decides whether
// the page can appear in a search or answer product; NOTE for a blocked training token or a
// blocked user-triggered fetcher that says it obeys robots.txt. Exits 1 on any HIT, 2 on bad
// usage, 3 on a fetch failure or a 5xx robots.txt, 4 when this environment cannot run it
// (no network, old Node).

import { readFileSync, existsSync } from "node:fs";
import { checkNetwork, checkNode, preflight, safePath } from "./lib/preflight.mjs";

preflight(checkNode(18));

// role: search (a search index or answer engine's retrieval), training, user (fetch on a user's request)
// set:  web (classic web search) or answer (AI answers, training, user fetchers)
const CRAWLERS = [
  { name: "Googlebot", token: "Googlebot", role: "search", set: "web", what: "Google Search crawler; Google's AI Overviews and AI Mode draw on the same index" },
  { name: "Bingbot", token: "bingbot", role: "search", set: "web", what: "Bing crawler; Bing's index also feeds Copilot answers and Bing grounding API results" },
  { name: "Brave Search", token: null, as: "Googlebot", role: "search", set: "web", what: "No user agent of its own; Brave says it does not crawl what Googlebot may not" },
  { name: "DuckDuckBot", token: "DuckDuckBot", role: "search", set: "web", what: "DuckDuckGo crawler; DuckDuckGo's traditional links come largely from Bing" },
  { name: "Applebot", token: "Applebot", fallback: "Googlebot", role: "search", set: "web", what: "Apple crawler for Spotlight, Siri and Safari search; follows Googlebot rules if no group names Applebot" },
  { name: "OAI-SearchBot", token: "OAI-SearchBot", role: "search", set: "answer", what: "ChatGPT search crawler; OpenAI says opted-out sites are not shown in ChatGPT search answers" },
  { name: "Claude-SearchBot", token: "Claude-SearchBot", role: "search", set: "answer", what: "Anthropic search crawler; Anthropic says blocking may reduce visibility in Claude's search results" },
  { name: "PerplexityBot", token: "PerplexityBot", role: "search", set: "answer", what: "Perplexity search crawler; not used for model training" },
  { name: "DuckAssistBot", token: "DuckAssistBot", role: "search", set: "answer", what: "DuckDuckGo crawler for AI-assisted answers; not used for training, no effect on organic results" },
  { name: "Google-Extended", token: "Google-Extended", role: "training", set: "answer", what: "Control token for training and grounding some Google generative AI products outside Search; Google says it does not affect Search inclusion or ranking" },
  { name: "GPTBot", token: "GPTBot", role: "training", set: "answer", what: "OpenAI training crawler; independent of ChatGPT search" },
  { name: "ClaudeBot", token: "ClaudeBot", role: "training", set: "answer", what: "Anthropic training crawler; independent of Claude-SearchBot and Claude-User" },
  { name: "Applebot-Extended", token: "Applebot-Extended", role: "training", set: "answer", what: "Control token for Apple foundation model training; does not crawl, and blocking it does not remove pages from Apple search" },
  { name: "ChatGPT-User", token: "ChatGPT-User", role: "user", obeys: false, set: "answer", what: "Fetches pages a ChatGPT user asks for; OpenAI says robots.txt may not apply" },
  { name: "Claude-User", token: "Claude-User", role: "user", obeys: true, set: "answer", what: "Fetches pages a Claude user asks for; Anthropic says it obeys robots.txt and blocking may reduce visibility in user-directed search" },
  { name: "Perplexity-User", token: "Perplexity-User", role: "user", obeys: false, set: "answer", what: "Fetches pages a Perplexity user asks for; Perplexity says it generally ignores robots.txt" },
];

const argv = process.argv.slice(2);
const flag = (n) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
const path = flag("--path") || "/";
const only = flag("--only");
const src = argv.find((a, i) => !a.startsWith("--") && !["--path", "--only"].includes(argv[i - 1]));
if (!src || (only && !["web", "answer"].includes(only))) {
  console.error("usage: robots-check.mjs <robots.txt file | URL | domain> [--path /page] [--only web|answer]");
  process.exit(2);
}

let text = "";
if (existsSync(src)) text = readFileSync(safePath(src), "utf8").replace(/^\uFEFF/, "");
else {
  let url;
  try {
    url = /^https?:\/\//i.test(src) ? src : `https://${src.replace(/\/+$/, "")}`;
    if (!/\/robots\.txt$/i.test(new URL(url).pathname)) url = new URL("/robots.txt", url).href;
  } catch {
    console.error(`robots-check: ${src} is not a file, URL or domain`);
    process.exit(2);
  }
  preflight(
    await checkNetwork(new URL(url).hostname, "the robots.txt is fetched over HTTPS", "Run where outbound HTTPS is allowed, or save the robots.txt and pass the file instead."),
  );
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "user-agent": "robots-check" } });
    if (res.status >= 400 && res.status < 500) {
      console.log(`INFO robots.txt: ${url} returned ${res.status}, so every crawler is allowed`);
    } else if (!res.ok) {
      console.error(`robots-check: ${url} returned ${res.status}. Under RFC 9309 a 5xx robots.txt means crawlers assume the whole site is disallowed; fix the server first`);
      process.exit(3);
    } else text = await res.text();
    console.log(`INFO source: ${url}`);
  } catch (e) {
    console.error(`robots-check: could not fetch ${url}: ${e.cause?.message || e.message}`);
    process.exit(3);
  }
}

// Parse into groups of { agents: [], rules: [{ allow, pattern }] }.
const groups = [];
let cur = null;
let lastWasAgent = false;
for (const rawLine of text.split(/\r?\n/)) {
  const line = rawLine.replace(/#.*$/, "").trim();
  const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
  if (!m) continue;
  const key = m[1].toLowerCase();
  const val = m[2].trim();
  if (key === "user-agent") {
    if (!lastWasAgent) {
      cur = { agents: [], rules: [] };
      groups.push(cur);
    }
    cur.agents.push(val.toLowerCase());
    lastWasAgent = true;
  } else if (key === "allow" || key === "disallow") {
    lastWasAgent = false;
    if (cur) cur.rules.push({ allow: key === "allow", pattern: val });
  } else lastWasAgent = false;
}

const toRegex = (p) => {
  const anchored = p.endsWith("$");
  const body = (anchored ? p.slice(0, -1) : p)
    .split("*")
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
};

function decide(token, fallback) {
  let matched = groups.filter((g) => g.agents.includes(token.toLowerCase()));
  let via = token;
  if (!matched.length && fallback) {
    matched = groups.filter((g) => g.agents.includes(fallback.toLowerCase()));
    via = fallback;
  }
  if (!matched.length) {
    matched = groups.filter((g) => g.agents.includes("*"));
    via = "*";
  }
  if (!matched.length) return { allowed: true, why: "no matching group" };
  let best = null;
  for (const g of matched)
    for (const rule of g.rules) {
      if (rule.pattern === "" || !toRegex(rule.pattern).test(path)) continue;
      const len = rule.pattern.length;
      if (!best || len > best.len || (len === best.len && rule.allow && !best.allow)) best = { ...rule, len };
    }
  // Only a rule that looks like a URL path pattern is echoed, so text from a third-party
  // robots.txt never reaches the reader as free prose.
  const shown = /^[A-Za-z0-9/._~%*$&=?+,:;@!-]{1,100}$/.test(best?.pattern || "") ? best.pattern : "(pattern not shown)";
  const r = best ? `, ${best.allow ? "Allow" : "Disallow"}: ${shown}` : "";
  return { allowed: best ? best.allow : true, why: `group ${via}${r}` };
}

let hits = 0;
let notes = 0;
console.log(`INFO path: ${path}`);
const LABEL = { search: "search", training: "training", user: "user fetch" };
for (const c of CRAWLERS) {
  if (only && c.set !== only) continue;
  const d = c.token ? decide(c.token, c.fallback) : decide(c.as);
  const why = c.token ? d.why : `as ${c.as}: ${d.why}`;
  const line = `${c.name} [${LABEL[c.role]}]: ${d.allowed ? "allowed" : "BLOCKED"} (${why}). ${c.what}`;
  if (d.allowed) console.log(`INFO ${line}`);
  else if (c.role === "search") {
    hits++;
    console.log(`HIT ${line}`);
  } else if (c.role === "training" || c.obeys) {
    notes++;
    console.log(`NOTE ${line}`);
  } else console.log(`INFO ${line}`);
}
console.log(`robots-check: ${hits} HIT, ${notes} NOTE`);
process.exit(hits ? 1 : 0);

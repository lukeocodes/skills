#!/usr/bin/env node
// Turns the user's own writing into register-tagged samples (JSONL on stdout).
//
// Usage:
//   node extract.mjs text  <file|dir> --register <register>
//   node extract.mjs slack <export dir> --author <user id, name or real name>
//   node extract.mjs mbox  <file.mbox> --author <email address> [--register formal]
//   node extract.mjs gh    <login>
//   add --out <file> to write UTF-8 JSONL to a file instead of stdout
//
// Only text written by the author is kept. Other people's email addresses,
// phone numbers and Slack mentions are redacted.
// The gh source needs network access and the GitHub CLI (`gh`) on PATH and logged in.
//
// Exit: 0 = extracted, 2 = usage error or unreadable input, 3 = a gh call failed or --out could
// not be written, 4 = this environment cannot run it.

import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { checkGh, checkNetwork, checkNode, checkWritable, preflight, readText, run as runCmd, safePath } from "./lib/preflight.mjs";

preflight(checkNode(18));

const REGISTERS = ["dm", "public-channel", "private-channel", "publication", "formal"];
const argv = process.argv.slice(2);
const oi = argv.indexOf("--out");
const outFile = oi === -1 ? null : argv.splice(oi, 2)[1];
const [type, target, ...rest] = argv;
const opt = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? undefined : rest[i + 1];
};
const die = (msg) => {
  console.error(msg);
  process.exit(2);
};

let count = 0;
const lines = [];
const emit = (register, text, source) => {
  const t = redact(text.replace(/\r\n?/g, "\n")).trim();
  if (t.split(/\s+/).length < 3) return;
  lines.push(JSON.stringify({ register, text: t, source }) + "\n");
  count++;
};

const author = opt("author");
function redact(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, (m) => (author && m.toLowerCase() === author.toLowerCase() ? m : "[email]"))
    .replace(/\+?\d[\d ()-]{8,}\d/g, "[phone]")
    .replace(/<@[A-Z0-9]+(\|[^>]+)?>/g, "@someone")
    .replace(/<#[A-Z0-9]+\|([^>]+)>/g, "#$1")
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, "$2")
    .replace(/<(https?:[^>]+)>/g, "$1");
}

// Every file under a folder (or the file itself). Walked by hand: readdirSync's recursive
// option needs Node 20.
function files(p) {
  if (!statSync(p).isDirectory()) return [p];
  const out = [];
  for (const e of readdirSync(p, { withFileTypes: true })) {
    const f = join(p, e.name);
    if (e.isDirectory()) out.push(...files(f));
    else if (e.isFile()) out.push(f);
  }
  return out.sort();
}
const readJson = (f) => JSON.parse(readText(f));

function text() {
  const register = opt("register");
  if (!REGISTERS.includes(register)) die(`--register must be one of ${REGISTERS.join(", ")}`);
  for (const f of files(target)) {
    if (![".md", ".markdown", ".txt", ".mdx"].includes(extname(f).toLowerCase())) continue;
    const body = readText(f).replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "");
    if (register === "publication") emit(register, body, f);
    else for (const part of body.split(/\n{2,}/)) emit(register, part, f);
  }
}

function slack() {
  if (!author) die("--author is required for slack");
  const read = (f) => (existsSync(join(target, f)) ? readJson(join(target, f)) : []);
  const users = read("users.json");
  const a = author.toLowerCase();
  const ids = new Set(
    users
      .filter((u) => [u.id, u.name, u.real_name, u.profile?.display_name, u.profile?.real_name].some((v) => v && v.toLowerCase() === a))
      .map((u) => u.id),
  );
  if (ids.size === 0) ids.add(author);
  const groups = [
    ["channels.json", "public-channel", (c) => c.name],
    ["groups.json", "private-channel", (c) => c.name],
    ["dms.json", "dm", (c) => c.id],
    ["mpims.json", "dm", (c) => c.name],
  ];
  for (const [file, register, folder] of groups) {
    for (const conv of read(file)) {
      const dir = join(target, folder(conv));
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
        for (const m of readJson(join(dir, f))) {
          if (m.type !== "message" || m.subtype || !ids.has(m.user) || !m.text) continue;
          emit(register, m.text, `slack:${folder(conv)}/${f}`);
        }
      }
    }
  }
}

function decodeQP(s) {
  return s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function mbox() {
  if (!author) die("--author is required for mbox");
  const register = opt("register") || "formal";
  if (!REGISTERS.includes(register)) die(`--register must be one of ${REGISTERS.join(", ")}`);
  const raw = readText(target);
  for (const msg of raw.split(/^From .*$/m)) {
    const cut = msg.search(/\r?\n\r?\n/);
    if (cut === -1) continue;
    const headers = msg.slice(0, cut);
    const from = (headers.match(/^From:(.*)$/im) || [])[1] || "";
    if (!from.toLowerCase().includes(author.toLowerCase())) continue;
    let body = msg.slice(cut).trim();
    const boundary = (headers.match(/boundary="?([^";\r\n]+)"?/i) || [])[1];
    if (boundary) {
      const part = body.split(`--${boundary}`).find((p) => /content-type:\s*text\/plain/i.test(p));
      if (!part) continue;
      body = part.slice(part.search(/\r?\n\r?\n/)).trim();
    }
    if (/quoted-printable/i.test(headers + body.slice(0, 200))) body = decodeQP(body);
    body = body.split(/\r?\n/);
    const stop = body.findIndex((l) => /^-- ?$/.test(l) || /^On .+wrote:$/.test(l.trim()) || /^-----Original Message-----/.test(l));
    if (stop !== -1) body = body.slice(0, stop);
    emit(register, body.filter((l) => !l.startsWith(">")).join("\n"), `mbox:${(headers.match(/^Subject:(.*)$/im) || [])[1]?.trim() || ""}`);
  }
}

function ghApi(args) {
  const r = runCmd("gh", ["api", ...args]);
  if (r.error || r.status !== 0) {
    console.error(`gh api ${args[0]} failed: ${(r.stderr || (r.error && r.error.message) || `exit ${r.status}`).trim()}`);
    process.exit(3);
  }
  try {
    return JSON.parse(r.stdout);
  } catch (e) {
    console.error(`gh api ${args[0]} returned something that is not JSON: ${e.message}`);
    process.exit(3);
  }
}

function gh() {
  const q = `query($login:String!){user(login:$login){issueComments(last:100){nodes{body url}}}}`;
  const out = ghApi(["graphql", "-f", `query=${q}`, "-F", `login=${target}`]);
  for (const n of out.data?.user?.issueComments?.nodes || []) emit("public-channel", n.body, n.url);
  const search = ghApi([`search/issues?q=author:${encodeURIComponent(target)}&per_page=50`]);
  for (const i of search.items || []) if (i.body) emit("public-channel", i.body, i.html_url);
}

const run = { text, slack, mbox, gh }[type];
if (!run || !target || (oi !== -1 && !outFile))
  die("usage: extract.mjs <text|slack|mbox|gh> <path|login> [--register r] [--author a] [--out file]");
if (type === "gh") {
  const why = "the gh source reads the user's comments through the GitHub API";
  preflight(await checkNetwork("api.github.com", why, "Run where outbound HTTPS is allowed, or use the text, slack or mbox source instead."));
  preflight(checkGh(why));
}
else if (!existsSync(target)) die(`no such file or folder: ${target}`);
if (outFile) preflight(checkWritable(dirname(resolve(outFile)), "--out writes the samples there"));
try {
  run();
} catch (e) {
  die(`could not read ${target}: ${e.message}`);
}
const body = lines.join("");
if (outFile) {
  try {
    writeFileSync(safePath(outFile), body, "utf8");
  } catch (e) {
    console.error(`could not write ${outFile}: ${e.message}`);
    process.exit(3);
  }
} else process.stdout.write(body);
console.error(`extracted ${count} sample(s)`);

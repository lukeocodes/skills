#!/usr/bin/env node
// history-check.mjs: mechanical checks over git history that secret scanners
// do not cover.
//
// Usage: node history-check.mjs <repo> [<range>] [--patterns <file>] [--top <n>]
//
//   <range>      a git revision range, eg "origin/main..HEAD" or "abc123..HEAD".
//                Default "--all" (every ref, the whole history).
//   --patterns   a file of regular expressions, one per line, for words that
//                must not be published (codenames, customer names, internal
//                hostnames, ticket prefixes). "#" lines and blank lines are
//                skipped. Matched case-insensitively by git (-E -i).
//   --top        how many of the largest blobs to list (default 20).
//
// Output is tab separated, one finding per row, grouped under "== <section>"
// headers, then "SUMMARY" rows:
//   BLOB      <bytes> <TAB> <at-HEAD yes|no> <TAB> <path> <TAB> <blob sha>
//   RISKY     <category> <TAB> <at-HEAD yes|no> <TAB> <path>
//   DOMAIN    <count> <TAB> <domain> <TAB> <kind>
//   IDENTITY  <count> <TAB> <name <email>> <TAB> <source>
//   MSG       <pattern> <TAB> <commit> <TAB> <subject>
//   DIFF      <pattern> <TAB> <commit> <TAB> <path>
// "at-HEAD no" means the file was deleted later but is still in history.
//
// Exit: 0 nothing to review; 1 findings (any RISKY row, any pattern hit, or
// an email domain of kind personal-webmail or machine-default); 2 usage;
// 3 runtime error; 4 limitation. Read-only: never changes the repo.

import { pathToFileURL } from "node:url";
import { EXIT, Preflight, safePath, die, git, lines, readText, run } from "./lib/common.mjs";

const USAGE = "usage: node history-check.mjs <repo> [<range>] [--patterns <file>] [--top <n>]";

function riskyCategory(p) {
  const parts = p.toLowerCase().split("/");
  const b = parts[parts.length - 1];
  if (/^\.env(\..*)?$/.test(b) && !/\.(example|sample|template|dist|defaults)$/.test(b)) return "secret";
  if (/\.(pem|key|p12|pfx|jks|keystore|ppk|gpg|asc|kdbx|tfstate)$/.test(b) || /^id_(rsa|dsa|ecdsa|ed25519)$/.test(b)) return "secret";
  if (/^(credentials|secrets?)(\.(json|ya?ml|toml|ini|txt))?$/.test(b) || /service[-_]?account.*\.json$/.test(b)) return "secret";
  if (/^\.(npmrc|pypirc|netrc|htpasswd|git-credentials|dockercfg)$/.test(b) || b === "kubeconfig") return "secret";
  if (/\.(safetensors|ckpt|pt|pth|onnx|gguf|ggml|h5|keras|pb|tflite|mlmodel|mlpackage|pkl|pickle|joblib|npz|npy|bin|engine)$/.test(b)) return "model-or-binary";
  if (/\.(parquet|arrow|feather|jsonl|ndjson|tfrecord|tfrecords|hdf5|lmdb|sqlite|sqlite3|db|sql|dump|bak)$/.test(b)) return "dataset";
  if (/\.(csv|tsv)$/.test(b)) return "tabular-data";
  if (/\.(wav|flac|mp3|ogg|opus|m4a|aac|mp4|mov|webm|mkv|avi)$/.test(b)) return "media";
  if (/\.ipynb$/.test(b)) return "notebook";
  if (/\.(zip|tar|tgz|gz|bz2|xz|7z|rar|jar|war|whl|egg)$/.test(b)) return "archive";
  if (/\.(log|har)$/.test(b)) return "log";
  return null;
}

function domainKind(d) {
  if (/noreply|no-reply/.test(d)) return "noreply";
  if (/^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|yandex|zoho|fastmail|hey|tutanota)\./.test(d) || d === "pm.me") return "personal-webmail";
  if (!d.includes(".") || /\.(local|localdomain|lan|internal|corp|home)$/.test(d) || d === "(no-domain)") return "machine-default";
  return "other";
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const rangeArgs = (range) => [range];

export function historyCheck(repo, { range = "--all", patterns = null, top = 20 } = {}) {
  const out = [];
  const emit = (...cols) => out.push(cols.join("\t"));
  const g = (args, opts) => git(repo, args, opts);
  const summary = {};
  let findings = 0;

  if (g(["rev-parse", "--verify", "-q", "HEAD"], { check: false }).status !== 0) {
    out.push("== RANGE", `RANGE\t${range}\t(no commits)`, "SUMMARY\tcommits\t0");
    return { out, findings: 0 };
  }
  const headFiles = new Set(g(["ls-tree", "-r", "-z", "--name-only", "HEAD"]).stdout.split("\0").filter(Boolean));
  const at = (p) => (headFiles.has(p) ? "yes" : "no");

  const commits = g(["rev-list", "--count", ...rangeArgs(range)]).stdout.trim();
  out.push("== RANGE");
  emit("RANGE", range, `${commits} commits`);

  // ---- largest blobs ------------------------------------------------------------
  out.push("== LARGEST BLOBS");
  const objs = g(["rev-list", "--objects", ...rangeArgs(range)]).stdout;
  const check = g(["cat-file", "--batch-check=%(objecttype) %(objectname) %(objectsize) %(rest)"], { input: objs }).stdout;
  const blobs = [];
  for (const l of lines(check)) {
    const m = /^blob (\S+) (\d+) (.+)$/.exec(l);
    if (m) blobs.push({ sha: m[1], size: Number(m[2]), path: m[3] });
  }
  blobs.sort((a, b) => b.size - a.size || cmp(a.path, b.path));
  const seenPath = new Set();
  let nblob = 0;
  for (const b of blobs) {
    if (nblob >= top) break;
    if (seenPath.has(b.path)) continue;
    seenPath.add(b.path);
    emit("BLOB", b.size, at(b.path), b.path, b.sha);
    nblob++;
  }

  // ---- risky paths ever committed -------------------------------------------------
  out.push("== RISKY PATHS");
  const names = [...new Set(lines(g(["log", ...rangeArgs(range), "--format=", "--name-only", "--no-renames"]).stdout).filter((l) => l.trim()))];
  const risky = [];
  for (const p of names) { const c = riskyCategory(p); if (c) risky.push([c, p]); }
  risky.sort((a, b) => cmp(a.join("\t"), b.join("\t")));
  let nriskyGone = 0;
  for (const [c, p] of risky) { const a = at(p); if (a === "no") nriskyGone++; emit("RISKY", c, a, p); }
  findings += risky.length;

  // ---- identities and email domains -------------------------------------------------
  const ids = [];
  const logLines = (fmt) => lines(g(["log", ...rangeArgs(range), `--format=${fmt}`]).stdout);
  for (const l of logLines("%an <%ae>")) if (l) ids.push([l, "author"]);
  for (const l of logLines("%cn <%ce>")) if (l) ids.push([l, "committer"]);
  for (const l of logLines("%(trailers:key=Co-authored-by,valueonly,separator=%x0A)")) if (l.trim()) ids.push([l, "co-author"]);
  for (const l of logLines("%(trailers:key=Signed-off-by,valueonly,separator=%x0A)")) if (l.trim()) ids.push([l, "signed-off-by"]);

  out.push("== EMAIL DOMAINS");
  const domCount = new Map();
  for (const [ident] of ids) {
    const m = /<([^>]*)>/.exec(ident);
    if (!m) continue;
    const parts = m[1].toLowerCase().split("@");
    const d = parts.length > 1 ? parts[parts.length - 1] : "(no-domain)";
    domCount.set(d, (domCount.get(d) ?? 0) + 1);
  }
  const doms = [...domCount].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]));
  for (const [d, n] of doms) {
    const k = domainKind(d);
    if (k === "personal-webmail" || k === "machine-default") findings++;
    emit("DOMAIN", n, d, k);
  }

  out.push("== IDENTITIES");
  const idCount = new Map();
  for (const [ident, src] of ids) { const k = `${ident}\t${src}`; idCount.set(k, (idCount.get(k) ?? 0) + 1); }
  const idRows = [...idCount].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]));
  for (const [k, n] of idRows) emit("IDENTITY", n, k);

  // ---- user patterns ------------------------------------------------------------------
  let nmsg = 0, ndiff = 0;
  if (patterns) {
    const pats = lines(readText(patterns)).filter((p) => p && !p.startsWith("#"));
    out.push("== PATTERN MATCHES IN COMMIT MESSAGES");
    for (const pat of pats) {
      for (const l of lines(g(["log", ...rangeArgs(range), "-E", "-i", `--grep=${pat}`, "--format=%h%x09%s"]).stdout)) {
        if (!l) continue;
        const i = l.indexOf("\t");
        emit("MSG", pat, l.slice(0, i), l.slice(i + 1));
        nmsg++;
      }
    }
    out.push("== PATTERN MATCHES IN HISTORY CONTENT");
    for (const pat of pats) {
      let sha = "";
      for (const l of lines(g(["log", ...rangeArgs(range), "-E", "-i", `-G${pat}`, "--format=@%h", "--name-only", "--no-renames"]).stdout)) {
        if (l.startsWith("@")) { sha = l.slice(1); continue; }
        if (!l.trim()) continue;
        emit("DIFF", pat, sha, l);
        ndiff++;
      }
    }
    findings += nmsg + ndiff;
  }

  out.push("== SUMMARY");
  Object.assign(summary, {
    commits,
    "largest-blobs-listed": nblob,
    "risky-paths": risky.length,
    "risky-paths-deleted-but-in-history": nriskyGone,
    "email-domains": doms.length,
    identities: idRows.length,
    "pattern-message-hits": nmsg,
    "pattern-content-hits": ndiff,
  });
  for (const [k, v] of Object.entries(summary)) emit("SUMMARY", k, v);
  return { out, findings, summary };
}

function main() {
  const args = process.argv.slice(2);
  let repo = null, range = "--all", rangeSet = false, patterns = null, top = 20;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--patterns") { patterns = args[++i] ?? die(EXIT.USAGE, USAGE); }
    else if (a === "--top") { top = args[++i]; if (!/^\d+$/.test(top ?? "")) die(EXIT.USAGE, "history-check: --top needs a number"); top = Number(top); }
    else if (a === "-h" || a === "--help") die(EXIT.USAGE, USAGE);
    else if (a === "--all") { range = "--all"; rangeSet = true; }
    else if (a.startsWith("-")) die(EXIT.USAGE, `history-check: unknown option ${a}\n${USAGE}`);
    else if (repo === null) repo = a;
    else if (!rangeSet) { range = a; rangeSet = true; }
    else die(EXIT.USAGE, USAGE);
  }
  if (!repo) die(EXIT.USAGE, USAGE);

  const pf = new Preflight();
  pf.node();
  if (pf.command("git", "every check reads git history")) {
    pf.gitVersion(2, 22, "commit trailer formats need git 2.22 or newer");
  }
  pf.finish();

  if (run("git", ["-C", repo, "rev-parse", "--git-dir"]).status !== 0) die(EXIT.USAGE, `history-check: not a git repo: ${repo}`);
  if (patterns) { try { readText(safePath(patterns)); } catch { die(EXIT.USAGE, `history-check: cannot read ${patterns}`); } }

  try {
    const { out, findings } = historyCheck(repo, { range, patterns, top });
    process.stdout.write(out.join("\n") + "\n");
    process.exitCode = findings ? EXIT.FINDINGS : EXIT.OK;
  } catch (e) {
    die(EXIT.RUNTIME, `history-check: ${e.message}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

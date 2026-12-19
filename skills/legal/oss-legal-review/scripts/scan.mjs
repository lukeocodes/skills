#!/usr/bin/env node
// scan.mjs: run every available scanner over the scope of one review
// scenario and save the raw output as evidence.
//
// Usage:
//   node scan.mjs A <repo> [--base <ref>]  [--out <dir>] [--patterns <file>]
//   node scan.mjs B <repo>                 [--out <dir>] [--patterns <file>]
//   node scan.mjs C <repo> --since <sha>   [--out <dir>] [--patterns <file>]
//
// Scenarios and scope:
//   A  contributing to someone else's project: commits and files changed
//      between merge-base(<base>, HEAD) and HEAD. <base> defaults to the
//      first of origin/HEAD, origin/main, origin/master, main, master.
//   B  publishing your own repo: every file at HEAD and the whole history
//      (all refs).
//   C  refreshing an already-public repo: commits and files changed in
//      <sha>..HEAD, where <sha> is the HEAD recorded by the last review.
//
// --patterns  file of regexes (one per line) for words that must not be
//             published: codenames, customer names, internal domains.
// --out       evidence directory. Default:
//             <os temp dir>/oss-review/<repo-name>-<scenario>-<UTC time>
//
// What it runs:
//   secrets   gitleaks, trufflehog. At least one is required: with neither,
//             the secrets category cannot be cleared, so the script stops
//             with LIMITATION lines (exit 4). With one, the other is listed
//             as MISSING and the run goes on.
//   licences  licensee, scancode, pnpm licenses or license-checker-rseidelsohn,
//             pip-licenses, go-licenses, cargo license, reuse lint. All
//             optional: missing ones are listed as MISSING with an install
//             hint and skipped. Never installed by this script.
//   built-in  SPDX headers, licence and copyright text markers, Stack Overflow
//             links, internal hostnames and private IPs, --patterns hits (all
//             over the scope files at HEAD), and history-check.mjs.
// Licence outputs are classified with classify-licenses.mjs.
//
// Output: a tab-separated summary on stdout (sections "== SCOPE", "== TOOLS",
// "== RESULTS", "== MISSING", then "EVIDENCE <dir>"), also saved as
// summary.tsv. Raw files stay in the evidence directory. Read-only on the repo.
// Exit: 0 nothing found; 1 findings to review; 2 usage; 3 runtime error;
// 4 limitation (this environment cannot run the scan).

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, relative, sep, isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXIT, Preflight, safePath, PLATFORM, die, git, hint, isWinShim, lines, readText, run, which } from "./lib/common.mjs";
import { detectEcosystems } from "./detect-ecosystems.mjs";
import { historyCheck } from "./history-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const USAGE = [
  "usage: node scan.mjs A <repo> [--base <ref>]  [--out <dir>] [--patterns <file>]",
  "       node scan.mjs B <repo>                 [--out <dir>] [--patterns <file>]",
  "       node scan.mjs C <repo> --since <sha>   [--out <dir>] [--patterns <file>]",
].join("\n");

// ---- arguments --------------------------------------------------------------------
const argv = process.argv.slice(2);
if (argv.length < 2) die(EXIT.USAGE, USAGE);
const [scenario, repoArg] = argv;
if (!["A", "B", "C"].includes(scenario)) die(EXIT.USAGE, `scan: scenario must be A, B or C\n${USAGE}`);
let base = "", since = "", out = "", patterns = "";
for (let i = 2; i < argv.length; i++) {
  const a = argv[i], v = argv[i + 1];
  if (["--base", "--since", "--out", "--patterns"].includes(a)) {
    if (v === undefined) die(EXIT.USAGE, USAGE);
    if (a === "--base") base = v; else if (a === "--since") since = v; else if (a === "--out") out = v; else patterns = v;
    i++;
  } else die(EXIT.USAGE, `scan: unknown argument ${a}\n${USAGE}`);
}
if (scenario === "C" && !since) die(EXIT.USAGE, "scan: scenario C needs --since <sha of last audit>");

// ---- preflight ----------------------------------------------------------------------
const pf = new Preflight();
pf.node();
const gitOk = pf.command("git", "scope, history and file export all read git");
if (gitOk) pf.gitVersion(2, 22, "commit trailer formats need git 2.22 or newer");
pf.tmp();
const gitleaksPath = which("gitleaks");
const trufflehogPath = which("trufflehog");
if (!gitleaksPath && !trufflehogPath) {
  pf.limit("no secrets scanner on PATH (gitleaks or trufflehog)", "secrets across history cannot be cleared without one",
    `Install one: ${hint("gitleaks")}; or ${hint("trufflehog")}.`);
}
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
if (!out) out = join(tmpdir(), "oss-review", `${basename(resolve(repoArg))}-${scenario}-${stamp}`);
out = resolve(out);
pf.writableDir(safePath(out), "evidence dir");
pf.finish();

if (run("git", ["-C", repoArg, "rev-parse", "--verify", "-q", "HEAD"]).status !== 0) die(EXIT.USAGE, `scan: not a git repo with commits: ${repoArg}`);
if (patterns) {
  try { readText(safePath(patterns)); } catch { die(EXIT.USAGE, `scan: cannot read ${patterns}`); }
  patterns = resolve(patterns);
}
const repo = resolve(git(repoArg, ["rev-parse", "--show-toplevel"]).stdout.trim());
const g = (args, opts) => git(repo, args, opts);
const ev = (name) => join(out, name);
const write = (name, text) => writeFileSync(safePath(ev(name)), text);

try {
  main();
} catch (e) {
  die(EXIT.RUNTIME, `scan: ${e.message}`);
}

function main() {
  // ---- scope ----------------------------------------------------------------------
  const headSha = g(["rev-parse", "HEAD"]).stdout.trim();
  let from = "", range;
  if (scenario === "A") {
    if (!base) {
      for (const cand of ["origin/HEAD", "origin/main", "origin/master", "main", "master"]) {
        if (g(["rev-parse", "--verify", "-q", cand], { check: false }).status === 0) { base = cand; break; }
      }
    }
    if (!base) die(EXIT.USAGE, "scan: no base ref found; pass --base <ref>");
    if (g(["rev-parse", "--verify", "-q", base], { check: false }).status !== 0) die(EXIT.USAGE, `scan: unknown base ref ${base}`);
    from = g(["merge-base", base, "HEAD"]).stdout.trim();
    range = `${from}..HEAD`;
  } else if (scenario === "B") {
    range = "--all";
  } else {
    const r = g(["rev-parse", "--verify", "-q", `${since}^{commit}`], { check: false });
    if (r.status !== 0) die(EXIT.USAGE, `scan: unknown commit ${since}`);
    from = r.stdout.trim();
    range = `${from}..HEAD`;
  }
  const rel = relative(repo, out);
  if (rel && !rel.startsWith("..") && !isAbsolute(rel)) console.error("scan: warning: evidence dir is inside the repo; do not commit it");

  const scopeFiles = scenario === "B"
    ? g(["ls-tree", "-r", "-z", "--name-only", "HEAD"]).stdout.split("\0").filter(Boolean)
    : g(["diff", "-z", "--name-only", "--diff-filter=ACMR", from, "HEAD"]).stdout.split("\0").filter(Boolean);
  write("scope-files.txt", scopeFiles.map((f) => f + "\n").join(""));

  const scope = [["SCENARIO", scenario], ["REPO", repo], ["HEAD", headSha], ["RANGE", range]];
  if (base) scope.push(["BASE", base]);
  scope.push(["FILES", scopeFiles.length], ["DATE", stamp], ["PLATFORM", PLATFORM]);
  const dirty = lines(g(["status", "--porcelain"]).stdout).filter(Boolean).length;
  if (dirty > 0) scope.push(["WARN", `${dirty} uncommitted changes are not scanned; commit or stash them first`]);
  write("scope.tsv", scope.map((r) => r.join("\t") + "\n").join(""));

  // Export the scope files at HEAD into tree/ so file scanners see exactly what
  // would be published, without .git or untracked files.
  const tree = ev("tree");
  rmSync(tree, { recursive: true, force: true });
  mkdirSync(tree, { recursive: true });
  exportTree(scopeFiles, tree);

  const tools = [], missing = new Map(), results = [];
  const tool = (name, status, detail = "") => { if (!tools.some((t) => t[0] === name && t[1] === status && t[2] === detail)) tools.push([name, status, detail]); };
  const miss = (name, h) => { missing.set(name, h); tool(name, "missing"); };
  const result = (name, detail, file) => results.push([name, detail, file]);
  let findings = 0;

  const classify = (src, name) => {
    const dst = ev(`${name}.classified.tsv`);
    const r = run(process.execPath, [join(here, "classify-licenses.mjs"), src], { resolved: process.execPath });
    if (r.status === 0 || r.status === 1) {
      writeFileSync(safePath(dst), r.stdout);
      const sums = lines(r.stdout).filter((l) => l.startsWith("SUMMARY\t")).map((l) => l.split("\t")).map(([, k, v]) => `${k}=${v}`).join(" ");
      result(name, sums, dst);
      if (r.status === 1) findings++;
    } else {
      writeFileSync(safePath(ev(`${name}.classify-errors.txt`)), r.stderr);
      result(name, `classify failed: ${lines(r.stderr)[0]}`, src);
    }
  };

  // ---- ecosystems -------------------------------------------------------------------
  const eco = detectEcosystems(repo);
  write("ecosystems.tsv", eco.map((r) => r.join("\t") + "\n").join(""));
  result("ecosystems", eco.find((r) => r[0] === "ECOSYSTEMS")[1], ev("ecosystems.tsv"));

  // ---- secrets ------------------------------------------------------------------------
  if (gitleaksPath) {
    const hasGitCmd = run("gitleaks", ["git", "--help"], { resolved: gitleaksPath }).status === 0;
    const args = hasGitCmd
      ? ["git", "--no-banner", "--redact", "--exit-code", "0", "-f", "json", "-r", ev("gitleaks.json"), `--log-opts=${range}`, repo]
      : ["detect", "--no-banner", "--redact", "--exit-code", "0", "-f", "json", "-r", ev("gitleaks.json"), `--log-opts=${range}`, "--source", repo];
    const r = run("gitleaks", args, { resolved: gitleaksPath });
    write("gitleaks.log", r.stdout + r.stderr + (r.error ? String(r.error) : ""));
    if (r.status === 0 && existsSync(ev("gitleaks.json"))) {
      tool("gitleaks", "ran", ["gitleaks", ...args].join(" "));
      const f = JSON.parse(readText(safePath(ev("gitleaks.json"))) || "[]");
      write("gitleaks-findings.tsv", f.map((x) => [x.RuleID, x.File, x.Commit, x.StartLine, x.Email].join("\t") + "\n").join(""));
      result("secrets-gitleaks", `${f.length} findings`, ev("gitleaks-findings.tsv"));
      findings += f.length;
    } else tool("gitleaks", "failed", `see ${ev("gitleaks.log")}`);
  } else miss("gitleaks", hint("gitleaks"));

  if (trufflehogPath) {
    const args = ["git", pathToFileURL(repo).href, "--json", "--no-update", "--results=verified,unverified,unknown"];
    if (from) args.push("--since-commit", from, "--branch", "HEAD");
    const r = run("trufflehog", args, { resolved: trufflehogPath });
    // trufflehog's JSON holds each secret in full (Raw, RawV2). Only the location and the
    // detector are kept, so no secret value is ever written to the evidence folder.
    const rows = [];
    for (const l of lines(r.stdout)) {
      let x;
      try {
        x = JSON.parse(l);
      } catch {
        continue;
      }
      if (!x.SourceMetadata) continue;
      const g = x.SourceMetadata.Data?.Git || {};
      rows.push([x.DetectorName, x.Verified ? "verified" : "unverified", g.file, g.commit, g.line, g.email].map((v) => String(v ?? "").replace(/[\t\n]/g, " ")).join("\t") + "\n");
    }
    write("trufflehog-findings.tsv", rows.join(""));
    write("trufflehog.log", r.stderr + (r.error ? String(r.error) : ""));
    if (r.status === 0) {
      tool("trufflehog", "ran", ["trufflehog", ...args].join(" "));
      const n = rows.length;
      result("secrets-trufflehog", `${n} findings`, ev("trufflehog-findings.tsv"));
      findings += n;
    } else tool("trufflehog", "failed", `see ${ev("trufflehog.log")}`);
  } else miss("trufflehog", hint("trufflehog"));

  // ---- licences: repo and per file ----------------------------------------------------
  // External tool runner that respects the Windows .cmd/.bat limitation.
  const ext = (name, cmd, args, opts, onOk) => {
    const p = which(cmd);
    if (!p) return false;
    if (isWinShim(p)) {
      tool(name, "skipped", `LIMITATION: ${p} is a .cmd/.bat shim, which Node cannot start without a shell on Windows. Run "${cmd} ${args.join(" ")}" in a terminal yourself and pass the output to classify-licenses.mjs.`);
      return true;
    }
    const r = run(cmd, args, { ...opts, resolved: p });
    if (r.status === 0) onOk(r);
    else {
      const log = ev(`${name.replace(/[^A-Za-z0-9.-]+/g, "_")}.log`);
      writeFileSync(safePath(log), r.stdout + r.stderr + (r.error ? String(r.error) : ""));
      tool(name, "failed", `see ${log}`);
    }
    return true;
  };

  if (!ext("licensee", "licensee", ["detect", repo, "--json"], {}, (r) => {
    write("licensee.json", r.stdout);
    tool("licensee", "ran", `licensee detect ${repo} --json`);
    classify(ev("licensee.json"), "licences-licensee");
  })) miss("licensee", hint("licensee"));

  if (!which("scancode")) miss("scancode", hint("scancode"));
  else if (scopeFiles.length === 0) tool("scancode", "skipped", "no files in scope");
  else ext("scancode", "scancode", ["-clp", "--strip-root", "--json-pp", ev("scancode.json"), tree], {}, () => {
    tool("scancode", "ran", "scancode -clp --strip-root --json-pp scancode.json tree/");
    classify(ev("scancode.json"), "licences-scancode");
  });

  if (scenario === "B") {
    const p = which("reuse");
    if (!p) miss("reuse", hint("reuse"));
    else {
      const r = run("reuse", ["--root", tree, "lint"], { resolved: p });
      write("reuse-lint.txt", r.stdout + r.stderr);
      tool("reuse", "ran", "reuse --root tree/ lint");
      result("reuse-lint", r.status === 0 ? "compliant" : "not compliant (information only)", ev("reuse-lint.txt"));
    }
  }

  // ---- licences: dependencies per ecosystem ---------------------------------------------
  // In A and C only manifests touched by the change are scanned.
  const inScope = new Set(scopeFiles);
  let n = 0;
  for (const [kind, path] of eco) {
    if (!["node", "python", "go", "rust"].includes(kind)) continue;
    if (scenario !== "B" && !inScope.has(path)) continue;
    const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
    const abs = join(repo, ...dir.split("/"));
    const file = path.slice(path.lastIndexOf("/") + 1);
    n++;
    const tag = `${kind}-${n}`;
    if (kind === "node" && file === "package.json") {
      if (!existsSync(join(abs, "node_modules"))) { tool(`node-licences(${dir})`, "skipped", "node_modules missing: install dependencies yourself, then re-run"); continue; }
      if (existsSync(join(abs, "pnpm-lock.yaml")) && which("pnpm")) {
        ext(`pnpm(${dir})`, "pnpm", ["licenses", "list", "--json"], { cwd: abs }, (r) => {
          write(`${tag}-pnpm.json`, r.stdout); tool(`pnpm(${dir})`, "ran", "pnpm licenses list --json"); classify(ev(`${tag}-pnpm.json`), `licences-${tag}`);
        });
      } else if (!ext(`license-checker-rseidelsohn(${dir})`, "license-checker-rseidelsohn", ["--json", "--start", abs], {}, (r) => {
        write(`${tag}-license-checker.json`, r.stdout); tool(`license-checker-rseidelsohn(${dir})`, "ran", `--json --start ${dir}`); classify(ev(`${tag}-license-checker.json`), `licences-${tag}`);
      })) miss("license-checker-rseidelsohn", hint("license-checker-rseidelsohn"));
    } else if (kind === "python" && (["pyproject.toml", "setup.py", "Pipfile"].includes(file) || /^requirements.*\.txt$/.test(file))) {
      if (!ext(`pip-licenses(${dir})`, "pip-licenses", ["--format=json"], {}, (r) => {
        write(`${tag}-pip-licenses.json`, r.stdout);
        tool(`pip-licenses(${dir})`, "ran", `pip-licenses --format=json (scans the active Python environment: ${process.env.VIRTUAL_ENV || "no virtualenv active"})`);
        classify(ev(`${tag}-pip-licenses.json`), `licences-${tag}`);
      })) miss("pip-licenses", hint("pip-licenses"));
    } else if (kind === "go" && file === "go.mod") {
      if (!ext(`go-licenses(${dir})`, "go-licenses", ["report", "./..."], { cwd: abs }, (r) => {
        write(`${tag}-go-licenses.csv`, r.stdout); tool(`go-licenses(${dir})`, "ran", "go-licenses report ./..."); classify(ev(`${tag}-go-licenses.csv`), `licences-${tag}`);
      })) miss("go-licenses", hint("go-licenses"));
    } else if (kind === "rust" && file === "Cargo.toml") {
      const cargo = which("cargo");
      if (!cargo || run("cargo", ["license", "--help"], { resolved: cargo }).status !== 0) miss("cargo-license", hint("cargo-license"));
      else ext(`cargo-license(${dir})`, "cargo", ["license", "--json"], { cwd: abs }, (r) => {
        write(`${tag}-cargo-license.json`, r.stdout); tool(`cargo-license(${dir})`, "ran", "cargo license --json"); classify(ev(`${tag}-cargo-license.json`), `licences-${tag}`);
      });
    }
  }

  // ---- built-in checks over the scope tree ----------------------------------------------
  const textFiles = listTextFiles(tree);

  // SPDX headers
  const spdx = [];
  for (const [p, ls] of textFiles) {
    for (const l of ls) {
      const m = /SPDX-License-Identifier:\s*([^*]+)/.exec(l);
      if (m) spdx.push(`${p}\t${m[1].replace(/\s*(\*\/|-->|#\}|"|;)?\s*$/, "")}`);
    }
  }
  write("spdx-headers.tsv", spdx.map((l) => l + "\n").join(""));
  tool("spdx-headers", "ran", "built-in");
  if (spdx.length) classify(ev("spdx-headers.tsv"), "licences-spdx-headers");
  else result("licences-spdx-headers", "0 headers", ev("spdx-headers.tsv"));

  const markers = (kind, re) => {
    const rows = [];
    for (const [p, ls] of textFiles) {
      ls.forEach((l, i) => {
        if (!re.test(l)) return;
        const full = `${p}:${i + 1}:${l}`.slice(0, 300);
        const a = full.indexOf(":"), b = full.indexOf(":", a + 1);
        rows.push(`${kind}\t${full.slice(0, b)}\t${full.slice(b + 1)}`);
      });
    }
    return rows;
  };
  const countKinds = (rows) => {
    const c = new Map();
    for (const r of rows) { const k = r.split("\t")[0]; c.set(k, (c.get(k) ?? 0) + 1); }
    return [...c].map(([k, v]) => `${k}=${v}`).join(" ");
  };

  const lic = [
    ...markers("gpl-family", /GNU (Affero |Lesser |Library )?General Public License|\b[AL]?GPL(v?[0-9])?\b/i),
    ...markers("mpl-epl-cddl", /Mozilla Public License|Eclipse Public License|Common Development and Distribution License/i),
    ...markers("non-commercial", /NonCommercial|non-commercial use|research (use|purposes) only|not for commercial use/i),
    ...markers("source-available", /Business Source License|Server Side Public License|Elastic License|Commons Clause/i),
    ...markers("creative-commons", /Creative Commons|creativecommons\.org\/licenses/i),
    ...markers("copied-from", /stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|(adapted|copied|taken|borrowed|ported) from/i),
    ...markers("copyright", /copyright (\(c\)|©|[0-9]{4})|\(c\) [0-9]{4}|all rights reserved/i),
  ];
  write("licence-markers.tsv", lic.map((l) => l + "\n").join(""));
  tool("licence-markers", "ran", "built-in");
  result("licence-markers", countKinds(lic), ev("licence-markers.tsv"));
  if (lic.some((r) => !/^(copyright|creative-commons)\t/.test(r))) findings++;

  const leak = [
    ...markers("internal-host", /[a-z0-9-]+(\.[a-z0-9-]+)*\.(internal|corp|intranet|lan|local|localdomain|private)\b/i),
    ...markers("private-ip", /\b(10\.[0-9]{1,3}|192\.168|172\.(1[6-9]|2[0-9]|3[01]))\.[0-9]{1,3}\.[0-9]{1,3}\b/i),
    ...markers("internal-tool", /[a-z0-9-]+\.atlassian\.net|[a-z0-9-]+\.slack\.com|slack\.com\/archives|notion\.so\/|linear\.app\/|docs\.google\.com\/|drive\.google\.com\/|sharepoint\.com/i),
  ];
  if (patterns) {
    for (const pat of lines(readText(safePath(patterns))).filter((p) => p && !p.startsWith("#"))) {
      let re;
      try { re = new RegExp(pat, "i"); } catch (e) { die(EXIT.USAGE, `scan: bad pattern "${pat}": ${e.message}`); }
      leak.push(...markers(`pattern:${pat}`, re));
    }
  }
  write("leakage-markers.tsv", leak.map((l) => l + "\n").join(""));
  tool("leakage-markers", "ran", "built-in");
  result("leakage-markers", countKinds(leak), ev("leakage-markers.tsv"));
  findings += leak.length;

  // History
  const hc = historyCheck(repo, { range, patterns: patterns || null });
  write("history.tsv", hc.out.join("\n") + "\n");
  tool("history-check", "ran", `history-check.mjs ${range}`);
  result("history", Object.entries(hc.summary).map(([k, v]) => `${k}=${v}`).join(" "), ev("history.tsv"));
  findings += hc.findings;

  // ---- summary ------------------------------------------------------------------------
  const summary = [
    "== SCOPE", ...scope.map((r) => r.join("\t")),
    "== TOOLS", ...tools.map((t) => ["TOOL", ...t].join("\t")),
    "== RESULTS", ...results.map((r) => ["RESULT", ...r].join("\t")),
    "== MISSING", ...[...missing].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `MISSING\t${k}\t${v}`),
    `EVIDENCE\t${out}`,
  ].join("\n") + "\n";
  write("summary.tsv", summary);
  process.stdout.write(summary);
  process.exitCode = findings ? EXIT.FINDINGS : EXIT.OK;
}

// Write the given HEAD paths into dir, using one git cat-file --batch call.
function exportTree(files, dir) {
  if (!files.length) return;
  const modes = new Map();
  for (const rec of g(["ls-tree", "-r", "-z", "HEAD"]).stdout.split("\0")) {
    const m = /^(\d+) (\w+) [0-9a-f]+\t(.*)$/s.exec(rec);
    if (m) modes.set(m[3], m[1]);
  }
  const wanted = files.filter((f) => /^100/.test(modes.get(f) ?? "") && !f.includes("\n"));
  if (!wanted.length) return;
  const buf = git(repo, ["cat-file", "--batch"], { input: wanted.map((f) => `HEAD:${f}\n`).join(""), buffer: true }).stdout;
  let pos = 0;
  for (const f of wanted) {
    const nl = buf.indexOf(10, pos);
    const header = buf.subarray(pos, nl).toString("utf8");
    pos = nl + 1;
    const m = /^\S+ (\w+) (\d+)$/.exec(header);
    if (!m) continue; // "missing"
    const size = Number(m[2]);
    const dst = join(dir, ...f.split("/"));
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, buf.subarray(pos, pos + size));
    pos += size + 1;
  }
}

// Text files under dir as [relative path with "/", lines]. Binary files (a NUL
// byte in the first 8000 bytes) are skipped, like grep -I.
function listTextFiles(dir) {
  const outFiles = [];
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    for (const e of readdirSync(safePath(d), { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) {
        const b = readFileSync(safePath(p));
        if (b.subarray(0, 8000).includes(0)) continue;
        outFiles.push([relative(dir, p).split(sep).join("/"), lines(b.toString("utf8"))]);
      }
    }
  }
  outFiles.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return outFiles;
}

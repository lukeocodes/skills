#!/usr/bin/env node
// Pins what is under review: the base commit, every changed file, what kind of
// artifact each one is, and which review lenses those kinds call for.
//
// Usage: node scripts/scope.mjs [--base REF] [--json]
//        node scripts/scope.mjs --files PATH [PATH...] [--json]
//   --base REF   compare the working tree (committed, staged, unstaged and
//                untracked changes) against the merge-base of HEAD and REF.
//                Default: origin's default branch, then main, then master.
//   --files      review these files as they stand, with no diff (a post, a
//                config file, anything not on a branch).
//   --json       print one JSON object instead of lines.
// Prints: BASE, one FILE line per file, KINDS, LENSES, SIZE (small or large),
// and a SIGNAL line per finding the file list alone proves (code changed with no
// test change).
// Exit: 0 scoped, 1 scoped with SIGNAL lines, 2 usage, 3 git error, 4 limitation.

import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, extname, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { git, gitOk, nodeOk, preflight, refOk, repoOk, safePath } from "./lib/common.mjs";

const LOCKFILES = new Set([
  "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "bun.lock", "Cargo.lock", "go.sum",
  "poetry.lock", "uv.lock", "Pipfile.lock", "Gemfile.lock", "composer.lock", "flake.lock", "mix.lock",
]);
const PROMPT_FILES = new Set(["SKILL.md", "AGENTS.md", "CLAUDE.md", "GEMINI.md", ".cursorrules", "copilot-instructions.md"]);
const CODE_EXT = new Set([
  ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".py", ".go", ".rs", ".java", ".kt", ".kts",
  ".rb", ".php", ".cs", ".fs", ".swift", ".m", ".c", ".h", ".cc", ".cpp", ".hpp", ".sh", ".bash", ".zsh",
  ".ps1", ".sql", ".lua", ".dart", ".scala", ".ex", ".exs", ".erl", ".clj", ".vue", ".svelte", ".astro",
  ".hs", ".ml", ".zig", ".nim", ".r", ".jl", ".pl", ".groovy",
]);
const PROSE_EXT = new Set([".md", ".mdx", ".markdown", ".txt", ".rst", ".adoc", ".org"]);
const CONFIG_EXT = new Set([".json", ".jsonc", ".json5", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf", ".properties", ".xml", ".plist"]);
const DATA_EXT = new Set([".csv", ".tsv", ".parquet", ".ndjson", ".jsonl"]);
const BINARY_EXT = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".zip", ".gz", ".woff", ".woff2", ".ttf", ".mp4", ".mp3", ".wasm"]);

// Which lenses each kind of artifact calls for. The SKILL.md lens table explains each lens.
// Every reviewable kind also gets `adversary`, the lens with no checklist.
export const LENSES_BY_KIND = {
  code: ["correctness", "spec", "standards", "tests", "design", "security", "adversary"],
  test: ["tests", "adversary"],
  infra: ["correctness", "spec", "standards", "security", "adversary"],
  config: ["correctness", "spec", "security", "adversary"],
  prompt: ["correctness", "spec", "prose", "adversary"],
  prose: ["correctness", "spec", "prose", "adversary"],
  data: ["correctness", "spec", "adversary"],
  lockfile: ["security"],
  binary: [],
  other: ["correctness", "spec", "adversary"],
};
const LENS_ORDER = ["correctness", "spec", "standards", "tests", "design", "security", "prose", "adversary"];

// A review at or under both limits is small: the lenses run inline, not as subagents.
export const SMALL_FILES = 3;
export const SMALL_LINES = 150;

const isTestPath = (p) => {
  const parts = p.split("/");
  const name = parts[parts.length - 1];
  const dirs = parts.slice(0, -1);
  if (dirs.some((d) => d === "test" || d === "tests" || d === "__tests__" || d === "spec" || d === "e2e" || d === "testdata" || d === "fixtures")) return true;
  const stem = name.slice(0, name.length - extname(name).length);
  return stem.endsWith(".test") || stem.endsWith(".spec") || stem.endsWith("_test") || stem.endsWith("_spec") ||
    name.startsWith("test_") || stem.endsWith("Test") || stem.endsWith("Tests") || stem === "conftest";
};

const isInfraPath = (p) => {
  const name = basename(p);
  const lower = name.toLowerCase();
  const ext = extname(lower);
  if (p.startsWith(".github/workflows/") || p.startsWith(".gitlab-ci") || p.startsWith(".circleci/") || p.startsWith(".buildkite/")) return true;
  if (lower === "dockerfile" || lower.startsWith("dockerfile.") || lower.endsWith(".dockerfile") || lower.startsWith("docker-compose") || lower.startsWith("compose.")) return true;
  if ([".tf", ".tfvars", ".hcl", ".bicep", ".nix"].includes(ext)) return true;
  if (["wrangler.toml", "wrangler.json", "wrangler.jsonc", "vercel.json", "netlify.toml", "fly.toml", "render.yaml", "procfile", "serverless.yml", "app.yaml", "cloudbuild.yaml", "skaffold.yaml", "chart.yaml", "kustomization.yaml"].includes(lower)) return true;
  const dirs = p.split("/").slice(0, -1);
  return dirs.some((d) => ["k8s", "kubernetes", "helm", "charts", "terraform", "infra", "deploy", "ansible"].includes(d));
};

// Classifies one repo-relative path (forward slashes) into an artifact kind.
export function classify(p) {
  const name = basename(p);
  const ext = extname(name).toLowerCase();
  if (LOCKFILES.has(name)) return "lockfile";
  if (BINARY_EXT.has(ext)) return "binary";
  if (PROMPT_FILES.has(name) || name.endsWith(".prompt") || name.endsWith(".prompt.md") || p.split("/").includes("prompts")) return "prompt";
  if (isTestPath(p)) return "test";
  if (isInfraPath(p)) return "infra";
  if (CODE_EXT.has(ext)) return "code";
  if (PROSE_EXT.has(ext)) return "prose";
  if (DATA_EXT.has(ext)) return "data";
  if (CONFIG_EXT.has(ext) || name.startsWith(".") || name === "Makefile" || name === "justfile") return "config";
  return "other";
}

// Small when few files and few changed lines. A binary change (numstat "-") counts as large.
export function size(files) {
  if (files.length > SMALL_FILES) return "large";
  let lines = 0;
  for (const f of files) {
    if (f.added === "-" || f.removed === "-") return "large";
    lines += Number(f.added ?? 0) + Number(f.removed ?? 0);
  }
  return lines <= SMALL_LINES ? "small" : "large";
}

// Works out lenses, size and signals from a list of { path, kind, status } entries.
export function analyse(files) {
  const kinds = {};
  for (const f of files) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
  const lenses = new Set();
  for (const k of Object.keys(kinds)) for (const l of LENSES_BY_KIND[k] || []) lenses.add(l);
  const signals = [];
  const code = files.filter((f) => f.kind === "code" && f.status !== "D");
  const tests = files.filter((f) => f.kind === "test");
  if (code.length > 0 && tests.length === 0) {
    signals.push(`no-test-change: ${code.length} code file(s) changed and no test file changed`);
  }
  return { kinds, lenses: LENS_ORDER.filter((l) => lenses.has(l)), size: size(files), signals };
}

export function defaultBase() {
  const head = git(["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]);
  if (head.ok && head.out.trim()) return head.out.trim();
  for (const ref of ["origin/main", "origin/master", "main", "master"]) {
    if (git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).ok) return ref;
  }
  return null;
}

// Parses `git diff --name-status -z` output into { status, path } entries. A rename
// or copy also carries `from`, the path it had at the base.
export function parseNameStatus(out) {
  const parts = out.split("\0").filter((s) => s !== "");
  const entries = [];
  for (let i = 0; i < parts.length; ) {
    const status = parts[i++];
    const letter = status[0];
    if (letter === "R" || letter === "C") {
      const from = parts[i++];
      entries.push({ status: letter, path: parts[i++], from });
    } else {
      entries.push({ status: letter, path: parts[i++] });
    }
  }
  return entries;
}

function numstat(base) {
  const r = git(["diff", "--numstat", "-z", "-M", base]);
  const map = new Map();
  if (!r.ok) return map;
  const parts = r.out.split("\0").filter((s) => s !== "");
  for (let i = 0; i < parts.length; i++) {
    const fields = parts[i].split("\t");
    let path = fields[2];
    if (path === "") { i += 2; path = parts[i]; } // rename: next two parts are old and new path
    map.set(path, { added: fields[0], removed: fields[1] });
  }
  return map;
}

// Counts lines in a file the diff cannot see (untracked, or --files mode).
function lineCount(path) {
  try {
    const text = readFileSync(path, "utf8");
    if (text.includes("\0")) return "-";
    return String(text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0));
  } catch { return "-"; }
}

// Every change in the working tree against `sha`: committed, staged, unstaged and
// untracked. Returns { ok, err, entries } with each entry classified.
export function collect(sha) {
  const ns = git(["diff", "--name-status", "-z", "-M", sha]);
  if (!ns.ok) return { ok: false, err: ns.err, entries: [] };
  const stats = numstat(sha);
  const entries = parseNameStatus(ns.out).map((e) => ({ ...e, kind: classify(e.path), ...(stats.get(e.path) || {}) }));
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]);
  for (const p of untracked.out.split("\0").filter(Boolean)) {
    entries.push({ status: "?", path: p, kind: classify(p), added: lineCount(p), removed: "0" });
  }
  return { ok: true, err: "", entries };
}

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node scripts/scope.mjs [--base REF] [--json] | --files PATH [PATH...] [--json]");
  process.exit(2);
}

function main(argv) {
  let base = null;
  let json = false;
  let files = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base") { base = argv[++i]; if (!refOk(base)) usage("--base needs a ref that does not start with '-'"); }
    else if (a === "--json") json = true;
    else if (a === "--files") { files = []; }
    else if (a === "-h" || a === "--help") usage();
    else if (files !== null && !a.startsWith("-")) files.push(a);
    else usage(`unknown argument: ${a}`);
  }
  if (files !== null && files.length === 0) usage("--files needs at least one path");
  if (files !== null && base !== null) usage("use --base or --files, not both");

  preflight([nodeOk(), gitOk(), ...(files === null ? [repoOk()] : [])]);

  let result;
  if (files !== null) {
    const entries = [];
    for (const f of files) {
      const abs = safePath(f);
      if (!existsSync(abs) || !statSync(abs).isFile()) { console.error(`not a readable file: ${f}`); process.exit(2); }
      const rel = relative(process.cwd(), abs).split("\\").join("/");
      entries.push({ path: rel, status: "F", kind: classify(rel), added: lineCount(abs), removed: "0" });
    }
    result = { base: null, ref: null, files: entries, ...analyse(entries) };
  } else {
    const ref = base ?? defaultBase();
    if (!ref) { console.log("LIMITATION: no base branch found (no origin/HEAD, main or master). Pass --base REF."); process.exit(4); }
    const mb = git(["merge-base", "HEAD", ref]);
    if (!mb.ok) { console.log(`ERROR cannot find a merge-base of HEAD and ${ref}: ${mb.err}`); process.exit(3); }
    const sha = mb.out.trim();
    const c = collect(sha);
    if (!c.ok) { console.log(`ERROR git diff failed: ${c.err}`); process.exit(3); }
    result = { base: sha, ref, files: c.entries, ...analyse(c.entries) };
  }

  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(result.base ? `BASE ${result.base} (${result.ref})` : "BASE none (reviewing files as they stand)");
    for (const f of result.files) {
      const delta = f.added !== undefined ? ` +${f.added} -${f.removed}` : "";
      console.log(`FILE ${f.status} ${f.kind} ${f.path}${delta}`);
    }
    console.log(`KINDS ${Object.entries(result.kinds).map(([k, n]) => `${k}=${n}`).join(" ") || "none"}`);
    console.log(`LENSES ${result.lenses.join(" ") || "none"}`);
    console.log(`SIZE ${result.size}`);
    for (const s of result.signals) console.log(`SIGNAL ${s}`);
    if (result.files.length === 0) console.log("EMPTY nothing changed against the base");
  }
  process.exit(result.signals.length > 0 ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));

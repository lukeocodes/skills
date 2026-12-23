#!/usr/bin/env node
// Takes the change out of the working tree for a moment, so a check can be run
// without it, then puts every byte back. It answers two questions:
//   does this test fail without the change? (a test that cannot fail is no evidence)
//   did this failing check already fail before the change?
// It never runs the check itself: the agent runs it between revert and restore.
//
// Usage: node scripts/revert-check.mjs revert [--base REF] [--all] [--paths PATH...]
//        node scripts/revert-check.mjs restore
//        node scripts/revert-check.mjs status
//   revert   backs up every changed file, then sets it to its content at the base
//            (an added file is removed). Test files and lockfiles stay as they are.
//            --all    also reverts test files, so the tree is the base again.
//            --paths  reverts only these changed files.
//   restore  puts every reverted file back and checks each one matches its backup.
//   status   PENDING when a revert has not been restored, else NONE.
// Run from the repository root. The backup lives in the git folder, never in the
// working tree, and revert refuses to run while an earlier revert is pending.
// Exit: 0 ok, 2 usage, 3 runtime error (the backup is kept), 4 limitation.

import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { git, gitOk, nodeOk, preflight, refOk, repoOk, safePath } from "./lib/common.mjs";
import { collect, defaultBase } from "./scope.mjs";

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// Which paths to change, and to what. Returns [{ path, to: "base" | "absent" }].
// `entries` come from scope.mjs collect().
export function plan(entries, { all = false, paths = null } = {}) {
  const out = new Map();
  for (const e of entries) {
    if (e.kind === "lockfile") continue;
    if (e.kind === "test" && !all) continue;
    if (paths && !paths.includes(e.path)) continue;
    if (e.status === "A" || e.status === "?" || e.status === "C") out.set(e.path, "absent");
    else if (e.status === "R") { out.set(e.path, "absent"); out.set(e.from, "base"); }
    else out.set(e.path, "base"); // M, T, D
  }
  return [...out].map(([path, to]) => ({ path, to }));
}

function gitBlob(sha, path) {
  const r = spawnSync("git", ["show", `${sha}:${path}`], { encoding: "buffer", maxBuffer: 256 * 1024 * 1024 });
  if (r.error || r.status !== 0) return null;
  return r.stdout;
}

function snapshot(abs) {
  if (!existsSync(abs)) return { exists: false };
  const buf = readFileSync(abs);
  return { exists: true, mode: statSync(abs).mode & 0o777, sha256: sha256(buf), buf };
}

function stateDir() {
  const r = git(["rev-parse", "--git-path", "adversarial-review-revert"]);
  return r.ok ? resolve(r.out.trim()) : null;
}

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node scripts/revert-check.mjs revert [--base REF] [--all] [--paths PATH...] | restore | status");
  process.exit(2);
}

function doRevert(dir, argv) {
  let ref = null;
  let all = false;
  let paths = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base") { ref = argv[++i]; if (!refOk(ref)) usage("--base needs a ref that does not start with '-'"); }
    else if (a === "--all") all = true;
    else if (a === "--paths") paths = [];
    else if (paths !== null && !a.startsWith("-")) paths.push(a);
    else usage(`unknown argument: ${a}`);
  }
  if (paths !== null && paths.length === 0) usage("--paths needs at least one path");
  if (paths !== null && all) usage("use --all or --paths, not both");
  if (existsSync(join(dir, "manifest.json"))) {
    console.log(`PENDING an earlier revert is still in place. Run: node scripts/revert-check.mjs restore`);
    return 3;
  }

  ref = ref ?? defaultBase();
  if (!ref) { console.log("LIMITATION: no base branch found (no origin/HEAD, main or master). Pass --base REF."); return 4; }
  const mb = git(["merge-base", "HEAD", ref]);
  if (!mb.ok) { console.log(`ERROR cannot find a merge-base of HEAD and ${ref}: ${mb.err}`); return 3; }
  const base = mb.out.trim();
  const c = collect(base);
  if (!c.ok) { console.log(`ERROR git diff failed: ${c.err}`); return 3; }

  if (paths) {
    const rels = paths.map((p) => {
      safePath(p); // refuses a path outside the current, home or temp folder
      const rel = p.split("\\").join("/");
      return rel.startsWith("./") ? rel.slice(2) : rel;
    });
    const changed = new Set(c.entries.map((e) => e.path));
    for (const p of rels) if (!changed.has(p)) usage(`not a changed file: ${p}`);
    paths = rels;
  }
  const targets = plan(c.entries, { all, paths });
  if (targets.length === 0) { console.log("NOTHING to revert: no changed file outside tests and lockfiles"); return 2; }

  // Back up everything before touching anything.
  mkdirSync(dir, { recursive: true });
  const manifest = { base, ref, at: new Date().toISOString(), files: [] };
  for (const [i, t] of targets.entries()) {
    const abs = safePath(t.path);
    const before = snapshot(abs);
    let after;
    if (t.to === "absent") after = { exists: false };
    else {
      const blob = gitBlob(base, t.path);
      if (blob === null) { rmSync(dir, { recursive: true, force: true }); console.log(`ERROR cannot read ${t.path} at ${base}`); return 3; }
      after = { exists: true, sha256: sha256(blob), buf: blob };
    }
    if (before.exists) writeFileSync(join(dir, `${i}.bak`), before.buf);
    manifest.files.push({ path: t.path, backup: before.exists ? `${i}.bak` : null, mode: before.mode ?? null, before: before.sha256 ?? null, after: after.sha256 ?? null, blob: after.buf });
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...manifest, files: manifest.files.map(({ blob, ...f }) => f) }, null, 2));
  console.log(`BACKUP ${dir}`);

  for (const f of manifest.files) {
    const abs = safePath(f.path);
    if (f.blob) { mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, f.blob); }
    else if (existsSync(abs)) unlinkSync(abs);
    console.log(`REVERTED ${f.blob ? "to-base" : "removed"} ${f.path}`);
  }
  const locks = c.entries.filter((e) => e.kind === "lockfile").map((e) => e.path);
  if (locks.length) console.log(`NOTE dependency changes are not reverted: ${locks.join(" ")}`);
  console.log("NEXT run the check, record its exit code, then: node scripts/revert-check.mjs restore");
  return 0;
}

function doRestore(dir) {
  const file = join(dir, "manifest.json");
  if (!existsSync(file)) { console.log("NONE nothing to restore"); return 0; }
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const bad = [];
  for (const f of manifest.files) {
    const abs = safePath(f.path);
    const now = snapshot(abs);
    if ((now.sha256 ?? null) !== f.after) console.log(`CHANGED-DURING ${f.path} (something wrote it while reverted; the backup wins)`);
    if (f.backup) {
      const buf = readFileSync(join(dir, f.backup));
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, buf);
      if (f.mode !== null) { try { chmodSync(abs, f.mode); } catch { /* Windows ignores modes */ } }
    } else if (existsSync(abs)) unlinkSync(abs);
    const check = snapshot(abs);
    if ((check.sha256 ?? null) !== f.before) bad.push(f.path);
  }
  if (bad.length) {
    console.log(`ERROR these files do not match their backup: ${bad.join(" ")}. The backup is kept at ${dir}`);
    return 3;
  }
  rmSync(dir, { recursive: true, force: true });
  console.log(`RESTORED ${manifest.files.length} file(s), each matches its backup`);
  return 0;
}

function main(argv) {
  preflight([nodeOk(), gitOk(), repoOk()]);
  const prefix = git(["rev-parse", "--show-prefix"]);
  if (prefix.out.trim() !== "") usage("run from the repository root");
  const dir = stateDir();
  if (!dir) { console.log("ERROR cannot find the git folder"); return 3; }
  const [cmd, ...rest] = argv;
  if (cmd === "revert") return doRevert(dir, rest);
  if (cmd === "restore") return doRestore(dir);
  if (cmd === "status") {
    const file = join(dir, "manifest.json");
    if (!existsSync(file)) { console.log("NONE"); return 0; }
    const m = JSON.parse(readFileSync(file, "utf8"));
    console.log(`PENDING ${m.files.length} file(s) reverted at ${m.at}. Run: node scripts/revert-check.mjs restore`);
    return 0;
  }
  usage();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));

#!/usr/bin/env node
// detect-ecosystems.mjs: list the package ecosystems in a repo from its
// manifest files, plus vendored-code folders and git submodules.
//
// Usage: node detect-ecosystems.mjs <repo>
//
// Output, tab separated, sorted, one row per manifest:
//   <ecosystem> <TAB> <path relative to repo, with "/">
// Ecosystem names match the headings in references/tooling.md.
// "vendored" rows are folders that usually hold copied-in third-party code;
// "submodule" rows come from .gitmodules. A final "ECOSYSTEMS" row lists the
// distinct ecosystems found ("none" if nothing matched).
//
// Uses git ls-files when <repo> is a git work tree (so ignored build output is
// skipped), otherwise walks the folder.
// Exit: 0 ok, 2 usage, 3 runtime error, 4 limitation.

import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { EXIT, Preflight, safePath, die, git, lines, run, which } from "./lib/common.mjs";

const VENDOR_DIRS = new Set(["vendor", "vendored", "third_party", "third-party", "thirdparty", "external", "extern"]);
const SKIP_WALK = new Set([".git", "node_modules", "target", ".venv", "venv", "dist", "build"]);

function ecosystemOf(path) {
  const parts = path.split("/");
  const base = parts[parts.length - 1];
  if (base === "package.json" && !/(^|\/)node_modules\//.test(path)) return "node";
  if (["pnpm-lock.yaml", "package-lock.json", "yarn.lock", "bun.lockb", "bun.lock", "npm-shrinkwrap.json"].includes(base)) return "node";
  if (["pyproject.toml", "setup.py", "setup.cfg", "Pipfile", "Pipfile.lock", "poetry.lock", "uv.lock"].includes(base) || /^requirements.*\.txt$/.test(base)) return "python";
  if (base === "go.mod") return "go";
  if (base === "Cargo.toml" || base === "Cargo.lock") return "rust";
  if (base === "pom.xml") return "java-maven";
  if (["build.gradle", "build.gradle.kts", "settings.gradle", "settings.gradle.kts"].includes(base)) return "java-gradle";
  if (base === "Gemfile" || base === "Gemfile.lock" || /\.gemspec$/.test(base)) return "ruby";
  if (base === "composer.json" || base === "composer.lock") return "php";
  if (/\.(csproj|fsproj|vbproj)$/.test(base) || base === "packages.config" || base === "Directory.Packages.props") return "dotnet";
  if (base === "Package.swift" || base === "Package.resolved") return "swift";
  if (base === "Podfile" || base === "Podfile.lock") return "cocoapods";
  if (base === "pubspec.yaml" || base === "pubspec.lock") return "dart";
  if (base === "mix.exs" || base === "mix.lock") return "elixir";
  if (["CMakeLists.txt", "conanfile.txt", "conanfile.py", "vcpkg.json", "meson.build"].includes(base)) return "c-cpp";
  if (base === ".gitmodules") return "submodule";
  return null;
}

function walk(root) {
  const out = [];
  const stack = [root];
  while (stack.length) {
    const d = stack.pop();
    let entries;
    try { entries = readdirSync(safePath(d), { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (!SKIP_WALK.has(e.name)) stack.push(p); }
      else if (e.isFile()) out.push(relative(root, p).split(sep).join("/"));
    }
  }
  return out;
}

export function detectEcosystems(repo) {
  const isGit = which("git") && run("git", ["-C", repo, "rev-parse", "--is-inside-work-tree"]).status === 0;
  const files = isGit
    ? git(repo, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).stdout.split("\0").filter(Boolean)
    : walk(repo);
  const rows = [];
  const found = new Set();
  const vend = new Set();
  for (const f of files) {
    const parts = f.split("/");
    for (let i = 0; i < parts.length - 1; i++) {
      if (VENDOR_DIRS.has(parts[i])) {
        const p = parts.slice(0, i + 1).join("/");
        if (!vend.has(p)) { vend.add(p); rows.push(["vendored", p + "/"]); found.add("vendored"); }
        break;
      }
    }
    const eco = ecosystemOf(f);
    if (eco) { rows.push([eco, f]); found.add(eco); }
  }
  rows.sort((a, b) => (a.join("\t") < b.join("\t") ? -1 : a.join("\t") > b.join("\t") ? 1 : 0));
  const out = [];
  for (const [eco, path] of rows) {
    if (eco === "submodule") {
      const r = run("git", ["config", "-f", join(repo, ...path.split("/")), "--get-regexp", "^submodule\\..*\\.(path|url)$"]);
      for (const l of lines(r.stdout)) {
        const i = l.indexOf(" ");
        if (i > 0) out.push(["submodule", l.slice(i + 1)]);
      }
    } else out.push([eco, path]);
  }
  out.push(["ECOSYSTEMS", found.size ? [...found].sort().join(",") : "none"]);
  return out;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0] === "-h" || args[0] === "--help") die(EXIT.USAGE, "usage: node detect-ecosystems.mjs <repo>");
  const repo = args[0];
  let isDir = false;
  try { isDir = statSync(repo).isDirectory(); } catch { /* not there */ }
  if (!isDir) die(EXIT.USAGE, `detect-ecosystems: not a directory: ${repo}`);
  const pf = new Preflight();
  pf.node();
  pf.finish();
  try {
    for (const r of detectEcosystems(safePath(repo))) console.log(r.join("\t"));
  } catch (e) {
    die(EXIT.RUNTIME, `detect-ecosystems: ${e.message}`);
  }
  process.exitCode = EXIT.OK;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

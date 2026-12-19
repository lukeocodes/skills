// Shared helpers for the oss-legal-review scripts. Node 18+, built-ins only.
// Works the same on Windows, macOS and Linux.

import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, statSync, writeFileSync, rmSync } from "node:fs";
import { delimiter, join, resolve, sep } from "node:path";
import { homedir, tmpdir } from "node:os";

export const EXIT = { OK: 0, FINDINGS: 1, USAGE: 2, RUNTIME: 3, LIMITATION: 4 };

export const PLATFORM = { win32: "Windows", darwin: "macOS", linux: "Linux" }[process.platform] ?? process.platform;
export const IS_WIN = process.platform === "win32";

// Install hints from each tool's own docs, per OS.
export const INSTALL = {
  git: {
    macOS: "xcode-select --install, or brew install git (https://git-scm.com/downloads)",
    Linux: "your distro's git package, eg apt install git or dnf install git (https://git-scm.com/downloads)",
    Windows: "winget install --id Git.Git -e, or the installer at https://git-scm.com/downloads",
  },
  gitleaks: {
    macOS: "brew install gitleaks (https://github.com/gitleaks/gitleaks)",
    Linux: "a release binary from https://github.com/gitleaks/gitleaks/releases, or the Docker image zricethezav/gitleaks",
    Windows: "the windows release zip from https://github.com/gitleaks/gitleaks/releases, put gitleaks.exe on PATH",
  },
  trufflehog: {
    macOS: "brew install trufflehog (https://github.com/trufflesecurity/trufflehog)",
    Linux: "a release binary from https://github.com/trufflesecurity/trufflehog/releases, or brew install trufflehog",
    Windows: "the windows release archive from https://github.com/trufflesecurity/trufflehog/releases, put trufflehog.exe on PATH",
  },
  licensee: { any: "gem install licensee (needs Ruby; https://github.com/licensee/licensee)" },
  scancode: { any: "pip install scancode-toolkit inside a virtualenv (https://scancode-toolkit.readthedocs.io)" },
  reuse: { any: "optional: pipx install reuse (https://reuse.software)" },
  "license-checker-rseidelsohn": { any: "npm install -g license-checker-rseidelsohn (or pnpm licenses list in a pnpm repo)" },
  pnpm: { any: "pnpm licenses is built in to pnpm (https://pnpm.io/cli/licenses)" },
  "pip-licenses": { any: "pip install -U pip-licenses inside the project's environment (https://github.com/raimon49/pip-licenses)" },
  "go-licenses": { any: "go install github.com/google/go-licenses/v2@latest" },
  "cargo-license": { any: "cargo install cargo-license" },
  node: { any: "Node.js 18 or newer from https://nodejs.org" },
};

// A path from the command line, resolved and limited to the current folder,
// the home folder or a temp folder (the system one, or /tmp). Anything else exits 2 (usage).
export function safePath(p) {
  const file = resolve(String(p));
  if (!(file === process.cwd() || file.startsWith(process.cwd() + sep) || file.startsWith(homedir() + sep) || file.startsWith(tmpdir() + sep) || file.startsWith("/tmp/") || file.startsWith("/private/tmp/"))) {
    console.error(`path outside the current, home or temp folder: ${file}`);
    process.exit(2);
  }
  return file;
}

export function hint(tool) {
  const h = INSTALL[tool];
  if (!h) return "";
  return h[PLATFORM] ?? h.any ?? Object.values(h)[0];
}

// Find an executable on PATH without a shell. On Windows, tries PATHEXT.
export function which(cmd) {
  const dirs = (process.env.PATH ?? process.env.Path ?? "").split(delimiter).filter(Boolean);
  const exts = IS_WIN ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean) : [""];
  const hasExt = IS_WIN && exts.some((x) => cmd.toUpperCase().endsWith(x.toUpperCase()));
  const names = IS_WIN ? (hasExt ? [cmd] : exts.map((e) => cmd + e)) : [cmd];
  for (const d of dirs) {
    for (const n of names) {
      const p = join(d, n);
      try {
        if (!statSync(p).isFile()) continue;
        if (!IS_WIN) accessSync(p, constants.X_OK);
        return p;
      } catch { /* keep looking */ }
    }
  }
  return null;
}

// Windows refuses to spawn .cmd/.bat files without a shell (Node security
// fix, April 2024). We never use a shell, so such shims are reported instead.
export function isWinShim(p) { return IS_WIN && /\.(cmd|bat)$/i.test(p ?? ""); }

export function run(cmd, args, opts = {}) {
  const exe = opts.resolved ?? which(cmd) ?? cmd;
  const r = spawnSync(exe, args, {
    shell: false,
    encoding: opts.buffer ? undefined : "utf8",
    maxBuffer: 1024 * 1024 * 1024,
    cwd: opts.cwd,
    input: opts.input,
    env: opts.env ?? process.env,
    windowsHide: true,
  });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error };
}

export function git(repo, args, opts = {}) {
  const r = run("git", ["-C", repo, ...args], opts);
  if (opts.check !== false && (r.error || r.status !== 0)) {
    const msg = r.error ? r.error.message : String(r.stderr).trim();
    const e = new Error(`git ${args.join(" ")} failed: ${msg}`);
    e.runtime = true;
    throw e;
  }
  return r;
}

export function lines(text) {
  return String(text).replace(/^﻿/, "").split(/\r?\n/);
}

export function readText(p) {
  return readFileSync(p, "utf8").replace(/^﻿/, "");
}

// ---- preflight ----------------------------------------------------------------
export class Preflight {
  constructor() { this.problems = []; }
  limit(what, why, todo) { this.problems.push(`LIMITATION: ${what}, on ${PLATFORM} (${why}). ${todo}`); }
  node(min = 18) {
    const major = Number(process.versions.node.split(".")[0]);
    if (major < min) this.limit(`Node ${process.versions.node} is older than ${min}`, "the scripts use Node 18 built-ins", `Install ${hint("node")}.`);
  }
  command(cmd, why) {
    const p = which(cmd);
    if (!p) this.limit(`${cmd} is not on PATH`, why, `Install it: ${hint(cmd) || cmd}.`);
    return p;
  }
  gitVersion(minMajor, minMinor, why) {
    const r = run("git", ["--version"]);
    const m = /(\d+)\.(\d+)/.exec(r.stdout);
    if (m && (Number(m[1]) < minMajor || (Number(m[1]) === minMajor && Number(m[2]) < minMinor))) {
      this.limit(`git ${m[0]} is older than ${minMajor}.${minMinor}`, why, `Upgrade git: ${hint("git")}.`);
    }
  }
  writableDir(dir, label) {
    try {
      mkdirSync(dir, { recursive: true });
      const probe = join(dir, `.oss-review-probe-${process.pid}`);
      writeFileSync(probe, "");
      rmSync(probe);
    } catch (e) {
      this.limit(`${label} ${dir} is not writable (${e.code ?? e.message})`, "evidence and temp files are written there", "Pass a writable directory with --out, or run on a machine with a writable temp dir.");
    }
  }
  tmp() { this.writableDir(tmpdir(), "temp dir"); }
  finish() {
    if (this.problems.length) {
      for (const p of this.problems) console.log(p);
      process.exit(EXIT.LIMITATION);
    }
  }
}

export function die(code, msg) {
  console.error(msg);
  process.exit(code);
}

export function exists(p) { return existsSync(p); }

// Shared helpers for this skill's scripts: exit codes, preflight checks, text and process
// utilities that behave the same on Windows, macOS and Linux. Built-ins only, Node 18+.
//
// A preflight problem is one line on stderr:
//   LIMITATION: <what is missing or unsupported>, on <platform> (<why it matters>). <what to do>
// and the script exits 4.

import { accessSync, constants, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const EXIT = { OK: 0, FINDINGS: 1, USAGE: 2, RUNTIME: 3, LIMITATION: 4 };

export const PLATFORM =
  { win32: "Windows", darwin: "macOS", linux: "Linux" }[process.platform] || process.platform;

export const limitation = (what, why, todo) => `LIMITATION: ${what}, on ${PLATFORM} (${why}). ${todo}`;

// A path from the command line, resolved and limited to the current folder,
// the home folder or a temp folder (the system one, or /tmp). Anything else exits 2 (usage).
export function safePath(p) {
  const file = resolve(String(p));
  if (!(file === process.cwd() || file.startsWith(process.cwd() + sep) || file.startsWith(homedir() + sep) || file.startsWith(tmpdir() + sep) || file.startsWith("/tmp/") || file.startsWith("/private/tmp/"))) {
    console.error(`path outside the current, home or temp folder: ${file}`);
    process.exit(EXIT.USAGE);
  }
  return file;
}

// Prints every problem (strings, or null for none) and exits 4 if there is at least one.
export function preflight(...problems) {
  const list = problems.flat().filter(Boolean);
  if (list.length === 0) return;
  for (const p of list) console.error(p);
  process.exit(EXIT.LIMITATION);
}

export function checkNode(major = 18, minor = 0) {
  const [a, b] = process.versions.node.split(".").map(Number);
  if (a > major || (a === major && b >= minor)) return null;
  return limitation(
    `Node ${process.versions.node} is older than ${major}.${minor}`,
    "the scripts use built-ins added in that version",
    `Install Node ${major}.${minor} or newer from https://nodejs.org and re-run.`,
  );
}

// True when the module whose import.meta.url is given was run directly (not imported).
// Compares file URLs, which works with Windows drive letters and with symlinked skill folders.
export function isMain(metaUrl) {
  const arg = process.argv[1];
  if (!arg) return false;
  if (metaUrl === pathToFileURL(arg).href) return true;
  try {
    return metaUrl === pathToFileURL(realpathSync(arg)).href;
  } catch {
    return false;
  }
}

// Reads a UTF-8 text file, dropping a leading byte order mark.
export const readText = (path) => readFileSync(path, "utf8").replace(/^﻿/, "");
export const splitLines = (text) => text.split(/\r?\n/);

const isFile = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

// Finds a command on PATH, trying PATHEXT extensions on Windows. Returns its full path or null.
export function which(cmd) {
  const win = process.platform === "win32";
  const exts = win ? ["", ...(process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean)] : [""];
  const dirs = (process.env.PATH || "").split(delimiter).filter(Boolean);
  for (const raw of dirs) {
    const dir = raw.replace(/^"(.*)"$/, "$1");
    for (const ext of exts) {
      const full = join(dir, cmd + ext);
      if (!isFile(full)) continue;
      if (win) {
        if (ext === "" && !/\.[^\\/.]+$/.test(cmd)) continue;
        return full;
      }
      try {
        accessSync(full, constants.X_OK);
        return full;
      } catch {
        /* not executable, keep looking */
      }
    }
  }
  return null;
}

export function checkCommand(cmd, why, todo) {
  const found = which(cmd);
  if (!found) return limitation(`\`${cmd}\` is not on PATH`, why, todo);
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(found))
    return limitation(
      `\`${cmd}\` resolves to a batch file (${found})`,
      "Node cannot run .cmd or .bat files without a shell",
      `Install the native ${cmd}.exe and put it earlier on PATH.`,
    );
  return null;
}

// Runs a command found on PATH with an argument array and no shell.
export function run(cmd, args, opts = {}) {
  const exe = which(cmd) || cmd;
  return spawnSync(exe, args, { encoding: "utf8", shell: false, maxBuffer: 64 * 1024 * 1024, ...opts });
}

// Checks that a directory (or, if it does not exist yet, its nearest existing parent) is writable.
export function checkWritable(dir, why) {
  let d = dir;
  for (;;) {
    try {
      if (statSync(d).isDirectory()) break;
      return limitation(`${dir} is not a folder`, why, "Point the script at a folder.");
    } catch {
      const up = dirname(d);
      if (up === d) break;
      d = up;
    }
  }
  try {
    const probe = mkdtempSync(join(d, ".write-check-"));
    rmSync(probe, { recursive: true, force: true });
    return null;
  } catch (e) {
    return limitation(`${d} is not writable (${e.code || e.message})`, why, "Use a writable folder or fix its permissions.");
  }
}

export const checkTmp = () => checkWritable(tmpdir(), "scratch files go in the system temp folder");

// Checks `gh` is on PATH and logged in. Returns a list of problems (empty when fine).
export function checkGh(why) {
  const missing = checkCommand(
    "gh",
    why,
    "Install the GitHub CLI (https://cli.github.com: `brew install gh` on macOS, `winget install GitHub.cli` on Windows, your package manager on Linux), then run `gh auth login`.",
  );
  if (missing) return [missing];
  const r = run("gh", ["auth", "status"]);
  if (r.error || r.status !== 0)
    return [limitation("`gh` is not logged in to GitHub", why, "Run `gh auth login` and re-run.")];
  return [];
}

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), ms).unref())]);

// Checks that the machine can resolve a host name. A failed lookup of the target alone is not a
// limitation (the host may simply be wrong), so a well-known host is tried as a control.
// `todo` is what the user can do instead when there is no network.
export async function checkNetwork(host, why, todo = "Run where outbound HTTPS is allowed.") {
  const { lookup } = await import("node:dns/promises");
  const ok = async (h) => {
    try {
      await withTimeout(lookup(h), 5000);
      return true;
    } catch {
      return false;
    }
  };
  if (host && (await ok(host))) return null;
  if (await ok("example.com")) return null;
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  return limitation(
    "no network: DNS lookups fail",
    why,
    proxy ? `${todo} A proxy is set, but Node's built-in fetch does not use HTTP(S)_PROXY.` : todo,
  );
}

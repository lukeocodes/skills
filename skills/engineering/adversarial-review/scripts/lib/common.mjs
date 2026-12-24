// Shared helpers for this skill's scripts: preflight, safe paths, git without a shell.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { resolve, sep } from "node:path";

export const PLATFORM = { win32: "Windows", darwin: "macOS", linux: "Linux" }[process.platform] || process.platform;

// Prints LIMITATION lines and exits 4 if any check fails. Each check: [ok, message].
export function preflight(checks) {
  const failed = checks.filter(([ok]) => !ok);
  if (failed.length === 0) return;
  for (const [, msg] of failed) console.log(`LIMITATION: ${msg}`);
  process.exit(4);
}

export const nodeOk = () => {
  const major = Number(process.versions.node.split(".")[0]);
  return [major >= 18, `Node ${process.versions.node} is too old, on ${PLATFORM} (scripts use Node 18 built-ins). Install Node 18 or later.`];
};

// The temp folder's real path too: on macOS tmpdir() is a link, and git and
// mkdtemp callers hand back the path it points to.
const realTmp = () => { try { return realpathSync(tmpdir()); } catch { return tmpdir(); } };

// Resolves a path and refuses anything outside the current, home or temp folder.
export function safePath(p) {
  const file = resolve(String(p));
  const inside = (dir) => file === dir || file.startsWith(dir + sep);
  if (!(inside(process.cwd()) || inside(homedir()) || inside(tmpdir()) || inside(realTmp()) || file.startsWith("/tmp/") || file.startsWith("/private/tmp/"))) {
    console.error(`path outside the current, home or temp folder: ${file}`);
    process.exit(2);
  }
  return file;
}

// Runs git with an argument list (never a shell). Returns { ok, out, err }.
export function git(args, cwd = process.cwd()) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) return { ok: false, out: "", err: r.error.message };
  return { ok: r.status === 0, out: r.stdout ?? "", err: (r.stderr ?? "").trim() };
}

export const gitOk = () => {
  const r = git(["--version"]);
  return [r.ok, `git is not on PATH, on ${PLATFORM}. Install git and run this inside a git repository.`];
};

export const repoOk = (cwd = process.cwd()) => {
  const r = git(["rev-parse", "--is-inside-work-tree"], cwd);
  return [r.ok && r.out.trim() === "true", `${cwd} is not inside a git work tree. Run this from the repository being reviewed.`];
};

// A ref from the command line is passed to git as data. One that starts with "-"
// would be read as an option, so it is refused.
export function refOk(ref) {
  return typeof ref === "string" && ref.length > 0 && !ref.startsWith("-");
}

// Shared helpers for this skill's scripts: platform name, PATH lookup, preflight.
import { accessSync, constants, existsSync } from "node:fs";
import { delimiter, join } from "node:path";

export const PLATFORM = { win32: "Windows", darwin: "macOS", linux: "Linux" }[process.platform] || process.platform;
export const OS = { win32: "windows", darwin: "macos", linux: "linux" }[process.platform] || "other";

// Returns the full path of a command on PATH, or null. Honours PATHEXT on Windows.
export function which(cmd) {
  const exts = process.platform === "win32" ? (process.env.PATHEXT || ".EXE;.CMD;.BAT;.COM").split(";") : [""];
  for (const dir of (process.env.PATH || "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join(dir, cmd + ext);
      try {
        if (existsSync(p)) {
          if (process.platform !== "win32") accessSync(p, constants.X_OK);
          return p;
        }
      } catch {}
    }
  }
  return null;
}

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

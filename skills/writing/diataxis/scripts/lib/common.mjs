// Shared helpers for this skill's scripts: argument checks, preflight,
// file reading and buffered output with the repo's exit codes
// (0 ok, 1 findings, 2 usage, 3 runtime error, 4 limitation).

import { readFileSync, statSync } from 'node:fs';

export const PLATFORM = { darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[process.platform] || process.platform;

export class Exit { constructor(code) { this.code = code; } }

// Checks what the scripts need before any work. Missing pieces print one
// LIMITATION line each and exit 4.
export function preflight(err) {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    err(`LIMITATION: Node ${process.versions.node} is too old, on ${PLATFORM} (these scripts need Node 18 or newer). Install Node 18+ from https://nodejs.org and re-run.`);
    throw new Exit(4);
  }
}

// Reads a UTF-8 file as lines (BOM dropped, CRLF tolerated). A missing path
// or one that is not a regular file is a usage error.
export function readLines(file, usage, err) {
  let ok = false;
  try { ok = file !== '' && statSync(file).isFile(); } catch (e) { ok = false; }
  if (!ok) { err(usage); throw new Exit(2); }
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { err(`error: cannot read ${file}: ${e.message}`); throw new Exit(3); }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// ASCII-only lowercasing, as awk's tolower in the C locale.
export const asciiLower = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

// Runs main(argv, out, err), writes the buffered output, sets the exit code.
export function run(main) {
  let buf = '';
  const out = (s) => { buf += s + '\n'; };
  const err = (s) => process.stderr.write(s + '\n');
  try {
    main(process.argv.slice(2), out, err);
    process.exitCode = 0;
  } catch (e) {
    if (e instanceof Exit) process.exitCode = e.code;
    else { err(`error: ${e && e.message ? e.message : e}`); process.exitCode = 3; }
  }
  process.stdout.write(buf);
}

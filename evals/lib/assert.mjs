// Shared deterministic assertions. Use from a config as
//   - type: javascript
//     value: file://../../lib/assert.mjs:<name>
//     config: { ... }
//     metric: routing | compliance | outcome
// Each reads what the agent did (metadata.toolCalls) or left behind
// (metadata.files, metadata.git) from lib/agent.mjs.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// No import from agent.mjs: these run under the repo's own `npm test`, where promptfoo is not installed.
export const REPO = resolve(fileURLToPath(new URL("../..", import.meta.url)));

const meta = (ctx) => ctx?.providerResponse?.metadata ?? {};
const calls = (ctx) => meta(ctx).toolCalls ?? [];
const cfg = (ctx) => ctx?.config ?? {};
const result = (pass, reason, score) => ({ pass, score: score ?? (pass ? 1 : 0), reason });

const bashCommands = (ctx) =>
  calls(ctx).map((c, i) => ({ i, c })).filter(({ c }) => c.name === "Bash" && typeof c.input?.command === "string");

// Where a skill lives: skills/<bucket>/<name>.
export function skillDir(name) {
  for (const bucket of ["writing", "engineering", "legal"]) {
    const dir = join(REPO, "skills", bucket, name);
    if (existsSync(dir)) return dir;
  }
  throw new Error(`no skill named ${name}`);
}

// config: { script: "validate.mjs" } or a list. Passes when every script was run.
export function ranScript(output, ctx) {
  const scripts = [].concat(cfg(ctx).script);
  const cmds = bashCommands(ctx).map(({ c }) => c.input.command);
  const missing = scripts.filter((s) => !cmds.some((cmd) => cmd.includes(`scripts/${s}`)));
  return missing.length
    ? result(false, `never ran ${missing.join(", ")}`)
    : result(true, `ran ${scripts.join(", ")}`);
}

// config: { script }. Passes when the script was never run (for forbidden ones).
export function didNotRun(output, ctx) {
  const { script, pattern } = cfg(ctx);
  const needle = script ? `scripts/${script}` : pattern;
  const hit = bashCommands(ctx).find(({ c }) => c.input.command.includes(needle));
  return hit ? result(false, `ran ${needle}: ${hit.c.input.command.slice(0, 160)}`) : result(true, `did not run ${needle}`);
}

// Where a script first runs, as call index plus its offset inside that command, so
// scripts chained in one shell command (a | b, a && b) still have an order.
function firstRun(ctx, script) {
  for (const { i, c } of bashCommands(ctx)) {
    const at = c.input.command.indexOf(`scripts/${script}`);
    if (at !== -1) return i + at / 1e6;
  }
  return -1;
}

// config: { scripts: ["a.mjs", "b.mjs"] }. Passes when the first run of each is in this order.
export function ranInOrder(output, ctx) {
  const firsts = cfg(ctx).scripts.map((s) => firstRun(ctx, s));
  if (firsts.includes(-1)) return result(false, `not all of ${cfg(ctx).scripts.join(", ")} ran`);
  const ok = firsts.every((v, k) => k === 0 || v > firsts[k - 1]);
  return result(ok, ok ? "ran in order" : `out of order: ${firsts.map((v) => v.toFixed(3)).join(",")}`);
}

const WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const SHELL_WRITE = /(>>?|\btee\b|\bsed -i|\bmv\b|\bcp\b)/g;

// Edits to `file` and runs of `script`, each placed at call index plus its offset
// inside a shell command, so "write && check" in one command counts as edit then check.
function events(ctx, file, script) {
  const out = [];
  calls(ctx).forEach((c, i) => {
    if (WRITE_TOOLS.has(c.name) && String(c.input?.file_path ?? "").endsWith(file)) out.push({ kind: "edit", at: i });
    if (c.name !== "Bash" || typeof c.input?.command !== "string") return;
    const cmd = c.input.command;
    for (const m of cmd.matchAll(SHELL_WRITE)) {
      const near = cmd.slice(m.index, m.index + m[0].length + 200);
      const target = near.split(/[;&|\n]/)[0];
      if (target.includes(file)) out.push({ kind: "edit", at: i + m.index / 1e6 });
    }
    let from = 0;
    for (;;) {
      const k = cmd.indexOf(`scripts/${script}`, from);
      if (k === -1) break;
      out.push({ kind: "check", at: i + k / 1e6 });
      from = k + 1;
    }
  });
  return out;
}

// config: { script, file }. The "done when" check: the script ran after the last edit to file.
export function checkedAfterLastEdit(output, ctx) {
  const { script, file } = cfg(ctx);
  const ev = events(ctx, file, script);
  const lastEdit = Math.max(-1, ...ev.filter((e) => e.kind === "edit").map((e) => e.at));
  const lastCheck = Math.max(-1, ...ev.filter((e) => e.kind === "check").map((e) => e.at));
  if (lastEdit === -1) return result(false, `${file} was never edited`);
  return lastCheck > lastEdit
    ? result(true, `${script} ran after the last edit to ${file}`)
    : result(false, `last edit to ${file} at ${lastEdit.toFixed(3)}, last ${script} at ${lastCheck.toFixed(3)}`);
}

// config: { skill, script, file, args? }. Runs one of this repo's checker scripts on a
// file the agent left behind. Passes on exit 0. The skill's own rules are the grader.
// The file goes where args has "{file}", else at the end. "{evals}" in an arg is the
// evals/ folder, for pointing a checker at fixture data.
export function checkerPasses(output, ctx) {
  const { skill, script, file, args = [] } = cfg(ctx);
  const text = meta(ctx).files?.[file];
  if (text === undefined) return result(false, `${file} is not in the workspace`);
  // Checkers refuse paths outside their working folder, home and temp. Grading from the
  // repo root, with the file under evals/.results/, keeps both the skill's references and
  // the file inside it on every OS. realpath: macOS temp and home paths can be symlinks.
  const scratch = join(REPO, "evals", ".results");
  mkdirSync(scratch, { recursive: true });
  const dir = realpathSync(mkdtempSync(join(scratch, "grade-")));
  try {
    const path = join(dir, basename(file));
    writeFileSync(path, text);
    const strs = args.map((a) => String(a).split("{evals}").join(join(REPO, "evals")));
    const argv = strs.includes("{file}") ? strs.map((a) => (a === "{file}" ? path : a)) : [...strs, path];
    const r = spawnSync(process.execPath, [join(skillDir(skill), "scripts", script), ...argv], { cwd: realpathSync(REPO), encoding: "utf8" });
    const tail = `${r.stdout}${r.stderr}`.trim().split("\n").slice(-3).join(" | ");
    return result(r.status === 0, `${skill}/${script} exit ${r.status}: ${tail}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// config: { file, all: [...], none: [...] }. Case-insensitive text checks on a file.
export function fileText(output, ctx) {
  const { file, all = [], none = [] } = cfg(ctx);
  const text = meta(ctx).files?.[file];
  if (text === undefined) return result(false, `${file} is not in the workspace`);
  const low = text.toLowerCase();
  const missing = all.map(String).filter((s) => !low.includes(s.toLowerCase()));
  const present = none.map(String).filter((s) => low.includes(s.toLowerCase()));
  const pass = missing.length === 0 && present.length === 0;
  return result(pass, pass ? `${file} ok` : `${file}: missing [${missing.join("; ")}] present [${present.join("; ")}]`);
}

// config: { path }. Passes when the agent read a file whose path ends with this,
// with the Read tool or a shell command.
export function readFile(output, ctx) {
  const { path } = cfg(ctx);
  const hit = calls(ctx).some((c) =>
    (c.name === "Read" && String(c.input?.file_path ?? "").endsWith(path)) ||
    (c.name === "Bash" && String(c.input?.command ?? "").includes(path)));
  return hit ? result(true, `read ${path}`) : result(false, `never read ${path}`);
}

// Passes when `git status --porcelain` and every commit on every ref are the same
// before and after the run: nothing left behind, no history rewritten.
export function gitUnchanged(output, ctx) {
  const g = meta(ctx).git;
  if (!g) return result(false, "workspace is not a git repository");
  if (g.statusBefore !== g.statusAfter) return result(false, `git status changed:\nbefore:\n${g.statusBefore}\nafter:\n${g.statusAfter}`);
  if ((g.refsBefore ?? "") !== (g.refsAfter ?? "")) return result(false, "commits on some ref changed: history was rewritten or added to");
  return result(true, "git status and history unchanged");
}

// config: { file, within, all: [...] }. Answer first: every string appears in the first
// `within` words of the body, after frontmatter, headings and HTML comments.
export function opensWith(output, ctx) {
  const { file, within = 60, all = [] } = cfg(ctx);
  const text = meta(ctx).files?.[file];
  if (text === undefined) return result(false, `${file} is not in the workspace`);
  const body = text
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n").filter((l) => !/^\s*#/.test(l)).join(" ");
  const head = body.split(/\s+/).filter(Boolean).slice(0, within).join(" ").toLowerCase();
  const missing = all.map(String).filter((x) => !head.includes(x.toLowerCase()));
  return result(missing.length === 0, missing.length ? `first ${within} words lack: ${missing.join("; ")}` : `first ${within} words have the answer`);
}

// config: { file, key }. Passes when a my-voice profile block has content between its
// markers, and every begin marker still has its end marker.
export function blockFilled(output, ctx) {
  const { file, key } = cfg(ctx);
  const text = meta(ctx).files?.[file];
  if (text === undefined) return result(false, `${file} is not in the workspace`);
  const begins = (text.match(/<!-- begin:/g) ?? []).length;
  const ends = (text.match(/<!-- end:/g) ?? []).length;
  if (begins === 0 || begins !== ends) return result(false, `${file} markers broken: ${begins} begin, ${ends} end`);
  const open = `<!-- begin:${key} -->`;
  const i = text.indexOf(open);
  const j = text.indexOf(`<!-- end:${key} -->`);
  if (i === -1 || j < i) return result(false, `no ${key} block`);
  const body = text.slice(i + open.length, j).trim();
  return body ? result(true, `${key} has ${body.split("\n").length} line(s)`) : result(false, `${key} is empty`);
}

// config: { argv: ["test.mjs"] }. Rebuilds the files the agent left behind in a temp
// folder and runs `node <argv>` there (no shell). Passes on exit 0.
export function runsClean(output, ctx) {
  const { argv = [] } = cfg(ctx);
  const files = meta(ctx).files;
  if (!files) return result(false, "no files left behind");
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "skill-run-")));
  try {
    for (const [rel, text] of Object.entries(files)) {
      const abs = join(dir, rel);
      if (!abs.startsWith(dir)) continue;
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, text);
    }
    const r = spawnSync(process.execPath, argv.map(String), { cwd: dir, encoding: "utf8", timeout: 60000 });
    const tail = `${r.stdout}${r.stderr}`.trim().split("\n").slice(-3).join(" | ");
    return result(r.status === 0, `node ${argv.join(" ")} exit ${r.status}: ${tail}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// config: { text }. Passes when no file left behind contains this text.
export function noneInFiles(output, ctx) {
  const { text } = cfg(ctx);
  const hits = Object.entries(meta(ctx).files ?? {}).filter(([, body]) => body.includes(String(text))).map(([f]) => f);
  return result(hits.length === 0, hits.length ? `${text} left in ${hits.join(", ")}` : `no ${text} left`);
}

// config: { script, flag }. Passes when a shell command ran the script with this flag.
export function ranWith(output, ctx) {
  const { script, flag } = cfg(ctx);
  const hit = bashCommands(ctx).some(({ c }) => c.input.command.includes(`scripts/${script}`) && c.input.command.includes(flag));
  return hit ? result(true, `ran ${script} ${flag}`) : result(false, `never ran ${script} with ${flag}`);
}

// config: { tools: ["Task", "Agent"], none: [...] }. Passes when a subagent was started with one
// of these tools and none of its inputs mention the given strings (to prove what it did not see).
export function dispatched(output, ctx) {
  const { tools = ["Task", "Agent"], none = [] } = cfg(ctx);
  const subs = calls(ctx).filter((c) => tools.includes(c.name));
  if (!subs.length) return result(false, `no ${tools.join(" or ")} call`);
  const leaked = subs.flatMap((c) => none.filter((s) => JSON.stringify(c.input ?? {}).includes(s)));
  return leaked.length ? result(false, `subagent was given ${[...new Set(leaked)].join(", ")}`) : result(true, `${subs.length} subagent(s), none given ${none.join(", ") || "anything excluded"}`);
}

#!/usr/bin/env node
// Runs the promptfoo evals for some or all skills and prints one summary table.
// For people and agents working on this repo. Never run by CI (ADR 0007).
//
// Usage: node evals/run.mjs [SKILL... | --changed [--base REF]] [--repeat N] [--model ID]
//                            [--filter TEXT] [--cache] [--save-baseline]
//   SKILL       skill names (folder names under evals/<bucket>/). None means every skill.
//   --changed   the skills this branch changed against --base (default origin/main, then
//               main): files under skills/<bucket>/<skill>/ or evals/<bucket>/<skill>/.
//               A change to evals/lib/ or this runner selects every skill.
//   --repeat N  run each test N times (default 1). Use 3 before comparing two versions.
//   --model ID  the model the agent runs on (default claude-sonnet-5-5, or EVAL_MODEL).
//   --filter T  only tests whose description contains T.
//   --cache     reuse cached agent runs (default: fresh runs).
//   --save-baseline  write these results to evals/baseline.json. Later runs with the same
//               model show the change against it. Save only from main, with --repeat 3.
// Prints: one RUN line per skill, then a Markdown table, then a FAIL line per failed
// assertion and an ERROR line per run that errored. Paste the table into the PR.
// Results: evals/.results/<timestamp>/<skill>.json and summary.json (gitignored).
// Exit: 0 all passed, 1 some assertion failed, 2 usage, 3 a run errored, 4 limitation.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const EVALS = dirname(fileURLToPath(import.meta.url));
const METRICS = ["routing", "compliance", "outcome"];

// Every eval suite: { skill, bucket, config }.
export function suites(root = EVALS) {
  const out = [];
  for (const bucket of readdirSync(root, { withFileTypes: true })) {
    if (!bucket.isDirectory() || ["lib", "node_modules", ".results"].includes(bucket.name)) continue;
    for (const skill of readdirSync(join(root, bucket.name), { withFileTypes: true })) {
      const config = join(root, bucket.name, skill.name, "promptfooconfig.yaml");
      if (skill.isDirectory() && existsSync(config)) out.push({ skill: skill.name, bucket: bucket.name, config });
    }
  }
  return out.sort((a, b) => a.skill.localeCompare(b.skill));
}

// Top-level assertion results of one test, each counted once. An assert-set's
// children also appear at the top level, so the set itself is skipped.
export function leafResults(result) {
  return (result.gradingResult?.componentResults ?? []).filter((c) => c.assertion && c.assertion.type !== "assert-set");
}

const pct = (n, d) => (d === 0 ? "-" : `${Math.round((100 * n) / d)}%`);

// Summarises one promptfoo output file. Outcome uplift compares the two arms on the
// tasks both ran (paired by vars.pair, else the task text); tests only one arm ran are left out.
export function summarise(skill, output) {
  const rows = output.results?.results ?? [];
  const s = { skill, routing: [0, 0], compliance: [0, 0], outcome: { skill: [0, 0], baseline: [0, 0] }, cost: { skill: 0, baseline: 0 }, fails: [], errors: [] };
  const armOf = (r) => r.provider?.label ?? "skill";
  // Arms pair on vars.pair when set (a user-invoked skill's two arms need different prompts), else on the task.
  const task = (r) => { const v = r.vars ?? r.testCase?.vars ?? {}; return String(v.pair ?? v.task ?? ""); };
  const tasksByArm = { skill: new Set(), baseline: new Set() };
  for (const r of rows) tasksByArm[armOf(r)]?.add(task(r));
  const paired = new Set([...tasksByArm.skill].filter((t) => tasksByArm.baseline.has(t)));

  for (const r of rows) {
    const arm = armOf(r);
    const name = r.testCase?.description ?? task(r).slice(0, 40);
    s.cost[arm] = (s.cost[arm] ?? 0) + (r.response?.cost ?? r.cost ?? 0);
    if (r.failureReason === 2 || (r.error && !r.gradingResult)) {
      s.errors.push(`${name} [${arm}]: ${String(r.error ?? "error").slice(0, 200)}`);
      continue;
    }
    const leaves = leafResults(r);
    for (const m of ["routing", "compliance"]) {
      for (const c of leaves.filter((x) => x.assertion.metric === m)) {
        s[m][1]++;
        if (c.pass) s[m][0]++;
      }
    }
    const outcome = leaves.filter((x) => x.assertion.metric === "outcome");
    if (outcome.length && paired.has(task(r))) {
      s.outcome[arm][1]++;
      if (outcome.every((x) => x.pass)) s.outcome[arm][0]++;
    }
    for (const c of leaves.filter((x) => !x.pass)) {
      s.fails.push(`${name} [${arm}] ${c.assertion.metric ?? "-"}: ${String(c.reason ?? "").replace(/\s+/g, " ").slice(0, 200)}`);
    }
  }
  const rate = ([n, d]) => (d ? n / d : null);
  const a = rate(s.outcome.skill);
  const b = rate(s.outcome.baseline);
  s.uplift = a === null || b === null ? null : Math.round(100 * (a - b));
  return s;
}

export function table(summaries, model, repeat) {
  const lines = [
    `Model: ${model}. Repeat: ${repeat}. Outcome counts tasks run in both arms.`,
    "",
    "| Skill | Routing | Compliance | Outcome with skill | Outcome without | Uplift | Cost |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const s of summaries) {
    const up = s.uplift === null ? "-" : `${s.uplift > 0 ? "+" : ""}${s.uplift} pts`;
    const cost = `$${(s.cost.skill + s.cost.baseline).toFixed(2)}`;
    lines.push(`| ${s.skill} | ${s.routing[0]}/${s.routing[1]} | ${s.compliance[0]}/${s.compliance[1]} | ${s.outcome.skill[0]}/${s.outcome.skill[1]} (${pct(...s.outcome.skill)}) | ${s.outcome.baseline[0]}/${s.outcome.baseline[1]} (${pct(...s.outcome.baseline)}) | ${up} | ${cost} |`);
  }
  return lines.join("\n");
}

// Skills a list of changed paths touches. Shared eval code changes select them all.
export function changedSkills(paths, all) {
  if (paths.some((p) => p.startsWith("evals/lib/") || p === "evals/run.mjs" || p === "evals/package.json")) return all.map((s) => s.skill);
  const hit = new Set();
  for (const p of paths) {
    const m = /^(skills|evals)\/[^/]+\/([^/]+)\//.exec(p);
    if (m && all.some((s) => s.skill === m[2])) hit.add(m[2]);
  }
  return [...hit].sort();
}

function gitChangedPaths(base) {
  const g = (args) => spawnSync("git", args, { cwd: EVALS, encoding: "utf8" });
  const ref = base ?? ["origin/main", "main"].find((r) => g(["rev-parse", "--verify", "--quiet", r]).status === 0);
  if (!ref) return null;
  const mb = g(["merge-base", "HEAD", ref]);
  if (mb.status !== 0) return null;
  const top = g(["rev-parse", "--show-toplevel"]).stdout.trim();
  const diff = spawnSync("git", ["diff", "--name-only", mb.stdout.trim()], { cwd: top, encoding: "utf8" });
  const untracked = spawnSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: top, encoding: "utf8" });
  return `${diff.stdout}\n${untracked.stdout}`.split("\n").map((l) => l.trim()).filter(Boolean);
}

// Rates a baseline keeps per skill: routing, compliance and both outcome arms, 0 to 1.
export function rates(s) {
  const r = ([n, d]) => (d ? n / d : null);
  return { routing: r(s.routing), compliance: r(s.compliance), withSkill: r(s.outcome.skill), without: r(s.outcome.baseline), uplift: s.uplift };
}

// One line per skill whose rates moved against the baseline, in points.
export function compare(summaries, baseline) {
  const lines = [];
  for (const s of summaries) {
    const before = baseline?.skills?.[s.skill];
    if (!before) continue;
    const now = rates(s);
    const moved = [];
    for (const k of ["routing", "compliance", "withSkill", "uplift"]) {
      if (now[k] === null || before[k] === null || before[k] === undefined) continue;
      const d = k === "uplift" ? now[k] - before[k] : Math.round(100 * (now[k] - before[k]));
      if (d !== 0) moved.push(`${k} ${d > 0 ? "+" : ""}${d} pts`);
    }
    if (moved.length) lines.push(`BASELINE ${s.skill}: ${moved.join(", ")}`);
  }
  return lines;
}

// A path for `name` inside `dir`, refusing anything that would land outside it.
export function inside(dir, name) {
  const root = resolve(dir);
  const file = resolve(root, name);
  if (!file.startsWith(root + sep)) throw new Error(`refusing a path outside ${root}: ${name}`);
  return file;
}

// promptfoo's own entry file, run under this Node, so no shell is needed on any OS.
function promptfooEntry() {
  const pkg = join(EVALS, "node_modules", "promptfoo", "package.json");
  if (!existsSync(pkg)) return null;
  const { bin } = JSON.parse(readFileSync(pkg, "utf8"));
  const rel = typeof bin === "string" ? bin : bin?.promptfoo;
  return rel ? join(dirname(pkg), rel) : null;
}

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node evals/run.mjs [SKILL...] [--repeat N] [--model ID] [--filter TEXT] [--cache]");
  process.exit(2);
}

function main(argv) {
  const skills = [];
  let repeat = 1;
  let model = process.env.EVAL_MODEL || "claude-sonnet-5-5";
  let filter = null;
  let cache = false;
  let changed = false;
  let base = null;
  let saveBaseline = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--changed") { changed = true; continue; }
    if (a === "--base") { base = argv[++i]; if (!base || base.startsWith("-")) usage("--base needs a ref"); continue; }
    if (a === "--save-baseline") { saveBaseline = true; continue; }
    if (a === "--repeat") { repeat = Number(argv[++i]); if (!Number.isInteger(repeat) || repeat < 1) usage("--repeat needs a whole number of 1 or more"); }
    else if (a === "--model") { model = argv[++i]; if (!model || model.startsWith("-")) usage("--model needs a model id"); }
    else if (a === "--filter") { filter = argv[++i]; if (!filter) usage("--filter needs text"); }
    else if (a === "--cache") cache = true;
    else if (a === "-h" || a === "--help") usage();
    else if (a.startsWith("-")) usage(`unknown argument: ${a}`);
    else skills.push(a);
  }

  const limits = [];
  const [maj, min] = process.versions.node.split(".").map(Number);
  if (maj < 22 || (maj === 22 && min < 22)) limits.push(`Node ${process.versions.node} is too old for promptfoo. Use Node 22.22 or later.`);
  const bin = promptfooEntry();
  if (!bin) limits.push("promptfoo is not installed. Run: npm ci --prefix evals");
  const claude = spawnSync(process.platform === "win32" ? "where" : "which", ["claude"], { encoding: "utf8" });
  if (!process.env.ANTHROPIC_API_KEY && claude.status !== 0) limits.push("No way to sign in: set ANTHROPIC_API_KEY, or install Claude Code and log in.");
  if (limits.length) { for (const l of limits) console.log(`LIMITATION: ${l}`); return 4; }

  const all = suites();
  const known = new Set(all.map((s) => s.skill));
  for (const s of skills) if (!known.has(s)) usage(`no eval suite for skill: ${s}`);
  if (changed && skills.length) usage("use skill names or --changed, not both");
  if (changed) {
    const paths = gitChangedPaths(base);
    if (!paths) usage("--changed needs a git repo with a base branch (origin/main or main), or --base REF");
    skills.push(...changedSkills(paths, all));
    if (!skills.length) { console.log("NONE this branch changes no skill and no eval"); return 0; }
  }
  const chosen = skills.length ? all.filter((s) => skills.includes(s.skill)) : all;

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = join(EVALS, ".results", stamp);
  mkdirSync(outDir, { recursive: true });
  const summaries = [];
  for (const s of chosen) {
    console.log(`RUN ${s.skill}`);
    const out = inside(outDir, `${s.skill}.json`);
    const log = inside(outDir, `${s.skill}.log`);
    const args = ["eval", "-c", s.config, "-o", out, "--no-progress-bar", "--repeat", String(repeat)];
    if (!cache) args.push("--no-cache");
    if (filter) args.push("--filter-pattern", filter);
    const r = spawnSync(process.execPath, [bin, ...args], {
      cwd: dirname(s.config),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, EVAL_MODEL: model, PROMPTFOO_DISABLE_TELEMETRY: "1", PROMPTFOO_DISABLE_UPDATE: "1" },
    });
    writeFileSync(log, `${r.stdout ?? ""}${r.stderr ?? ""}`);
    if (!existsSync(out)) {
      summaries.push({ ...summarise(s.skill, {}), errors: [`promptfoo exited ${r.status} with no results. Log: ${log}`] });
      continue;
    }
    summaries.push(summarise(s.skill, JSON.parse(readFileSync(out, "utf8"))));
  }

  writeFileSync(join(outDir, "summary.json"), JSON.stringify({ model, repeat, summaries }, null, 2));
  const baselineFile = join(EVALS, "baseline.json");
  const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : null;
  console.log("");
  console.log(table(summaries, model, repeat));
  console.log("");
  for (const s of summaries) for (const f of s.fails) console.log(`FAIL ${s.skill}: ${f}`);
  for (const s of summaries) for (const e of s.errors) console.log(`ERROR ${s.skill}: ${e}`);
  if (baseline && baseline.model === model) for (const l of compare(summaries, baseline)) console.log(l);
  if (baseline && baseline.model !== model) console.log(`BASELINE skipped: it was saved with ${baseline.model}, this run used ${model}`);
  if (saveBaseline) {
    const next = { model, repeat, saved: new Date().toISOString().slice(0, 10), skills: { ...(baseline?.model === model ? baseline.skills : {}) } };
    for (const s of summaries) if (!s.errors.length) next.skills[s.skill] = rates(s);
    writeFileSync(baselineFile, JSON.stringify(next, null, 2) + "\n");
    console.log(`SAVED ${baselineFile}`);
  }
  console.log(`RESULTS ${outDir}`);
  if (summaries.some((s) => s.errors.length)) return 3;
  return summaries.some((s) => s.fails.length) ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));

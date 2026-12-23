// A promptfoo provider that runs Claude Code on one fixture, in one of two arms:
//   skill     this repo's plugin is loaded, so every shipped skill is available
//   baseline  no plugin, the same agent with no skills
// Each call builds a fresh workspace from the test's fixture, runs the agent in it,
// then hands the files the agent left behind to the assertions as metadata.files,
// because the workspace is deleted before assertions run.
//
// Test vars it reads:
//   fixture  folder to copy, relative to evals/. A setup.mjs inside it is
//            run in the workspace after the copy (for git history and the like) and
//            is not copied itself.
//   env      extra environment for the agent. "{ws}" in a value is the workspace path;
//            PATH values are put in front of the current PATH.
//   agent    claude-agent-sdk options for this test only, such as max_turns.
// Provider config: { arm: "skill" | "baseline", ...any claude-agent-sdk option }.
// Env: EVAL_MODEL (default claude-sonnet-5-5), EVAL_MAX_BUDGET_USD (default 2).

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadApiProvider } from "promptfoo";

export const REPO = resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const EVALS = join(REPO, "evals");
const SKILL_DIRS = ["writing", "engineering", "legal"].map((b) => join(REPO, "skills", b));
const MAX_FILE = 256 * 1024;
const SKIP = new Set([".git", "node_modules"]);

const git = (cwd, args) => spawnSync("git", args, { cwd, encoding: "utf8" });

// Text files in the workspace, keyed by path relative to it.
export function readTree(root) {
  const files = {};
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (e.isFile() && statSync(abs).size <= MAX_FILE) {
        const buf = readFileSync(abs);
        if (!buf.includes(0)) files[relative(root, abs).split("\\").join("/")] = buf.toString("utf8");
      }
    }
  };
  walk(root);
  return files;
}

export function buildWorkspace(fixtureDir) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), "skill-eval-")));
  if (!fixtureDir) return ws;
  if (!existsSync(fixtureDir)) throw new Error(`fixture not found: ${fixtureDir}`);
  cpSync(fixtureDir, ws, { recursive: true, filter: (src) => !src.endsWith("setup.mjs") });
  const setup = join(fixtureDir, "setup.mjs");
  if (existsSync(setup)) {
    const r = spawnSync(process.execPath, [setup], { cwd: ws, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`fixture setup failed: ${r.stderr || r.stdout}`);
  }
  return ws;
}

export default class SkillAgent {
  constructor(options = {}) {
    this.options = options;
    this.config = options.config ?? {};
    this.arm = this.config.arm ?? "skill";
    this.label = options.label ?? this.arm;
  }

  id() {
    return `skill-agent:${this.arm}`;
  }

  agentConfig(ws, vars = {}) {
    const { arm, ...rest } = this.config;
    const extra = {};
    for (const [k, v] of Object.entries(vars.env ?? {})) {
      const val = String(v).split("{ws}").join(ws);
      extra[k] = k === "PATH" ? `${val}${delimiter}${process.env.PATH ?? ""}` : val;
    }
    return {
      apiKeyRequired: !!process.env.ANTHROPIC_API_KEY,
      model: process.env.EVAL_MODEL || "claude-sonnet-5-5",
      max_turns: 40,
      max_budget_usd: Number(process.env.EVAL_MAX_BUDGET_USD || 2),
      permission_mode: "dontAsk",
      append_allowed_tools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
      // No user or project settings: the agent sees this plugin and nothing else installed.
      setting_sources: [],
      ...(this.arm === "skill" ? { plugins: [{ type: "local", path: REPO }], skills: "all" } : {}),
      env: {
        // my-voice and the voice skills use a profile inside the workspace, never the real one.
        MY_VOICE_DIR: join(ws, ".my-voice"),
        // Peer lookups in adversarial-review stay inside this repo.
        ADVERSARIAL_REVIEW_SKILL_DIRS: SKILL_DIRS.join(process.platform === "win32" ? ";" : ":"),
        ADVERSARIAL_REVIEW_STATE: join(ws, "..", `${ws.split(/[\\/]/).pop()}-peers.json`),
        GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@example.com",
        GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@example.com",
        ...extra,
      },
      ...rest,
      ...(vars.agent ?? {}),
      working_dir: ws,
    };
  }

  async callApi(prompt, context = {}) {
    const vars = context.vars ?? {};
    const fixture = vars.fixture ? resolve(EVALS, String(vars.fixture)) : null;
    if (fixture && !fixture.startsWith(EVALS)) return { error: `skill-agent: fixture outside evals/: ${vars.fixture}` };
    let ws;
    try {
      ws = buildWorkspace(fixture);
      const isGit = existsSync(join(ws, ".git"));
      const statusBefore = isGit ? git(ws, ["status", "--porcelain"]).stdout : null;
      const refsBefore = isGit ? git(ws, ["log", "--all", "--format=%H"]).stdout : null;
      const inner = await loadApiProvider("anthropic:claude-agent-sdk", {
        options: { config: this.agentConfig(ws, vars) },
        basePath: EVALS,
      });
      const res = await inner.callApi(prompt, context);
      const statusAfter = isGit ? git(ws, ["status", "--porcelain"]).stdout : null;
      const refsAfter = isGit ? git(ws, ["log", "--all", "--format=%H"]).stdout : null;
      res.metadata = {
        ...(res.metadata ?? {}),
        arm: this.arm,
        workspace: ws,
        files: readTree(ws),
        git: isGit ? { statusBefore, statusAfter, refsBefore, refsAfter } : null,
      };
      return res;
    } catch (e) {
      return { error: `skill-agent: ${e.message}` };
    } finally {
      if (ws) rmSync(ws, { recursive: true, force: true });
    }
  }
}

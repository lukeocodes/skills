import { test } from "node:test";
import assert from "node:assert/strict";
import { leafResults, suites, summarise, table } from "../../evals/run.mjs";

const leaf = (metric, pass, type = "javascript") => ({ pass, reason: pass ? "ok" : "nope", assertion: { type, metric } });
const row = (arm, task, leaves, extra = {}) => ({
  provider: { label: arm }, vars: { task }, testCase: { description: `${task}: ${arm}` },
  gradingResult: { componentResults: leaves }, response: { cost: 0.1 }, ...extra,
});

test("leafResults: an assert-set is skipped, its children are counted once", () => {
  const r = row("skill", "t", [leaf("outcome", true), { pass: true, assertion: { type: "assert-set" } }]);
  assert.equal(leafResults(r).length, 1);
});

test("summarise: routing and compliance count assertions, outcome counts paired tasks", () => {
  const out = { results: { results: [
    row("skill", "fix", [leaf("routing", true), leaf("compliance", false), leaf("outcome", true)]),
    row("baseline", "fix", [leaf("outcome", false)]),
    row("skill", "write", [leaf("routing", false), leaf("outcome", true)]),
    row("baseline", "write", [leaf("outcome", true)]),
    row("skill", "near-miss", [leaf("routing", true), leaf("outcome", true)]),
  ] } };
  const s = summarise("x", out);
  assert.deepEqual(s.routing, [2, 3]);
  assert.deepEqual(s.compliance, [0, 1]);
  assert.deepEqual(s.outcome, { skill: [2, 2], baseline: [1, 2] }, "the near-miss has no baseline, so it is left out");
  assert.equal(s.uplift, 50);
  assert.equal(s.fails.length, 3);
  assert.ok(Math.abs(s.cost.skill - 0.3) < 1e-9);
});

test("summarise: a provider error is an error, not a failed assertion", () => {
  const out = { results: { results: [{ provider: { label: "skill" }, vars: { task: "t" }, failureReason: 2, error: "boom" }] } };
  const s = summarise("x", out);
  assert.equal(s.errors.length, 1);
  assert.equal(s.fails.length, 0);
  assert.equal(s.uplift, null);
});

test("table: one row per skill, uplift signed", () => {
  const s = summarise("x", { results: { results: [
    row("skill", "t", [leaf("outcome", true)]), row("baseline", "t", [leaf("outcome", false)]),
  ] } });
  const t = table([s], "m", 1);
  assert.match(t, /^\| x \| 0\/0 \| 0\/0 \| 1\/1 \(100%\) \| 0\/1 \(0%\) \| \+100 pts \| \$0\.20 \|$/m);
});

test("suites: finds every promptfooconfig.yaml under a bucket", () => {
  const all = suites();
  assert.ok(all.some((s) => s.skill === "no-claudisms" && s.bucket === "writing"));
  assert.ok(all.every((s) => !["lib", "node_modules", ".results"].includes(s.bucket)));
});

test("summarise: vars.pair pairs arms whose prompts differ", () => {
  const r = (arm, task, pass) => ({ ...row(arm, task, [leaf("outcome", pass)]), vars: { task, pair: "p1" } });
  const s = summarise("x", { results: { results: [r("skill", "/plugin:x go", true), r("baseline", "do the thing", false)] } });
  assert.deepEqual(s.outcome, { skill: [1, 1], baseline: [0, 1] });
  assert.equal(s.uplift, 100);
});

test("changedSkills: maps changed paths to skills, shared eval code selects all", async () => {
  const { changedSkills } = await import("../../evals/run.mjs");
  const all = [{ skill: "seo" }, { skill: "aeo" }, { skill: "watch-pr" }];
  assert.deepEqual(changedSkills(["skills/writing/seo/SKILL.md", "README.md"], all), ["seo"]);
  assert.deepEqual(changedSkills(["evals/engineering/watch-pr/promptfooconfig.yaml"], all), ["watch-pr"]);
  assert.deepEqual(changedSkills(["evals/lib/assert.mjs"], all), ["seo", "aeo", "watch-pr"]);
  assert.deepEqual(changedSkills(["docs/x.md"], all), []);
});

test("compare: reports only what moved, in points", async () => {
  const { compare, summarise } = await import("../../evals/run.mjs");
  const s = summarise("seo", { results: { results: [
    row("skill", "t", [leaf("routing", true), leaf("outcome", true)]), row("baseline", "t", [leaf("outcome", false)]),
  ] } });
  const base = { skills: { seo: { routing: 0.5, compliance: null, withSkill: 1, without: 0, uplift: 100 } } };
  assert.deepEqual(compare([s], base), ["BASELINE seo: routing +50 pts"]);
  assert.deepEqual(compare([s], { skills: {} }), []);
});

test("inside: keeps a path inside its folder", async () => {
  const { inside } = await import("../../evals/run.mjs");
  const { join, resolve } = await import("node:path");
  const dir = resolve("results");
  assert.equal(inside(dir, "seo.json"), join(dir, "seo.json"));
  assert.throws(() => inside(dir, "../escape.json"));
  assert.throws(() => inside(dir, join("..", "..", "etc", "passwd")));
});

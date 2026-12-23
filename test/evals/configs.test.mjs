// Checks every eval suite's shape without running a model: providers, fixtures,
// assertion functions and metrics all resolve. A broken suite fails here, for free.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import * as asserts from "../../evals/lib/assert.mjs";
import { suites } from "../../evals/run.mjs";

const EVALS = resolve(fileURLToPath(new URL("../../evals", import.meta.url)));
const METRICS = new Set(["routing", "compliance", "outcome"]);

const leaves = (list = []) => list.flatMap((a) => (a.type === "assert-set" ? leaves(a.assert) : [a]));

for (const s of suites(EVALS)) {
  test(`${s.skill}: suite resolves`, () => {
    const cfg = parse(readFileSync(s.config, "utf8"), { merge: true });
    const dir = dirname(s.config);
    const labels = new Set();
    for (const p of cfg.providers) {
      assert.equal(p.id, "file://../../lib/agent.mjs", "providers use lib/agent.mjs");
      assert.ok(["skill", "baseline"].includes(p.config?.arm), `arm is skill or baseline: ${p.label}`);
      labels.add(p.label);
    }
    assert.ok(cfg.tests.length > 0, "has tests");
    for (const t of cfg.tests) {
      const name = t.description;
      assert.ok(name, "every test has a description");
      assert.ok(Array.isArray(t.providers) && t.providers.length === 1 && labels.has(t.providers[0]), `${name}: names one arm`);
      assert.ok(t.vars?.task, `${name}: has vars.task`);
      if (t.vars.fixture) assert.ok(existsSync(join(EVALS, t.vars.fixture)), `${name}: fixture ${t.vars.fixture} exists`);
      for (const a of leaves(t.assert)) {
        assert.ok(METRICS.has(a.metric), `${name}: ${a.type} has a metric (routing, compliance or outcome)`);
        if (a.type === "javascript" && String(a.value).startsWith("file://")) {
          const [file, fn] = String(a.value).slice("file://".length).split(":");
          assert.equal(resolve(dir, file), join(EVALS, "lib", "assert.mjs"), `${name}: uses lib/assert.mjs`);
          assert.equal(typeof asserts[fn], "function", `${name}: lib/assert.mjs exports ${fn}`);
        }
        if (a.type === "skill-used" || a.type === "not-skill-used") {
          assert.equal(a.value, `lukeocodes-skills:${s.skill}`, `${name}: ${a.type} names this suite's skill`);
        }
      }
    }
  });
}

// Every shipped skill has a suite that tests what its invocation mode allows.
const REPO = resolve(EVALS, "..");
const plugin = JSON.parse(readFileSync(join(REPO, ".claude-plugin", "plugin.json"), "utf8"));
const bySkill = new Map(suites(EVALS).map((s) => [s.skill, s]));

for (const path of plugin.skills) {
  const name = path.split("/").pop();
  test(`${name}: has an eval suite that fits its invocation mode`, () => {
    const s = bySkill.get(name);
    assert.ok(s, `no evals/<bucket>/${name}/promptfooconfig.yaml`);
    assert.equal(s.bucket, path.split("/")[2], "suite lives in the skill's bucket");
    const cfg = parse(readFileSync(s.config, "utf8"));
    const all = cfg.tests.flatMap((t) => leaves(t.assert));
    const skillMd = readFileSync(join(REPO, path, "SKILL.md"), "utf8");
    const userInvoked = /^disable-model-invocation:\s*true\s*$/m.test(skillMd);
    if (userInvoked) {
      assert.ok(cfg.tests.some((t) => String(t.vars.task).startsWith(`/lukeocodes-skills:${name}`)), "a user-invoked skill is started by its slash command");
    } else {
      assert.ok(all.filter((a) => a.type === "skill-used").length >= 2, "a model-invoked skill has two tasks that should load it");
      assert.ok(all.some((a) => a.type === "not-skill-used"), "a model-invoked skill has a near miss");
    }
    assert.ok(all.some((a) => a.metric === "compliance"), "checks at least one of the skill's steps");
    assert.ok(all.some((a) => a.metric === "outcome"), "checks at least one outcome");
  });
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PEERS, findPeer, status } from "../../skills/engineering/adversarial-review/scripts/peers.mjs";

const SCRIPT = fileURLToPath(new URL("../../skills/engineering/adversarial-review/scripts/peers.mjs", import.meta.url));
const tdd = PEERS.find((p) => p.name === "tdd");
const prc = PEERS.find((p) => p.name === "prove-root-cause");

function skill(root, name, body, files = []) {
  const dir = join(root, ...name.split("/"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), body);
  for (const f of files) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), "");
  }
  return dir;
}

test("findPeer: matches on the fingerprint, not just the folder name", () => {
  const root = mkdtempSync(join(tmpdir(), "adv-peers-"));
  skill(root, "tdd", "---\nname: tdd\n---\nsomething else entirely\n");
  assert.equal(findPeer(tdd, [root]), null);
  const real = mkdtempSync(join(tmpdir(), "adv-peers-"));
  const dir = skill(real, "tdd", "## Anti-patterns\n- **Tautological**: ...\n");
  assert.equal(findPeer(tdd, [root, real]), dir);
});

test("findPeer: a file fingerprint is checked, and nested plugin folders are searched", () => {
  const root = mkdtempSync(join(tmpdir(), "adv-peers-"));
  skill(root, "cache/vendor/plugin/1.0.0/skills/prove-root-cause", "# x\n");
  assert.equal(findPeer(prc, [root]), null);
  const dir = skill(root, "cache/vendor/plugin/1.0.1/skills/prove-root-cause", "# x\n", ["scripts/probes.mjs"]);
  assert.equal(findPeer(prc, [root]), dir);
});

test("status: only missing peers with no recorded answer are asked about", () => {
  const root = mkdtempSync(join(tmpdir(), "adv-peers-"));
  skill(root, "tdd", "Tautological");
  const peers = PEERS.filter((p) => ["tdd", "codebase-design", "code-review"].includes(p.name));
  const { ask, rows } = status(peers, [root], { peers: { "codebase-design": { status: "skipped" } } });
  assert.deepEqual(ask, ["code-review"]);
  assert.equal(rows.find((r) => r.name === "codebase-design").decision, "skipped");
});

function run(args, state, dirs) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    env: { ...process.env, ADVERSARIAL_REVIEW_STATE: state, ADVERSARIAL_REVIEW_SKILL_DIRS: dirs },
  });
}

test("cli: a recorded answer stops the ask, and forget brings it back", () => {
  const tmp = mkdtempSync(join(tmpdir(), "adv-peers-"));
  const state = join(tmp, "nested", "peers.json");
  const dirs = join(tmp, "empty");
  let r = run(["status", "--lens", "tests"], state, dirs);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ASK tdd$/m);
  assert.match(r.stdout, /^INSTALL tdd: npx skills@latest add mattpocock\/skills --skill tdd/m);

  r = run(["record", "tdd", "skipped"], state, dirs);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(readFileSync(state, "utf8")).peers.tdd.status, "skipped");

  r = run(["status", "--lens", "tests"], state, dirs);
  assert.match(r.stdout, /^PEER tdd lens=tests found=- decision=skipped$/m);
  assert.match(r.stdout, /^ASK none$/m);

  run(["forget", "tdd"], state, dirs);
  assert.match(run(["status", "--lens", "tests"], state, dirs).stdout, /^ASK tdd$/m);
});

test("cli: unknown peers and decisions are usage errors", () => {
  const tmp = mkdtempSync(join(tmpdir(), "adv-peers-"));
  assert.equal(run(["record", "nope", "skipped"], join(tmp, "s.json"), tmp).status, 2);
  assert.equal(run(["record", "tdd", "maybe"], join(tmp, "s.json"), tmp).status, 2);
  assert.equal(run(["bogus"], join(tmp, "s.json"), tmp).status, 2);
});

test("cli: a corrupt state file is treated as empty, not a crash", () => {
  const tmp = mkdtempSync(join(tmpdir(), "adv-peers-"));
  const state = join(tmp, "peers.json");
  writeFileSync(state, "{not json");
  const r = run(["status", "--lens", "tests"], state, tmp);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ASK tdd$/m);
});

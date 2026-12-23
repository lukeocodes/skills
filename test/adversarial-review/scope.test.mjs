import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { analyse, classify, parseNameStatus, size } from "../../skills/engineering/adversarial-review/scripts/scope.mjs";

const SCRIPT = fileURLToPath(new URL("../../skills/engineering/adversarial-review/scripts/scope.mjs", import.meta.url));

test("classify: each kind from a representative path", () => {
  const cases = {
    "src/cart.ts": "code",
    "src/cart.test.ts": "test",
    "pkg/cart_test.go": "test",
    "tests/test_cart.py": "test",
    "src/__tests__/cart.tsx": "test",
    ".github/workflows/check.yml": "infra",
    "Dockerfile": "infra",
    "infra/main.tf": "infra",
    "wrangler.toml": "infra",
    "skills/x/SKILL.md": "prompt",
    "AGENTS.md": "prompt",
    "docs/guide.md": "prose",
    "package.json": "config",
    ".gitignore": "config",
    "package-lock.json": "lockfile",
    "data/rates.csv": "data",
    "logo.png": "binary",
    "LICENSE": "other",
  };
  for (const [path, kind] of Object.entries(cases)) assert.equal(classify(path), kind, path);
});

test("analyse: code without a test change raises the no-test-change signal", () => {
  const out = analyse([{ path: "src/a.ts", kind: "code", status: "M" }]);
  assert.deepEqual(out.signals, ["no-test-change: 1 code file(s) changed and no test file changed"]);
  assert.deepEqual(out.lenses, ["correctness", "spec", "standards", "tests", "design", "security", "adversary"]);
});

test("analyse: a test change alongside code clears the signal", () => {
  const out = analyse([
    { path: "src/a.ts", kind: "code", status: "M" },
    { path: "src/a.test.ts", kind: "test", status: "M" },
  ]);
  assert.deepEqual(out.signals, []);
});

test("analyse: deleting code alone needs no test", () => {
  assert.deepEqual(analyse([{ path: "src/a.ts", kind: "code", status: "D" }]).signals, []);
});

test("analyse: prose gets the prose lens and no code lenses", () => {
  assert.deepEqual(analyse([{ path: "post.md", kind: "prose", status: "M" }]).lenses, ["correctness", "spec", "prose", "adversary"]);
});

test("analyse: a lockfile alone gets security and no adversary", () => {
  assert.deepEqual(analyse([{ path: "package-lock.json", kind: "lockfile", status: "M" }]).lenses, ["security"]);
});

test("size: small at or under 3 files and 150 changed lines, else large", () => {
  const f = (added, removed = "0") => ({ path: "x", kind: "code", status: "M", added, removed });
  assert.equal(size([f("100", "50")]), "small");
  assert.equal(size([f("100", "51")]), "large");
  assert.equal(size([f("1"), f("1"), f("1")]), "small");
  assert.equal(size([f("1"), f("1"), f("1"), f("1")]), "large");
  assert.equal(size([f("-", "-")]), "large", "a binary change is large");
});

test("parseNameStatus: keeps the new path of a rename", () => {
  const out = parseNameStatus("M\0a.js\0R100\0old.js\0new.js\0A\0b.js\0");
  assert.deepEqual(out, [
    { status: "M", path: "a.js" },
    { status: "R", path: "new.js", from: "old.js" },
    { status: "A", path: "b.js" },
  ]);
});

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "adv-scope-"));
  const g = (...args) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  g("init", "-q", "-b", "main");
  g("config", "user.email", "t@example.com");
  g("config", "user.name", "t");
  g("config", "commit.gpgsign", "false");
  writeFileSync(join(dir, "a.js"), "export const a = 1;\n");
  g("add", ".");
  g("commit", "-qm", "init");
  g("checkout", "-qb", "feature");
  return { dir, g };
}

test("cli: scopes committed, unstaged and untracked changes against main", () => {
  const { dir, g } = repo();
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "b.js"), "export const b = 2;\n");
  g("add", ".");
  g("commit", "-qm", "b");
  writeFileSync(join(dir, "a.js"), "export const a = 3;\n");
  writeFileSync(join(dir, "notes.md"), "# notes\n");
  const r = spawnSync(process.execPath, [SCRIPT, "--base", "main"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^BASE [0-9a-f]{40} \(main\)$/m);
  assert.match(r.stdout, /^FILE M code a\.js \+1 -1$/m);
  assert.match(r.stdout, /^FILE A code src\/b\.js \+1 -0$/m);
  assert.match(r.stdout, /^FILE \? prose notes\.md \+1 -0$/m);
  assert.match(r.stdout, /^SIZE small$/m);
  assert.match(r.stdout, /^SIGNAL no-test-change/m);
});

test("cli: no changes prints EMPTY and exits 0", () => {
  const { dir } = repo();
  const r = spawnSync(process.execPath, [SCRIPT, "--base", "main"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^EMPTY/m);
});

test("cli: a ref that looks like an option is refused", () => {
  const { dir } = repo();
  const r = spawnSync(process.execPath, [SCRIPT, "--base", "--output=/tmp/x"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 2);
});

test("cli: outside a git repo is a limitation", () => {
  const dir = mkdtempSync(join(tmpdir(), "adv-norepo-"));
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_CEILING_DIRECTORIES: dir } });
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.match(r.stdout, /^LIMITATION:/m);
});

test("cli: --files reviews files as they stand, with no base", () => {
  const { dir } = repo();
  writeFileSync(join(dir, "post.md"), "# A post\n");
  const r = spawnSync(process.execPath, [SCRIPT, "--files", "post.md", "--json"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.base, null);
  assert.deepEqual(out.files, [{ path: "post.md", status: "F", kind: "prose", added: "1", removed: "0" }]);
  assert.deepEqual(out.lenses, ["correctness", "spec", "prose", "adversary"]);
  assert.equal(out.size, "small");
});

test("cli: a rename is reported under its new path", () => {
  const { dir, g } = repo();
  g("mv", "a.js", "b.js");
  g("commit", "-qm", "rename");
  const r = spawnSync(process.execPath, [SCRIPT, "--base", "main"], { cwd: dir, encoding: "utf8" });
  assert.match(r.stdout, /^FILE R code b\.js \+0 -0$/m);
});

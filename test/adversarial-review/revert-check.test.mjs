import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { breakLines, plan } from "../../skills/engineering/adversarial-review/scripts/revert-check.mjs";

const SCRIPT = fileURLToPath(new URL("../../skills/engineering/adversarial-review/scripts/revert-check.mjs", import.meta.url));

test("plan: leaves tests and lockfiles, removes added files, reverts the rest", () => {
  const entries = [
    { status: "M", path: "src/a.js", kind: "code" },
    { status: "A", path: "src/b.js", kind: "code" },
    { status: "?", path: "notes.md", kind: "prose" },
    { status: "D", path: "src/gone.js", kind: "code" },
    { status: "M", path: "src/a.test.js", kind: "test" },
    { status: "M", path: "package-lock.json", kind: "lockfile" },
  ];
  assert.deepEqual(plan(entries), [
    { path: "src/a.js", to: "base" },
    { path: "src/b.js", to: "absent" },
    { path: "notes.md", to: "absent" },
    { path: "src/gone.js", to: "base" },
  ]);
});

test("plan: --all also reverts tests, never lockfiles", () => {
  const entries = [
    { status: "M", path: "src/a.test.js", kind: "test" },
    { status: "M", path: "package-lock.json", kind: "lockfile" },
  ];
  assert.deepEqual(plan(entries, { all: true }), [{ path: "src/a.test.js", to: "base" }]);
});

test("plan: a rename removes the new path and brings back the old one", () => {
  assert.deepEqual(plan([{ status: "R", path: "b.js", from: "a.js", kind: "code" }]), [
    { path: "b.js", to: "absent" },
    { path: "a.js", to: "base" },
  ]);
});

test("plan: --paths limits the revert to the named files", () => {
  const entries = [
    { status: "M", path: "a.js", kind: "code" },
    { status: "M", path: "b.js", kind: "code" },
  ];
  assert.deepEqual(plan(entries, { paths: ["b.js"] }), [{ path: "b.js", to: "base" }]);
});

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "adv-revert-"));
  const g = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" });
  g("init", "-q", "-b", "main");
  g("config", "user.email", "t@example.com");
  g("config", "user.name", "t");
  g("config", "commit.gpgsign", "false");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "a.js"), "export const a = 1;\n");
  writeFileSync(join(dir, "src", "a.test.js"), "// old test\n");
  writeFileSync(join(dir, "old.js"), "export const old = 1;\n");
  g("add", ".");
  g("commit", "-qm", "init");
  g("checkout", "-qb", "feature");
  return { dir, g };
}

const run = (dir, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: "utf8" });
const read = (dir, p) => readFileSync(join(dir, p), "utf8");

// A branch with every kind of change: committed, unstaged, untracked, a rename and a test.
function changed() {
  const r = repo();
  const { dir, g } = r;
  writeFileSync(join(dir, "src", "b.js"), "export const b = 2;\n");
  g("mv", "old.js", "renamed.js");
  g("add", ".");
  g("commit", "-qm", "b and rename");
  writeFileSync(join(dir, "src", "a.js"), "export const a = 3;\n");
  writeFileSync(join(dir, "src", "a.test.js"), "// new test\n");
  writeFileSync(join(dir, "src", "c.js"), "untracked\n");
  return r;
}

test("cli: revert sets the change back to the base, restore puts every byte back", () => {
  const { dir, g } = changed();
  const before = g("status", "--short");

  const rv = run(dir, "revert", "--base", "main");
  assert.equal(rv.status, 0, rv.stdout + rv.stderr);
  assert.match(rv.stdout, /^BACKUP /m);
  assert.equal(read(dir, "src/a.js"), "export const a = 1;\n");
  assert.equal(read(dir, "src/a.test.js"), "// new test\n", "tests stay as they are");
  assert.equal(read(dir, "old.js"), "export const old = 1;\n");
  for (const p of ["src/b.js", "src/c.js", "renamed.js"]) assert.equal(existsSync(join(dir, p)), false, p);
  assert.match(run(dir, "status").stdout, /^PENDING 5 file\(s\)/m);

  const rs = run(dir, "restore");
  assert.equal(rs.status, 0, rs.stdout + rs.stderr);
  assert.match(rs.stdout, /^RESTORED 5 file\(s\)/m);
  assert.equal(read(dir, "src/a.js"), "export const a = 3;\n");
  assert.equal(read(dir, "src/c.js"), "untracked\n");
  assert.equal(existsSync(join(dir, "old.js")), false);
  assert.equal(g("status", "--short"), before);
  assert.match(run(dir, "status").stdout, /^NONE$/m);
});

test("cli: --all reverts the tests too, so the tree is the base", () => {
  const { dir } = changed();
  assert.equal(run(dir, "revert", "--base", "main", "--all").status, 0);
  assert.equal(read(dir, "src/a.test.js"), "// old test\n");
  assert.equal(run(dir, "restore").status, 0);
  assert.equal(read(dir, "src/a.test.js"), "// new test\n");
});

test("cli: a second revert is refused while one is pending", () => {
  const { dir } = changed();
  assert.equal(run(dir, "revert", "--base", "main").status, 0);
  const again = run(dir, "revert", "--base", "main");
  assert.equal(again.status, 3);
  assert.match(again.stdout, /^PENDING/m);
  assert.equal(run(dir, "restore").status, 0);
});

test("cli: a file written while reverted is still restored from the backup", () => {
  const { dir } = changed();
  assert.equal(run(dir, "revert", "--base", "main").status, 0);
  writeFileSync(join(dir, "src", "a.js"), "scribbled\n");
  const rs = run(dir, "restore");
  assert.equal(rs.status, 0, rs.stdout);
  assert.match(rs.stdout, /^CHANGED-DURING src\/a\.js/m);
  assert.equal(read(dir, "src/a.js"), "export const a = 3;\n");
});

test("cli: --paths must name a changed file", () => {
  const { dir } = changed();
  assert.equal(run(dir, "revert", "--base", "main", "--paths", "src/nope.js").status, 2);
  const ok = run(dir, "revert", "--base", "main", "--paths", "src/a.js");
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.equal(read(dir, "src/a.js"), "export const a = 1;\n");
  assert.equal(existsSync(join(dir, "src", "c.js")), true, "only the named file is reverted");
  assert.equal(run(dir, "restore").status, 0);
});

test("cli: nothing outside tests to revert exits 2", () => {
  const { dir } = repo();
  writeFileSync(join(dir, "src", "a.test.js"), "// only a test\n");
  const r = run(dir, "revert", "--base", "main");
  assert.equal(r.status, 2);
  assert.match(r.stdout, /^NOTHING/m);
});

test("cli: restore with nothing pending is a no-op", () => {
  const { dir } = repo();
  const r = run(dir, "restore");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^NONE/m);
});

test("cli: must run from the repository root", () => {
  const { dir } = changed();
  const r = spawnSync(process.execPath, [SCRIPT, "status"], { cwd: join(dir, "src"), encoding: "utf8" });
  assert.equal(r.status, 2);
});

test("breakLines: replaces, deletes and widens, and refuses lines that do not exist", () => {
  assert.deepEqual(breakLines("a\nb\nc\n", 2, 2, "x"), { was: "b", text: "a\nx\nc\n" });
  assert.deepEqual(breakLines("a\nb\nc\n", 1, 2, ""), { was: "a\nb", text: "c\n" });
  assert.deepEqual(breakLines("a\nb", 2, 2, "x\ny"), { was: "b", text: "a\nx\ny" });
  assert.equal(breakLines("a\nb\n", 3, 3, "x"), null, "the end of the file is not a line");
  assert.equal(breakLines("a\nb\n", 2, 1, "x"), null);
});

test("breakLines: keeps Windows line endings", () => {
  assert.deepEqual(breakLines("a\r\nb\r\n", 1, 1, "x"), { was: "a", text: "x\r\nb\r\n" });
});

test("cli: break changes one line, status says so, restore puts it back", () => {
  const { dir, g } = changed();
  const before = g("status", "--short");
  const b = run(dir, "break", "src/a.js", "--line", "1", "--with", "export const a = 4;", "--base", "main");
  assert.equal(b.status, 0, b.stdout + b.stderr);
  assert.match(b.stdout, /^BROKEN src\/a\.js:1$/m);
  assert.match(b.stdout, /- export const a = 3;\n {2}\+ export const a = 4;/);
  assert.equal(read(dir, "src/a.js"), "export const a = 4;\n");
  assert.equal(read(dir, "src/b.js"), "export const b = 2;\n", "other files are left alone");
  assert.match(run(dir, "status").stdout, /^PENDING 1 file\(s\)/m);
  assert.equal(run(dir, "restore").status, 0);
  assert.equal(read(dir, "src/a.js"), "export const a = 3;\n");
  assert.equal(g("status", "--short"), before);
});

test("cli: break works on an untracked file, and an empty replacement deletes the line", () => {
  const { dir } = changed();
  assert.equal(run(dir, "break", "src/c.js", "--line", "1", "--with", "", "--base", "main").status, 0);
  assert.equal(read(dir, "src/c.js"), "");
  assert.equal(run(dir, "restore").status, 0);
  assert.equal(read(dir, "src/c.js"), "untracked\n");
});

test("cli: break and revert each refuse while the other is pending", () => {
  const { dir } = changed();
  assert.equal(run(dir, "break", "src/a.js", "--line", "1", "--with", "x", "--base", "main").status, 0);
  assert.equal(run(dir, "revert", "--base", "main").status, 3);
  assert.equal(run(dir, "break", "src/b.js", "--line", "1", "--with", "x", "--base", "main").status, 3);
  assert.equal(run(dir, "restore").status, 0);
  assert.equal(run(dir, "revert", "--base", "main").status, 0);
  assert.equal(run(dir, "break", "src/a.js", "--line", "1", "--with", "x", "--base", "main").status, 3);
  assert.equal(run(dir, "restore").status, 0);
});

test("cli: break refuses what would prove nothing, and leaves no backup behind", () => {
  const { dir } = changed();
  const bad = [
    ["src/a.test.js", "--line", "1", "--with", "x"],
    ["src/nope.js", "--line", "1", "--with", "x"],
    ["src/a.js", "--line", "9", "--with", "x"],
    ["src/a.js", "--line", "0", "--with", "x"],
    ["src/a.js", "--line", "1", "--with", "export const a = 3;"],
    ["src/a.js", "--line", "1"],
    ["src/a.js", "--with", "x"],
  ];
  for (const args of bad) assert.equal(run(dir, "break", ...args, "--base", "main").status, 2, args.join(" "));
  assert.match(run(dir, "status").stdout, /^NONE$/m);
  assert.equal(read(dir, "src/a.js"), "export const a = 3;\n");
});

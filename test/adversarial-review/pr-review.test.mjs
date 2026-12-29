import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { diffLines, fence, inDiff, order, payload, pick, problems, render, verdict } from "../../skills/engineering/adversarial-review/scripts/pr-review.mjs";

const SCRIPT = fileURLToPath(new URL("../../skills/engineering/adversarial-review/scripts/pr-review.mjs", import.meta.url));
const item = (severity, more = {}) => ({ severity, title: `${severity} title`, body: `${severity} body`, ...more });
const blocker = (remedy) => item("blocker", { remedy });
const ask = (blocking) => item("question", { blocking });

test("verdict: each outcome from the items that give it", () => {
  const cases = [
    ["APPROVE", []],
    ["APPROVE WITH COMMENTS", [item("fix"), item("nit"), ask(false)]],
    ["NEEDS INFO", [ask(true), item("fix")]],
    ["REJECT: MINOR CHANGES", [blocker("clear"), ask(false)]],
    ["REJECT: QUESTIONS", [blocker("answer")]],
    ["REJECT: QUESTIONS", [blocker("clear"), ask(true)]],
    ["REJECT: RETHINK", [blocker("rethink"), ask(true)]],
  ];
  for (const [want, items] of cases) assert.equal(verdict({ items }), want);
});

test("verdict: a hold never becomes an approve, and never hides something worse", () => {
  const hold = ["CI"];
  assert.equal(verdict({ items: [], hold }), "HOLD");
  assert.equal(verdict({ items: [item("nit")], hold }), "HOLD");
  assert.equal(verdict({ items: [ask(true)], hold }), "NEEDS INFO");
  assert.equal(verdict({ items: [blocker("clear")], hold }), "REJECT: MINOR CHANGES");
});

const mixed = order([item("nit"), item("fix"), ask(false), blocker("clear"), ask(true)]);

test("order: most serious first, numbered from 1", () => {
  assert.deepEqual(mixed.map((i) => [i.n, i.severity]), [[1, "blocker"], [2, "question"], [3, "fix"], [4, "question"], [5, "nit"]]);
});

test("pick: by level and by number", () => {
  const ns = (o) => pick(mixed, o).map((i) => i.n);
  assert.deepEqual(ns({ level: "all" }), [1, 2, 3, 4, 5]);
  assert.deepEqual(ns({ level: "fix" }), [1, 2, 3, 4]);
  assert.deepEqual(ns({ level: "blocker" }), [1, 2]);
  assert.deepEqual(ns({ level: "none" }), []);
  assert.deepEqual(ns({ only: [1, 5] }), [1, 5]);
});

const PATCH = "--- a/x\n+++ b/x\n@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n@@ -10,2 +10,3 @@ fn\n j\n+k\n l\n\\ No newline at end of file";

test("diffLines and inDiff: only lines the diff shows, ranges inside one hunk", () => {
  const s = diffLines(PATCH);
  assert.deepEqual([...s.RIGHT.keys()], [1, 2, 3, 10, 11, 12]);
  assert.deepEqual([...s.LEFT.keys()], [1, 2, 3, 10, 11]);
  assert.equal(inDiff({ path: "x", line: 2 }, s), true);
  assert.equal(inDiff({ path: "x", line: 5 }, s), false);
  assert.equal(inDiff({ path: "x", line: 12, side: "LEFT" }, s), false);
  assert.equal(inDiff({ path: "x", line: 12, startLine: 10 }, s), true);
  assert.equal(inDiff({ path: "x", line: 10, startLine: 2 }, s), false);
  assert.equal(inDiff({ path: "x" }, s), false);
});

const sidesOf = (p) => (p === "x" ? diffLines(PATCH) : null);
const review = (items) => ({ summary: "Sum.", repo: "o/r", pr: 1, base: "b", head: "h", items });

test("payload: inline where the diff allows it, the rest in the text", () => {
  const r = review([item("fix", { path: "x", line: 2, suggestion: "B2" }), item("nit", { path: "y", line: 9 })]);
  const { review: out, rest } = payload(r, order(r.items), sidesOf);
  assert.equal(out.event, "APPROVE");
  assert.equal(out.commit_id, "h");
  assert.deepEqual(out.comments, [{ path: "x", line: 2, side: "RIGHT", body: "**fix:** fix body\n\n```suggestion\nB2\n```" }]);
  assert.equal(rest.length, 1);
  assert.equal(out.body, "Sum.\n\n- **nit:** `y:9`: nit body");
});

test("payload: filtering comments never changes the verdict", () => {
  const r = review([blocker("clear"), item("nit")]);
  assert.equal(payload(r, [], sidesOf).review.event, "REQUEST_CHANGES");
});

test("payload: your own or a merged pull request can only be commented on", () => {
  const r = review([blocker("clear")]);
  assert.equal(payload(r, [], sidesOf, { self: true }).review.event, "COMMENT");
  assert.equal(payload(r, [], sidesOf, { state: "MERGED" }).review.event, "COMMENT");
});

test("fence: longer than any backticks inside the suggestion", () => {
  assert.equal(fence("plain"), "```");
  assert.equal(fence("a ```` b"), "`````");
});

test("problems: a blocker needs a remedy, a question needs blocking, a line needs a path", () => {
  assert.deepEqual(problems(review([blocker("clear"), ask(true), item("nit")])), []);
  assert.equal(problems(review([item("blocker"), item("question"), item("fix", { line: 3 }), item("major")])).length, 4);
});

test("render: verdict first, then one line per item, nits counted", () => {
  const r = review([item("nit", { path: "a/x", line: 2 }), item("fix", { path: "a/b/y", line: 9 })]);
  const head = "APPROVE WITH COMMENTS   PR #1\nSum.\n\n1  fix        fix title  (y:9)\n";
  assert.equal(render(r), `${head}+ 1 nit`);
  assert.equal(render(r, order(r.items)), `${head}2  nit        nit title  (x:2)`);
});

test("cli: report prints the verdict, bad input exits 2, post needs a pick", () => {
  const file = join(mkdtempSync(join(tmpdir(), "pr-review-")), "items.json");
  const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8" });
  writeFileSync(file, JSON.stringify(review([blocker("clear")])));
  assert.match(run("report", file).stdout, /^REJECT: MINOR CHANGES/);
  assert.match(run("report", file, "--level", "critical").stdout, /blocker title/);
  assert.equal(run("post", file).status, 2);
  assert.equal(run("report", file, "--only", "2").status, 2);
  assert.equal(run("close", tmpdir()).status, 2);
  assert.equal(run("report", realpathSync(file)).status, 0, "the temp folder's real path is allowed");
  writeFileSync(file, JSON.stringify(review([item("blocker")])));
  assert.equal(run("report", file).status, 2);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { code, diffLines, fence, inDiff, order, payload, preview, problems, render, verdict } from "../../skills/engineering/adversarial-review/scripts/pr-review.mjs";

const SCRIPT = fileURLToPath(new URL("../../skills/engineering/adversarial-review/scripts/pr-review.mjs", import.meta.url));
const item = (severity, more = {}) => ({ severity, title: `${severity} title`, why: `${severity} why`, advice: `${severity} advice`, body: `${severity} body`, ...more });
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
const review = (items) => ({ summary: "Report line.", message: "Sum.", writtenWith: ["my-voice"], repo: "o/r", pr: 1, base: "b", head: "h", items });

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
  assert.equal(payload(r, [], sidesOf, { as: "comment" }).review.event, "COMMENT", "the user can ask for a plain comment");
});

test("fence: longer than any backticks inside the suggestion", () => {
  assert.equal(fence("plain"), "```");
  assert.equal(fence("a ```` b"), "`````");
});

test("problems: a blocker needs a remedy, a question needs blocking, a line needs a path", () => {
  assert.deepEqual(problems(review([blocker("clear"), ask(true), item("nit")])), []);
  assert.equal(problems(review([item("blocker"), item("question"), item("fix", { line: 3 }), item("major")])).length, 4);
  assert.equal(problems(review([item("fix", { body: undefined })])).length, 0, "a comment is only there once drafted");
  assert.equal(problems(review([item("fix", { body: undefined, path: "x", line: 2, suggestion: "B" })])).length, 1);
  assert.equal(problems(review([item("fix", { advice: "" })])).length, 1);
});

test("render: the biggest kind only, three at most, the rest counted", () => {
  const r = review([item("nit"), item("nit"), item("fix"), ask(true), ...Array.from({ length: 5 }, () => blocker("clear"))]);
  const text = render(r);
  assert.match(text, /^REJECT: QUESTIONS {3}PR #1\nReport line\.\n\n5 blockers, the biggest 3 first:\n1 {2}blocker title\n {3}What I'd do: blocker advice\n/);
  assert.match(text, /\n\+ 2 more\n\nAlso: 1 question that could block, 1 fix, 2 nits$/);
  assert.equal(text.split("What I'd do").length - 1, 3);
  assert.doesNotMatch(text, /body|why|fix title|nit title/, "no comment text and no small items until asked");
});

test("render: smaller problems lead when nothing is bigger, and nits are only counted", () => {
  assert.equal(render(review([item("fix", { path: "a/b/y", line: 9 }), item("nit")])),
    "APPROVE WITH COMMENTS   PR #1\nReport line.\n\n1 fix:\n1  fix title  (y:9)\n   What I'd do: fix advice\n\nAlso: 1 nit");
  assert.equal(render(review([item("nit")])), "APPROVE WITH COMMENTS   PR #1\nReport line.\n\nAlso: 1 nit");
  assert.equal(render(review([])), "APPROVE   PR #1\nReport line.");
});

test("render: opens up a kind, everything, or one item in detail", () => {
  const r = review([item("nit"), item("fix", { path: "a/x", line: 2 }), blocker("clear")]);
  assert.equal(render(r, "nit"), "1 nit:\n3  nit title\n   What I'd do: nit advice");
  assert.equal(render(r, "question"), "No questions.");
  assert.equal(render(r, "all").split("What I'd do").length - 1, 3);
  assert.equal(render(r, [2]), "2  fix title\n   a/x:2\n   fix why\n   What I'd do: fix advice");
});

test("cli: report exits 2 on bad input, post refuses what is not drafted", () => {
  const file = join(mkdtempSync(join(tmpdir(), "pr-review-")), "items.json");
  const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8" });
  const save = (r) => writeFileSync(file, JSON.stringify(r));
  save(review([blocker("clear"), item("fix", { body: undefined })]));
  assert.match(run("report", file).stdout, /^REJECT: MINOR CHANGES/);
  assert.match(run("report", file, "--show", "2").stdout, /fix why/);
  assert.equal(run("report", file, "--show", "3").status, 2);
  assert.equal(run("report", file, "--show").status, 2);
  assert.match(run("post", file, "--only", "2").stderr, /not drafted yet: 2/);
  assert.equal(run("close", tmpdir()).status, 2);
  assert.equal(run("report", realpathSync(file)).status, 0, "the temp folder's real path is allowed");
  save({ ...review([blocker("clear")]), message: undefined });
  assert.match(run("post", file).stderr, /message is missing/);
  save({ ...review([blocker("clear")]), writtenWith: undefined });
  assert.match(run("post", file).stderr, /writtenWith is missing/);
  save(review([item("blocker")]));
  assert.equal(run("report", file).status, 2);
});

test("preview: every posted word, how it goes up, and the suggestion as a diff", () => {
  const r = review([blocker("clear"), item("fix", { path: "x", line: 2, suggestion: "B2" })]);
  r.items[0].body = "First line.\nSecond line.";
  const text = preview(r, payload(r, order(r.items), sidesOf), () => "B");
  assert.match(text, /^DRAFT for o\/r#1, not posted\. It would go as: request changes\nWritten with: my-voice\n\n {3}Sum\.\n/);
  assert.match(text, /First line\.\n {3}Second line\./, "a comment outside the diff is shown in the review text");
  assert.match(text, /2 {2}x:2\n {3}\*\*fix:\*\* fix body\n {3}Suggested change:\n {5}- B\n {5}\+ B2/);
  assert.doesNotMatch(text, /Report line|advice|why/, "nothing that is not posted");
});

test("code: changes with the target, the text, the pick and the commit", () => {
  const r = review([item("fix", { path: "x", line: 2 })]);
  const make = (more = {}, picked = order(r.items)) => payload({ ...r, ...more }, picked, sidesOf).review;
  const first = code("o/r#1", make());
  assert.match(first, /^[0-9a-f]{8}$/);
  assert.equal(code("o/r#1", make()), first);
  const others = [code("o/r#2", make()), code("o/r#1", make({ message: "Other." })), code("o/r#1", make({ head: "h2" })), code("o/r#1", make({}, []))];
  for (const o of others) assert.notEqual(o, first);
});

// A stand-in for gh that writes down every review it is sent. Node cannot start a
// script named gh without a shell on Windows, so the send path is not tested there.
test("cli: post sends only the drafts that were shown", { skip: process.platform === "win32" }, () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "pr-post-")));
  const g = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", stdio: "pipe" }).trim();
  g("init", "-q", "-b", "main");
  for (const [k, v] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"]]) g("config", k, v);
  writeFileSync(join(dir, "x"), "a\nb\nc\n");
  g("add", "."); g("commit", "-qm", "one");
  const base = g("rev-parse", "HEAD");
  writeFileSync(join(dir, "x"), "a\nB\nc\n");
  g("commit", "-qam", "two");
  const head = g("rev-parse", "HEAD");
  const bin = join(dir, "bin");
  const log = join(dir, "sent.json");
  mkdirSync(bin);
  const info = { number: 1, url: "https://github.com/o/r/pull/1", title: "t", state: "OPEN", isDraft: false, author: { login: "a" }, isCrossRepository: false, baseRefOid: base, headRefOid: head };
  writeFileSync(join(bin, "gh"), `#!${process.execPath}
const a = process.argv.slice(2);
if (a[0] === "pr") console.log(${JSON.stringify(JSON.stringify(info))});
if (a[0] === "api" && a[1] === "user") console.log("me");
if (a.includes("POST")) { require("fs").writeFileSync(${JSON.stringify(log)}, require("fs").readFileSync(0)); console.log('{"html_url":"https://github.com/o/r/pull/1#r"}'); }
`);
  chmodSync(join(bin, "gh"), 0o755);
  const file = join(dir, "items.json");
  const save = (body) => writeFileSync(file, JSON.stringify({ ...review([item("fix", { path: "x", line: 2, body, suggestion: "b2" }), item("nit", { body: undefined })]), base, head }));
  const run = (...a) => spawnSync(process.execPath, [SCRIPT, "post", file, ...a], { cwd: dir, encoding: "utf8", env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` } });

  save("Read this.");
  const seen = run();
  assert.equal(seen.status, 0, seen.stdout + seen.stderr);
  assert.match(seen.stdout, /- B\n {5}\+ b2/);
  const yes = seen.stdout.split("CODE ")[1].trim();
  assert.equal(run("--send").status, 2, "--send needs a code");
  assert.equal(run("--send", "00000000").status, 3);
  save("Changed after the yes.");
  assert.equal(run("--send", yes).status, 3, "an edited draft has to be shown again");
  assert.equal(existsSync(log), false, "nothing was sent so far");
  save("Read this.");
  const sent = run("--send", yes);
  assert.equal(sent.status, 0, sent.stdout + sent.stderr);
  assert.match(sent.stdout, /^POSTED https/);
  const out = JSON.parse(readFileSync(log, "utf8"));
  assert.equal(out.comments.length + out.body.split("nit").length, 2, "the item with no draft stays out");
  assert.doesNotMatch(JSON.stringify(out), /my-voice/, "the skills used are never posted");
  assert.equal(out.comments[0].body, "**fix:** Read this.\n\n```suggestion\nb2\n```");
});

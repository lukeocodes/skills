import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure, parse, sentences } from "../../skills/writing/anatomy-review/scripts/lib/text.mjs";
import { FAMILY, compare, current, validate } from "../../skills/writing/anatomy-review/scripts/diff.mjs";
import { drift } from "../../skills/writing/anatomy-review/scripts/measure.mjs";
import { FAMILY as ANATOMY_FAMILY, defaults, design } from "../../skills/writing/writing-anatomy/scripts/lib/anatomy.mjs";

const REVIEW = "../../skills/writing/anatomy-review/scripts/";
const script = (name) => fileURLToPath(new URL(REVIEW + name, import.meta.url));
const run = (name, args, opts = {}) => spawnSync(process.execPath, [script(name), ...args], { encoding: "utf8", ...opts });
const FIXTURE = fileURLToPath(new URL("./fixtures/control.md", import.meta.url));
const PRESETS = JSON.parse(readFileSync(new URL("../../skills/writing/writing-anatomy/references/presets.json", import.meta.url), "utf8")).presets;

// Jobs for the fixture's 30 units, in order (title first).
const AI_TAGS = ["HEADING", "OVERTURE", "FACT", "VERDICT", "VERDICT", "SIGNPOST", "FACT", "FACT", "VERDICT", "VERDICT", "OVERTURE", "CLAIM", "EXAMPLE", "VERDICT", "CLAIM", "FACT", "QUOTE", "VERDICT", "CONCESSION", "FACT", "VERDICT", "VERDICT", "QUESTION", "DIRECTIVE", "VERDICT", "OVERTURE", "VERDICT", "VERDICT", "VERDICT", "VERDICT"];
const tagged = () => parse(readFileSync(FIXTURE, "utf8")).map((u, i) => ({ ...u, fn: AI_TAGS[i] }));

test("diff's job list is writing-anatomy's job list", () => {
  assert.deepEqual(FAMILY, ANATOMY_FAMILY);
});

test("sentences: abbreviations, initials and times do not end a sentence", () => {
  assert.deepEqual(sentences("Mr. Obama spoke at 4 p.m. on Sunday. John F. Kennedy did not. Was it late?"), [
    "Mr. Obama spoke at 4 p.m. on Sunday.",
    "John F. Kennedy did not.",
    "Was it late?",
  ]);
  assert.deepEqual(sentences('"It works," she said. "Ship it."'), ['"It works," she said.', '"Ship it."']);
  assert.deepEqual(sentences("Version 2.5 ships today. Nothing else."), ["Version 2.5 ships today.", "Nothing else."]);
  assert.deepEqual(sentences("See Ashcroft v. Iqbal, 556 U.S. 662 (2009). The court agreed."), ["See Ashcroft v. Iqbal, 556 U.S. 662 (2009).", "The court agreed."]);
});

test("parse: headings, subheads, lists and code", () => {
  const md = "---\ntitle: x\n---\n# Title\n\nFirst para. Second sentence.\n\nShort Subhead\n\n- item one.\n- item two.\n\n```js\nconst a = 1. B = 2.\n```\n\nLast para.";
  const u = parse(md);
  assert.deepEqual(u.map((x) => [x.p, x.heading, x.text]), [
    [0, true, "Title"],
    [1, false, "First para."],
    [1, false, "Second sentence."],
    [2, true, "Short Subhead"],
    [3, false, "item one."],
    [4, false, "item two."],
    [5, false, "Last para."],
  ]);
});

test("parse: formulas and prices are not subheads", () => {
  const u = parse("# T\n\nUse this formula:\n\n$10,000(1+(.03/1)^1x1 = $10,300\n\nNext Steps\n\nDone now.");
  assert.deepEqual(u.filter((x) => x.heading).map((x) => x.text), ["T", "Next Steps"]);
});

test("measure: the fixture's numbers", () => {
  const m = measure(parse(readFileSync(FIXTURE, "utf8")));
  assert.equal(m.words, 211);
  assert.equal(m.sentences, 29);
  assert.equal(m.paragraphs, 7);
  assert.equal(m.features.sentenceLength, 7.1);
  assert.ok(m.voice.contractionsPer1k > 40);
});

test("drift: a stable voice is kept, a changed one drifts", () => {
  const v = { sentenceLength: 18, contractionsPer1k: 10, firstPersonPer1k: 20, secondPersonPer1k: 5, exclamations: 0, topOpeners: ["the 5", "we 4", "it 3"] };
  assert.ok(drift(v, { ...v, sentenceLength: 19 }).every((r) => r.ok));
  const moved = drift(v, { ...v, contractionsPer1k: 0, topOpeners: ["however 3", "this 2", "a 1"] });
  assert.deepEqual(moved.filter((r) => !r.ok).map((r) => r.name), ["contractionsPer1k", "topOpenersKept"]);
});

test("current: counts verdicts, paragraph endings and runs", () => {
  const c = current(tagged());
  assert.equal(c.count.VERDICT, 13);
  assert.equal(c.count.OVERTURE, 3);
  assert.equal(c.parasEndingVerdict.length, 7);
  assert.equal(c.multiParas, 7);
});

test("compare: the AI control fails the judgement rows against a blog anatomy", () => {
  const want = design(defaults(PRESETS.blog, 211), PRESETS.blog);
  const { rows, flagged } = compare(tagged(), want);
  const row = (m) => rows.find((r) => r.measure === m);
  assert.equal(row("VERDICT (count)").severity, "MAJOR");
  assert.equal(row("OVERTURE (count)").severity, "MAJOR");
  assert.equal(row("paragraphs ending on a verdict").current, "7 of 7");
  assert.equal(flagged.length, 16);
  assert.equal(flagged.filter((f) => f.endsParagraph).length, 7);
});

test("compare: fewer verdicts than budget is fine", () => {
  const units = [
    { p: 1, s: 1, n: 10, fn: "FACT", text: "a" },
    { p: 1, s: 2, n: 12, fn: "MECHANISM", text: "b" },
  ];
  const want = design({ ...defaults(PRESETS.blog, 300), verdicts: 1 }, PRESETS.blog);
  assert.equal(compare(units, want).rows.find((r) => r.measure === "VERDICT (count)").severity, "OK");
});

test("validate: untagged and unknown jobs are reported", () => {
  assert.deepEqual(validate([{ p: 1, s: 1, fn: null }, { p: 1, s: 2, fn: "OPINION" }, { p: 1, s: 3, fn: "FACT" }]), ["p1 s1: untagged", "p1 s2: unknown job OPINION"]);
});

test("cli: measure, then diff, end to end", () => {
  // The scripts only read inside the current, home or temp folder, so the fixture is copied in.
  const dir = mkdtempSync(join(tmpdir(), "review-"));
  copyFileSync(FIXTURE, join(dir, "piece.md"));
  const m = run("measure.mjs", ["piece.md", "--out", "units.json"], { cwd: dir });
  assert.equal(m.status, 0, m.stderr);
  assert.match(m.stdout, /^WORDS 211 {2}SENTENCES 29/);
  const units = JSON.parse(readFileSync(join(dir, "units.json"), "utf8"));
  assert.ok(units.units.slice(1).every((u) => u.fn === null));

  const untagged = run("diff.mjs", ["--tags", "units.json", "--suggested", "s.json"], { cwd: dir });
  assert.equal(untagged.status, 3);

  writeFileSync(join(dir, "s.json"), JSON.stringify(design(defaults(PRESETS.blog, 211), PRESETS.blog)));
  const pending = run("diff.mjs", ["--tags", "units.json", "--suggested", "s.json"], { cwd: dir });
  assert.equal(pending.status, 1);
  assert.match(pending.stdout, /TAG p1 s1: untagged/);

  units.units.forEach((u, i) => (u.fn = AI_TAGS[i]));
  writeFileSync(join(dir, "tagged.json"), JSON.stringify(units));
  const d = run("diff.mjs", ["--tags", "tagged.json", "--suggested", "s.json"], { cwd: dir });
  assert.equal(d.status, 1);
  assert.match(d.stdout, /MAJOR\tVERDICT \(count\)\t1\t13/);
  assert.match(d.stdout, /FLAG p1 s4 VERDICT \(ends paragraph\): It's a turning point\./);
  assert.match(d.stdout, /RESULT: \d+ major, \d+ minor/);
  assert.match(d.stdout, /SLOP: voice/);
  assert.match(d.stdout, /CHECK p2 s2: Meridian-4 scores 91%/);

  const same = run("measure.mjs", ["piece.md", "--baseline", "units.json"], { cwd: dir });
  assert.equal(same.status, 0, same.stdout);
  assert.doesNotMatch(same.stdout, /DRIFT/);
});

test("cli: usage errors exit 2", () => {
  assert.equal(run("measure.mjs", []).status, 2);
  assert.equal(run("measure.mjs", [FIXTURE, "--colour"]).status, 2);
  assert.equal(run("diff.mjs", ["--tags", "x.json"]).status, 2);
});

test("tells: the AI control is voice slop", async () => {
  const { tells } = await import("../../skills/writing/anatomy-review/scripts/diff.mjs");
  assert.equal(tells(current(tagged())).slop, "voice");
});

test("tells: flat sentence lengths are template slop", async () => {
  const { tells } = await import("../../skills/writing/anatomy-review/scripts/diff.mjs");
  const units = Array.from({ length: 12 }, (_, i) => ({ p: i + 1, s: 1, n: 20 + (i % 2), fn: "FACT", text: "x" }));
  const t = tells(current(units));
  assert.equal(t.slop, "template");
  assert.equal(t.rows.find((r) => r.measure === "tell: length variety").severity, "MAJOR");
});

test("tells: one voice tell alone is MINOR, and short pieces are not judged", async () => {
  const { tells } = await import("../../skills/writing/anatomy-review/scripts/diff.mjs");
  const lens = [5, 30, 12, 22, 8, 40, 15, 25, 10, 35, 18, 28];
  const one = lens.map((n, i) => ({ p: Math.floor(i / 2) + 1, s: (i % 2) + 1, n, fn: i % 2 ? "VERDICT" : "FACT", text: "x" }));
  const t = tells(current(one));
  assert.equal(t.slop, "voice");
  const few = lens.slice(0, 6).map((n, i) => ({ p: 1, s: i + 1, n, fn: "FACT", text: "x" }));
  assert.equal(tells(current(few)).slop, "too short to judge");
  const calm = lens.map((n, i) => ({ p: Math.floor(i / 3) + 1, s: (i % 3) + 1, n, fn: i === 11 ? "VERDICT" : i % 4 < 2 ? "FACT" : "MECHANISM", text: "x" }));
  const c = tells(current(calm));
  assert.equal(c.slop, "none");
  assert.ok(c.rows.every((r) => r.severity !== "MAJOR"));
});

test("checkable: numbers, names and quotes are listed for fact-checking", async () => {
  const { checkable } = await import("../../skills/writing/anatomy-review/scripts/diff.mjs");
  const units = [
    { p: 1, s: 1, fn: "FACT", text: "It scored 91% on the suite." },
    { p: 1, s: 2, fn: "FACT", text: "it was released by Halcyon Labs." },
    { p: 1, s: 3, fn: "MECHANISM", text: "more data makes it slower." },
    { p: 1, s: 4, fn: "VERDICT", text: "That's a leap in 2026." },
  ];
  assert.deepEqual(checkable(units).map((c) => c.at), ["p1 s1", "p1 s2"]);
});

test("parseClaudisms: reads the validator's SUMMARY block", async () => {
  const { parseClaudisms } = await import("../../skills/writing/anatomy-review/scripts/diff.mjs");
  const out = "== em-dash (2) ==\n  L1: x\n\nSUMMARY\n  em-dash                2\n  banned-word            3\n  staccato               0\nRESULT: 5 hit(s) across 2 check(s)\n";
  assert.deepEqual(parseClaudisms(out), { hits: 5, checks: ["em-dash 2", "banned-word 3"] });
  assert.equal(parseClaudisms("no summary here"), null);
});

test("tells: a high claudism rate is word slop, a short piece is not judged on it", async () => {
  const { tells } = await import("../../skills/writing/anatomy-review/scripts/diff.mjs");
  const lens = [5, 30, 12, 22, 8, 40, 15, 25, 10, 35, 18, 28];
  const units = lens.map((n, i) => ({ p: Math.floor(i / 3) + 1, s: (i % 3) + 1, n: n * 2, fn: i % 4 < 2 ? "FACT" : "MECHANISM", text: "x" }));
  const c = current(units);
  assert.equal(tells(c, { hits: 10, checks: ["banned-word 10"] }).slop, "word");
  assert.equal(tells(c, { hits: 1, checks: ["banned-word 1"] }).slop, "none");
  const small = current(units.slice(0, 10).map((u) => ({ ...u, n: 10 })));
  assert.equal(tells(small, { hits: 10, checks: [] }).rows.find((r) => r.measure.includes("claudism")).severity, "INFO");
});

test("cli: diff reads --claudisms and rejects output without a SUMMARY", () => {
  const dir = mkdtempSync(join(tmpdir(), "review-"));
  const units = { units: tagged() };
  writeFileSync(join(dir, "tagged.json"), JSON.stringify(units));
  writeFileSync(join(dir, "s.json"), JSON.stringify(design(defaults(PRESETS.blog, 211), PRESETS.blog)));
  writeFileSync(join(dir, "bad.txt"), "nothing");
  assert.equal(run("diff.mjs", ["--tags", "tagged.json", "--suggested", "s.json", "--claudisms", "bad.txt"], { cwd: dir }).status, 2);
  writeFileSync(join(dir, "c.txt"), "SUMMARY\n  banned-word            4\nRESULT: 4 hit(s)\n");
  const r = run("diff.mjs", ["--tags", "tagged.json", "--suggested", "s.json", "--claudisms", "c.txt"], { cwd: dir });
  assert.match(r.stdout, /INFO\ttell: claudism hits per 1k \(no-claudisms\)\t<= 5\t19\ttoo short to judge \(under 300 words\)/);
  assert.match(r.stdout, /SLOP: voice\n/);
});

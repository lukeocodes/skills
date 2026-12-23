import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bounds, defaults, design, normalise, split } from "../../skills/writing/writing-anatomy/scripts/lib/anatomy.mjs";
import { optionsFor, parseArgs } from "../../skills/writing/writing-anatomy/scripts/anatomy.mjs";

const SCRIPT = fileURLToPath(new URL("../../skills/writing/writing-anatomy/scripts/anatomy.mjs", import.meta.url));
const PRESETS = JSON.parse(readFileSync(new URL("../../skills/writing/writing-anatomy/references/presets.json", import.meta.url), "utf8")).presets;
const run = (args, opts = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", ...opts });

test("presets: every form has the fields the builder reads", () => {
  for (const [id, p] of Object.entries(PRESETS)) {
    for (const k of ["label", "form", "answer", "ending", "sentenceLength", "lengthVariety", "sentencesPerParagraph", "mix", "jobs", "verdictsPer1k", "paragraphOpeners"])
      assert.ok(k in p, `${id} lacks ${k}`);
    for (const f of ["inform", "argue", "act", "voice"]) assert.equal(typeof p.mix[f], "number", `${id} mix.${f}`);
  }
});

test("bounds: limits grow with length", () => {
  assert.deepEqual(bounds(300), { sections: 1, quotes: 2, questions: 0, verdicts: 1 });
  assert.deepEqual(bounds(1200), { sections: 4, quotes: 8, questions: 2, verdicts: 2 });
  assert.equal(bounds(6000).sections, 15);
});

test("split: whole numbers that add up to the total", () => {
  const out = split(10, { a: 1, b: 1, c: 1 });
  assert.equal(Object.values(out).reduce((x, y) => x + y, 0), 10);
  assert.deepEqual(split(0, { a: 1 }), {});
  assert.deepEqual(split(5, { a: 0 }), {});
});

test("normalise: clamps out-of-range values and says so", () => {
  const big = normalise({ ...defaults(PRESETS.blog, 1200), sentenceLength: 50, words: 99999 });
  assert.equal(big.options.words, 6000);
  assert.equal(big.options.sentenceLength, 30);
  assert.ok(big.notes.some((n) => n.startsWith("words 99999 -> 6000")));
  const small = normalise({ ...defaults(PRESETS.blog, 1200), verdicts: 9 });
  assert.equal(small.options.verdicts, 2);
  assert.ok(small.notes.some((n) => n.startsWith("verdicts 9 -> 2")));
});

test("normalise: ending on a verdict forces at least one", () => {
  const { options, notes } = normalise({ ...defaults(PRESETS.news, 800), ending: "verdict", verdicts: 0 });
  assert.equal(options.verdicts, 1);
  assert.ok(notes.some((n) => n.includes("ending on the verdict")));
});

test("design: blog at 1,200 words matches the designer's numbers", () => {
  const r = design(defaults(PRESETS.blog, 1200), PRESETS.blog);
  assert.equal(r.numbers.sentences, 67);
  assert.equal(r.numbers.paragraphs, 17);
  assert.equal(r.numbers.sections, 3);
  assert.equal(r.budget.VERDICT, 1);
  assert.equal(Object.values(r.budget).reduce((a, b) => a + b, 0), r.numbers.sentences);
  assert.match(r.prompt, /^Write a blog post about: \[SUBJECT\]/);
  assert.match(r.prompt, /Exactly 1 verdict in the whole piece, as the final sentence\./);
  assert.match(r.prompt, /## 5\. Before you write: fill the slots/);
  assert.match(r.prompt, /do not invent anything/);
});

test("design: no verdicts and no quotes say so", () => {
  const r = design({ ...defaults(PRESETS.release, 900), verdicts: 0, quotes: 0, verdictPlace: "end" }, PRESETS.release);
  assert.match(r.prompt, /- No verdicts\./);
  assert.match(r.prompt, /- No direct quotes\./);
  assert.equal(r.budget.VERDICT, undefined);
});

test("design: a verdict held in a quote must not be voiced by the writer", () => {
  const r = design({ ...defaults(PRESETS.release, 900), verdicts: 1, verdictPlace: "quote" }, PRESETS.release);
  assert.match(r.prompt, /words of a named person/);
});

test("design: overture allowed only when asked", () => {
  assert.match(design(defaults(PRESETS.blog, 1200), PRESETS.blog).prompt, /- No overtures\./);
  const r = design({ ...defaults(PRESETS.blog, 1200), overture: true }, PRESETS.blog);
  assert.equal(r.budget.OVERTURE, 1);
});

test("design: the prompt has no em dash", () => {
  for (const [id, p] of Object.entries(PRESETS)) assert.ok(!design(defaults(p, 1500), p).prompt.includes("\u2014"), id);
});

test("parseArgs: numbers, choices, flags and their errors", () => {
  const p = parseArgs(["--form", "blog", "--words=800", "--no-you", "--overture", "--ending", "act", "--argue", "60"]);
  assert.equal(p.text.form, "blog");
  assert.equal(p.set.words, 800);
  assert.equal(p.set.you, false);
  assert.equal(p.set.overture, true);
  assert.equal(p.set.ending, "act");
  assert.equal(p.set["mix.argue"], 60);
  assert.match(parseArgs(["--words", "lots"]).error, /needs a number/);
  assert.match(parseArgs(["--ending", "maybe"]).error, /must be one of/);
  assert.match(parseArgs(["--colour", "red"]).error, /unknown option/);
  assert.match(parseArgs(["blog"]).error, /unexpected argument/);
});

test("optionsFor: settings override the preset", () => {
  const o = optionsFor(PRESETS.essay, parseArgs(["--words", "2000", "--subject", "tabs vs spaces", "--inform", "10"]));
  assert.equal(o.words, 2000);
  assert.equal(o.subject, "tabs vs spaces");
  assert.equal(o.mix.inform, 10);
  assert.equal(o.answer, PRESETS.essay.answer);
});

test("cli: --list, prompt, clamp note, usage errors", () => {
  const list = run(["--list"]);
  assert.equal(list.status, 0);
  assert.match(list.stdout, /^FORM\t/);
  assert.match(list.stdout, /\nblog\tBlog post\t/);

  const ok = run(["--form", "blog", "--words", "1200", "--verdicts", "9"]);
  assert.equal(ok.status, 0);
  assert.match(ok.stderr, /NOTE: verdicts 9 -> 2/);
  assert.match(ok.stdout, /^Write a blog post about/);

  assert.equal(run(["--form", "nope"]).status, 2);
  assert.equal(run([]).status, 2);
  assert.equal(run(["--bounds"]).status, 2);
});

test("cli: --json and --out write inside the current folder only", () => {
  const dir = mkdtempSync(join(tmpdir(), "anatomy-"));
  const r = run(["--form", "news", "--words", "600", "--json", "--out", "a.json"], { cwd: dir });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(readFileSync(join(dir, "a.json"), "utf8"));
  assert.equal(j.form, "news");
  assert.ok(j.prompt.startsWith("Write a news article"));
  const outside = run(["--form", "news", "--out", process.platform === "win32" ? "C:\\Windows\\x.txt" : "/etc/x.txt"], { cwd: dir });
  assert.equal(outside.status, 2);
});

test("match: a piece measured like a form ranks that form first", async () => {
  const { match } = await import("../../skills/writing/writing-anatomy/scripts/lib/anatomy.mjs");
  for (const id of ["news", "essay", "paper"]) {
    const p = PRESETS[id];
    const rows = match({ sentenceLength: p.sentenceLength, lengthVariety: p.lengthVariety, sentencesPerParagraph: p.sentencesPerParagraph, headingsPer1k: p.headingsPer1k, quotesPer1k: p.quotesPer1k, questionsPer1k: p.questionsPer1k, conjunctionOpeners: p.conjunctionOpeners }, PRESETS);
    assert.equal(rows[0].form, id);
    assert.equal(rows[0].distance, 0);
  }
});

test("cli: --match reads measure.mjs output", () => {
  const dir = mkdtempSync(join(tmpdir(), "anatomy-"));
  const f = join(dir, "m.json");
  writeFileSync(f, JSON.stringify({ measure: { features: { sentenceLength: 21, lengthVariety: 0.4, sentencesPerParagraph: 1, headingsPer1k: 1.8, quotesPer1k: 11.6, questionsPer1k: 0, conjunctionOpeners: 6 } } }));
  const r = run(["--match", f]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^FORM\tDISTANCE\tLABEL\nnews/);
});

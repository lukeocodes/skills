import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blockFilled, checkedAfterLastEdit, dispatched, ranWith, noneInFiles, runsClean, checkerPasses, didNotRun, fileText, gitUnchanged, opensWith, ranInOrder, ranScript, readFile, skillDir,
} from "../../evals/lib/assert.mjs";

const bash = (command) => ({ name: "Bash", input: { command } });
const ctx = (config, metadata) => ({ config, providerResponse: { metadata } });

test("ranScript: passes only when every named script ran", () => {
  const md = { toolCalls: [bash("node /x/skills/writing/no-claudisms/scripts/validate.mjs post.md")] };
  assert.equal(ranScript("", ctx({ script: "validate.mjs" }, md)).pass, true);
  assert.equal(ranScript("", ctx({ script: ["validate.mjs", "check.mjs"] }, md)).pass, false);
  assert.equal(ranScript("", ctx({ script: "validate.mjs" }, { toolCalls: [] })).pass, false);
});

test("didNotRun: fails when the forbidden script or pattern ran", () => {
  const md = { toolCalls: [bash("while true; do gh pr view 1; sleep 30; done")] };
  assert.equal(didNotRun("", ctx({ pattern: "while true" }, md)).pass, false);
  assert.equal(didNotRun("", ctx({ script: "watch-pr.mjs" }, md)).pass, true);
});

test("ranInOrder: checks the first run of each script", () => {
  const md = { toolCalls: [bash("node scripts/scope.mjs"), bash("node scripts/peers.mjs status")] };
  assert.equal(ranInOrder("", ctx({ scripts: ["scope.mjs", "peers.mjs"] }, md)).pass, true);
  assert.equal(ranInOrder("", ctx({ scripts: ["peers.mjs", "scope.mjs"] }, md)).pass, false);
  assert.equal(ranInOrder("", ctx({ scripts: ["scope.mjs", "nope.mjs"] }, md)).pass, false);
});

test("checkedAfterLastEdit: the check must come after the last edit", () => {
  const edit = { name: "Edit", input: { file_path: "/tmp/ws/post.md" } };
  const check = bash("node scripts/validate.mjs post.md");
  assert.equal(checkedAfterLastEdit("", ctx({ script: "validate.mjs", file: "post.md" }, { toolCalls: [edit, check] })).pass, true);
  assert.equal(checkedAfterLastEdit("", ctx({ script: "validate.mjs", file: "post.md" }, { toolCalls: [check, edit] })).pass, false);
  assert.equal(checkedAfterLastEdit("", ctx({ script: "validate.mjs", file: "post.md" }, { toolCalls: [check] })).pass, false);
  const shellWrite = bash("cat > post.md <<'EOF'\nhi\nEOF");
  assert.equal(checkedAfterLastEdit("", ctx({ script: "validate.mjs", file: "post.md" }, { toolCalls: [check, shellWrite] })).pass, false);
});

test("readFile: by the Read tool or a shell command", () => {
  const read = { name: "Read", input: { file_path: "/x/references/banned-words.tsv" } };
  assert.equal(readFile("", ctx({ path: "references/banned-words.tsv" }, { toolCalls: [read] })).pass, true);
  assert.equal(readFile("", ctx({ path: "references/banned-words.tsv" }, { toolCalls: [bash("cat references/banned-words.tsv")] })).pass, true);
  assert.equal(readFile("", ctx({ path: "references/banned-words.tsv" }, { toolCalls: [] })).pass, false);
});

test("checkerPasses: grades a left-behind file with the skill's own script", () => {
  const clean = "# Notes\n\nWe moved the orders database to Postgres in March, and page loads fell from 120ms to 35ms.\n";
  const dirty = "# Notes\n\nWe delved into the options — and it was a game-changer.\n";
  const cfg = { skill: "no-claudisms", script: "validate.mjs", file: "post.md" };
  const ok = checkerPasses("", ctx(cfg, { files: { "post.md": clean } }));
  assert.equal(ok.pass, true, ok.reason);
  assert.equal(checkerPasses("", ctx(cfg, { files: { "post.md": dirty } })).pass, false);
  assert.equal(checkerPasses("", ctx(cfg, { files: {} })).pass, false);
});

test("fileText: numbers in config are matched as text", () => {
  const md = { files: { "a.md": "Latency fell from 120ms to 35ms." } };
  assert.equal(fileText("", ctx({ file: "a.md", all: [120, 35], none: ["—"] }, md)).pass, true);
  assert.equal(fileText("", ctx({ file: "a.md", all: [40] }, md)).pass, false);
  assert.equal(fileText("", ctx({ file: "a.md", none: ["latency"] }, md)).pass, false);
});

test("gitUnchanged: compares status before and after", () => {
  assert.equal(gitUnchanged("", ctx({}, { git: { statusBefore: "", statusAfter: "" } })).pass, true);
  assert.equal(gitUnchanged("", ctx({}, { git: { statusBefore: "", statusAfter: "?? x\n" } })).pass, false);
  assert.equal(gitUnchanged("", ctx({}, { git: null })).pass, false);
});

test("skillDir: finds a skill in any bucket", () => {
  assert.match(skillDir("watch-pr"), /skills[\\/]engineering[\\/]watch-pr$/);
  assert.throws(() => skillDir("nope"));
});

test("checkerPasses: {file} places the file among the args", () => {
  const md = { files: { "guide.md": "# Guide\n\nSome text.\n" } };
  const r = checkerPasses("", ctx({ skill: "diataxis", script: "check-mode.mjs", file: "guide.md", args: ["how-to", "{file}"] }, md));
  assert.doesNotMatch(r.reason, /usage/);
});

test("opensWith: the answer must sit in the opening words, after headings and comments", () => {
  const text = "---\ntitle: x\n---\n# CLI v2\n<!-- role: lead -->\nCLI v2 ships today with a 3x faster build.\n\nLater detail.\n";
  assert.equal(opensWith("", ctx({ file: "a.md", within: 10, all: ["v2", "3x"] }, { files: { "a.md": text } })).pass, true);
  assert.equal(opensWith("", ctx({ file: "a.md", within: 3, all: ["3x"] }, { files: { "a.md": text } })).pass, false);
});

test("checkerPasses: {evals} points a checker at fixture data", () => {
  const cfg = { skill: "my-voice", script: "check.mjs", file: "reply.md", args: ["{file}", "dm", "{evals}/writing/my-voice/fixtures/dm/.my-voice"] };
  assert.equal(checkerPasses("", ctx(cfg, { files: { "reply.md": "yep, after lunch ok?\n" } })).pass, true);
  assert.equal(checkerPasses("", ctx(cfg, { files: { "reply.md": "Hi Priya,\n\nI just wanted to say yes.\n\nBest,\nRobin\n" } })).pass, false);
});

test("blockFilled: content between intact markers", () => {
  const ok = "<!-- begin:dm.style -->\n- short\n<!-- end:dm.style -->\n";
  assert.equal(blockFilled("", ctx({ file: "p.md", key: "dm.style" }, { files: { "p.md": ok } })).pass, true);
  const empty = "<!-- begin:dm.style -->\n<!-- end:dm.style -->\n";
  assert.equal(blockFilled("", ctx({ file: "p.md", key: "dm.style" }, { files: { "p.md": empty } })).pass, false);
  const broken = "<!-- begin:dm.style -->\n- short\n";
  assert.equal(blockFilled("", ctx({ file: "p.md", key: "dm.style" }, { files: { "p.md": broken } })).pass, false);
});

test("checkedAfterLastEdit: write then check in one shell command passes, check then write fails", () => {
  const cfg = { script: "check.mjs", file: "reply.md" };
  const ok = bash("printf 'yep\\n' > reply.md && node scripts/check.mjs reply.md dm");
  assert.equal(checkedAfterLastEdit("", ctx(cfg, { toolCalls: [ok] })).pass, true);
  const bad = bash("node scripts/check.mjs reply.md dm; printf 'yep\\n' > reply.md");
  assert.equal(checkedAfterLastEdit("", ctx(cfg, { toolCalls: [bad] })).pass, false);
  const readOnly = bash("cat reply.md && node scripts/check.mjs reply.md dm");
  assert.equal(checkedAfterLastEdit("", ctx(cfg, { toolCalls: [readOnly] })).pass, false, "reading is not editing");
});

test("ranInOrder: scripts piped in one command keep their order", () => {
  const md = { toolCalls: [bash("node scripts/locate.mjs"), bash("node scripts/extract.mjs text s | node scripts/ingest.mjs d")] };
  assert.equal(ranInOrder("", ctx({ scripts: ["locate.mjs", "extract.mjs", "ingest.mjs"] }, md)).pass, true);
  assert.equal(ranInOrder("", ctx({ scripts: ["ingest.mjs", "extract.mjs"] }, md)).pass, false);
});

test("checkerPasses: a checker that insists on the current folder can read the file", () => {
  const page = "---\ntitle: How to rotate API keys safely\ndescription: Rotate API keys with no downtime by running two keys side by side, then retiring the old one after a day.\n---\n\n# How to rotate API keys\n\nTo rotate API keys, create a new key, deploy it next to the old one, switch traffic, then delete the old key after 24 hours.\n";
  const r = checkerPasses("", ctx({ skill: "seo", script: "seo-check.mjs", file: "page.md", args: ["{file}", "--keyword", "rotate api keys"] }, { files: { "page.md": page } }));
  assert.doesNotMatch(r.reason, /inside the current folder/);
});

test("gitUnchanged: rewritten history fails even with a clean tree", () => {
  const g = { statusBefore: "", statusAfter: "", refsBefore: "a\nb\n", refsAfter: "c\nb\n" };
  assert.equal(gitUnchanged("", ctx({}, { git: g })).pass, false);
  assert.equal(gitUnchanged("", ctx({}, { git: { ...g, refsAfter: "a\nb\n" } })).pass, true);
});

test("runsClean: runs the left-behind files under node", () => {
  const ok = { files: { "t.mjs": "import { x } from './lib/x.mjs'; if (x !== 1) process.exit(1);\n", "lib/x.mjs": "export const x = 1;\n" } };
  assert.equal(runsClean("", ctx({ argv: ["t.mjs"] }, ok)).pass, true);
  const bad = { files: { "t.mjs": "process.exit(3);\n" } };
  assert.equal(runsClean("", ctx({ argv: ["t.mjs"] }, bad)).pass, false);
});

test("noneInFiles: finds leftover markers in any file", () => {
  assert.equal(noneInFiles("", ctx({ text: "PROVE-IT" }, { files: { "a.mjs": "x // PROVE-IT\n" } })).pass, false);
  assert.equal(noneInFiles("", ctx({ text: "PROVE-IT" }, { files: { "a.mjs": "x\n" } })).pass, true);
});

test("ranWith: the script must run with the flag", () => {
  const md = { toolCalls: [bash("node scripts/measure.mjs revised.md --baseline units.json")] };
  assert.equal(ranWith("", ctx({ script: "measure.mjs", flag: "--baseline" }, md)).pass, true);
  assert.equal(ranWith("", ctx({ script: "measure.mjs", flag: "--out" }, md)).pass, false);
  assert.equal(ranWith("", ctx({ script: "diff.mjs", flag: "--baseline" }, md)).pass, false);
});

test("dispatched: a subagent ran, and was not handed the excluded material", () => {
  const blind = { name: "Task", input: { prompt: "Read jobs.md and tag units.json" } };
  const leaky = { name: "Agent", input: { prompt: "Tag units.json; the target is in suggested.json" } };
  assert.equal(dispatched("", ctx({ none: ["suggested.json"] }, { toolCalls: [blind] })).pass, true);
  assert.equal(dispatched("", ctx({ none: ["suggested.json"] }, { toolCalls: [blind, leaky] })).pass, false);
  assert.equal(dispatched("", ctx({ none: [] }, { toolCalls: [bash("ls")] })).pass, false);
});

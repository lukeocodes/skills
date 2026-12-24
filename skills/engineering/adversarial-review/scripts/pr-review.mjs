#!/usr/bin/env node
// Turns the review's items into one verdict and a short report, and puts them on a
// GitHub pull request as one review with inline comments.
//
// Usage: node scripts/pr-review.mjs open PR [--repo OWNER/NAME]
//        node scripts/pr-review.mjs report ITEMS.json [PICK]
//        node scripts/pr-review.mjs post ITEMS.json PICK [--send]
//        node scripts/pr-review.mjs close WORKTREE
//   open    checks the pull request out in a temporary worktree, leaving yours alone.
//           Run it from a clone of the repository.
//   report  works out the verdict and prints the report. Nits are only counted
//           unless PICK asks for them.
//   post    prints the review it would send. With --send, sends it. Run it from the
//           worktree that open made (or any clone that has both commits).
//   close   removes the worktree open made.
//   PICK    which comments to use. It never changes the verdict:
//           --level all       everything, nits included
//           --level fix       fixes, questions and blockers
//           --level blocker   only what stops the merge (critical means the same)
//           --only 1,3        these numbers from the report
//           --level none      the verdict with no comments
// ITEMS.json: { repo, pr, base, head, summary, hold: [reason], items: [item] }
//   item: { severity: blocker|fix|nit|question, title, body, path, line,
//           startLine?, side?: RIGHT|LEFT, suggestion?, remedy?, blocking? }
//   remedy (blockers): clear | answer | rethink.  blocking (questions): true | false.
//   repo and pr are left out when the review is not of a pull request.
// Exit: 0 ok, 2 usage or a bad items file, 3 runtime error, 4 limitation.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, gitOk, nodeOk, PLATFORM, preflight, refOk, repoOk, safePath } from "./lib/common.mjs";

const SEVERITIES = ["blocker", "fix", "nit", "question"];
const REMEDIES = ["clear", "answer", "rethink"];
const LEVELS = ["all", "fix", "blocker", "none"];

// Verdict to GitHub review event. HOLD is never posted.
export const EVENTS = {
  "APPROVE": "APPROVE",
  "APPROVE WITH COMMENTS": "APPROVE",
  "NEEDS INFO": "COMMENT",
  "REJECT: MINOR CHANGES": "REQUEST_CHANGES",
  "REJECT: QUESTIONS": "REQUEST_CHANGES",
  "REJECT: RETHINK": "REQUEST_CHANGES",
  "HOLD": null,
};

const isBlocking = (i) => i.severity === "blocker" || (i.severity === "question" && i.blocking === true);

export function verdict({ items = [], hold = [] }) {
  const blockers = items.filter((i) => i.severity === "blocker");
  const asks = items.some((i) => i.severity === "question" && i.blocking);
  if (blockers.some((i) => i.remedy === "rethink")) return "REJECT: RETHINK";
  if (blockers.length && (asks || blockers.some((i) => i.remedy === "answer"))) return "REJECT: QUESTIONS";
  if (blockers.length) return "REJECT: MINOR CHANGES";
  if (asks) return "NEEDS INFO";
  if (hold.length) return "HOLD";
  return items.length ? "APPROVE WITH COMMENTS" : "APPROVE";
}

// Most serious first. The numbers in the report come from this order.
export function order(items) {
  const rank = (i) => (i.severity === "blocker" ? 0 : isBlocking(i) ? 1 : i.severity === "fix" ? 2 : i.severity === "question" ? 3 : 4);
  return items.map((item, at) => ({ item, at })).sort((a, b) => rank(a.item) - rank(b.item) || a.at - b.at)
    .map(({ item }, i) => ({ ...item, n: i + 1 }));
}

export function pick(ordered, { level = "all", only = null } = {}) {
  if (only) return ordered.filter((i) => only.includes(i.n));
  if (level === "none") return [];
  if (level === "blocker") return ordered.filter(isBlocking);
  if (level === "fix") return ordered.filter((i) => i.severity !== "nit");
  return ordered;
}

// Every problem with an items file, as text. Empty means it is usable.
export function problems(r) {
  const out = [];
  if (!r || typeof r !== "object" || !Array.isArray(r.items)) return ["items must be a list"];
  if (typeof r.summary !== "string" || !r.summary.trim()) out.push("summary is missing");
  if (r.hold !== undefined && !Array.isArray(r.hold)) out.push("hold must be a list");
  r.items.forEach((i, at) => {
    const bad = (m) => out.push(`items[${at}]: ${m}`);
    if (!SEVERITIES.includes(i.severity)) bad(`severity must be one of ${SEVERITIES.join(", ")}`);
    if (i.severity === "blocker" && !REMEDIES.includes(i.remedy)) bad(`a blocker needs a remedy: ${REMEDIES.join(", ")}`);
    if (i.severity === "question" && typeof i.blocking !== "boolean") bad("a question needs blocking: true or false");
    for (const k of ["title", "body"]) if (typeof i[k] !== "string" || !i[k].trim()) bad(`${k} is missing`);
    if (i.line !== undefined && (!Number.isInteger(i.line) || i.line < 1 || !i.path)) bad("line must be a positive whole number, with a path");
    if (i.startLine !== undefined && !(Number.isInteger(i.startLine) && i.startLine >= 1 && i.startLine < i.line)) bad("startLine must be a line before line");
    if (i.side !== undefined && i.side !== "RIGHT" && i.side !== "LEFT") bad("side must be RIGHT or LEFT");
    if (i.suggestion !== undefined && (typeof i.suggestion !== "string" || i.line === undefined || i.side === "LEFT")) bad("a suggestion is text for a line on the RIGHT side");
  });
  return out;
}

const where = (i) => (i.path ? `${i.path}${i.line ? `:${i.startLine ? `${i.startLine}-` : ""}${i.line}` : ""}` : "(whole change)");
const label = (i) => (i.severity === "question" ? (i.blocking ? "question!" : "question") : i.severity);
const short = (i) => (i.path ? `  (${i.path.split("/").pop()}${i.line ? `:${i.startLine ?? i.line}` : ""})` : "");

// One line per item. Nits are only counted unless they are asked for.
export function render(r, picked = null) {
  const all = order(r.items);
  const rows = picked ?? pick(all, { level: "fix" });
  const lines = [`${verdict(r)}${r.pr ? `   PR #${r.pr}` : ""}`, r.summary.trim()];
  for (const h of r.hold ?? []) lines.push(`Waiting on: ${h}`);
  if (rows.length) lines.push("");
  const wide = String(rows.length ? Math.max(...rows.map((i) => i.n)) : 1).length;
  for (const i of rows) lines.push(`${String(i.n).padStart(wide)}  ${label(i).padEnd(9)}  ${i.title.trim()}${short(i)}`);
  const nits = all.filter((i) => i.severity === "nit" && !rows.some((row) => row.n === i.n)).length;
  if (nits) lines.push(`${rows.length ? "" : "\n"}+ ${nits} nit${nits === 1 ? "" : "s"}`);
  return lines.join("\n");
}

// Which lines a unified diff shows, per side, as { RIGHT: Map(line -> hunk), LEFT: ... }.
export function diffLines(patch) {
  const sides = { RIGHT: new Map(), LEFT: new Map() };
  let left = 0;
  let right = 0;
  let hunk = 0;
  for (const l of patch.split("\n")) {
    if (l.startsWith("@@ ")) {
      const [, a, b] = l.split(" ");
      left = Number(a.slice(1).split(",")[0]);
      right = Number(b.slice(1).split(",")[0]);
      hunk++;
    } else if (hunk === 0) continue;
    else if (l.startsWith("+")) sides.RIGHT.set(right++, hunk);
    else if (l.startsWith("-")) sides.LEFT.set(left++, hunk);
    else if (l.startsWith(" ")) { sides.RIGHT.set(right++, hunk); sides.LEFT.set(left++, hunk); }
  }
  return sides;
}

// GitHub refuses the whole review if one comment is on a line the diff does not show.
export function inDiff(i, sides) {
  if (!i.path || !i.line || !sides) return false;
  const map = sides[i.side ?? "RIGHT"];
  const hunk = map.get(i.line);
  return hunk !== undefined && (i.startLine === undefined || map.get(i.startLine) === hunk);
}

// A fence longer than any run of backticks in the text, so the text cannot close it.
export function fence(text) {
  let longest = 0;
  let run = 0;
  for (const c of text) { run = c === "`" ? run + 1 : 0; longest = Math.max(longest, run); }
  return "`".repeat(Math.max(3, longest + 1));
}

export function payload(r, picked, sidesOf, { self = false, state = "OPEN" } = {}) {
  const comments = [];
  const rest = [];
  for (const i of picked) {
    if (!inDiff(i, i.path ? sidesOf(i.path) : null)) { rest.push(i); continue; }
    const side = i.side ?? "RIGHT";
    const f = i.suggestion !== undefined ? fence(i.suggestion) : "";
    const code = i.suggestion !== undefined ? `\n\n${f}suggestion\n${i.suggestion}${i.suggestion === "" ? "" : "\n"}${f}` : "";
    comments.push({
      path: i.path, line: i.line, side,
      ...(i.startLine ? { start_line: i.startLine, start_side: side } : {}),
      body: `**${i.severity}:** ${i.body.trim()}${code}`,
    });
  }
  let event = EVENTS[verdict(r)];
  const notes = [];
  if (event !== "COMMENT" && self) { event = "COMMENT"; notes.push("your own pull request: GitHub only allows a comment"); }
  if (event !== "COMMENT" && state !== "OPEN") { event = "COMMENT"; notes.push(`the pull request is ${state.toLowerCase()}: sent as a comment`); }
  const body = [r.summary.trim(), ...rest.map((i) => `- **${i.severity}:** ${i.path ? `\`${where(i)}\`: ` : ""}${i.body.trim()}`)].join("\n\n");
  return { review: { commit_id: r.head, event, body, comments }, rest, notes };
}

function gh(args, input) {
  const r = spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
  return { ok: !r.error && r.status === 0, out: r.stdout ?? "", err: (r.error?.message ?? r.stderr ?? "").trim() };
}
const ghOk = () => [gh(["auth", "status"]).ok, `the GitHub CLI (gh) is missing or not logged in, on ${PLATFORM}. Install it and run: gh auth login`];

function fail(msg) { console.log(`ERROR ${msg}`); process.exit(3); }
function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node scripts/pr-review.mjs open PR [--repo OWNER/NAME] | report ITEMS.json [PICK] | post ITEMS.json PICK [--send] | close WORKTREE");
  console.error("PICK: --level all|fix|blocker|none, or --only 1,3");
  process.exit(2);
}

function prInfo(pr, repo) {
  const r = gh(["pr", "view", pr, ...(repo ? ["--repo", repo] : []), "--json", "number,url,title,state,isDraft,author,isCrossRepository,baseRefOid,headRefOid"]);
  if (!r.ok) fail(`cannot read the pull request: ${r.err}`);
  const info = JSON.parse(r.out);
  const parts = new URL(info.url).pathname.split("/");
  const me = gh(["api", "user", "--jq", ".login"]);
  if (!me.ok) fail(`cannot read the logged-in user: ${me.err}`);
  return { ...info, repo: `${parts[1]}/${parts[2]}`, self: me.out.trim() === info.author.login };
}

function open(argv) {
  const [pr, ...rest] = argv;
  if (!refOk(pr)) usage("open needs a pull request number or URL");
  let repo = null;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--repo" && refOk(rest[i + 1])) repo = rest[++i];
    else usage(`unknown argument: ${rest[i]}`);
  }
  preflight([nodeOk(), gitOk(), repoOk(), ghOk()]);
  const info = prInfo(pr, repo);
  const here = gh(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  if (here.out.trim().toLowerCase() !== info.repo.toLowerCase()) {
    console.log(`LIMITATION: this folder is a clone of ${here.out.trim() || "an unknown repository"}, not ${info.repo}. Run it from a clone of ${info.repo}.`);
    process.exit(4);
  }
  // The pull request's own ref, so a deleted branch or a fork works the same way.
  const url = `https://github.com/${info.repo}.git`;
  const f = git(["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "fetch", "--quiet", "--no-tags", url, `refs/pull/${info.number}/head`, info.baseRefOid]);
  if (!f.ok) fail(`cannot fetch the pull request: ${f.err}`);
  const mb = git(["merge-base", info.baseRefOid, info.headRefOid]);
  if (!mb.ok) fail(`no merge-base for the pull request: ${mb.err}`);
  const dir = join(realpathSync(mkdtempSync(join(tmpdir(), "adversarial-review-"))), "tree");
  const w = git(["worktree", "add", "--quiet", "--detach", dir, info.headRefOid]);
  if (!w.ok) fail(`cannot make the worktree: ${w.err}`);
  console.log(`PR ${info.repo}#${info.number} ${info.title}`);
  console.log(`STATE ${info.state}${info.isDraft ? " draft" : ""}`);
  console.log(`BASE ${mb.out.trim()}`);
  console.log(`HEAD ${info.headRefOid}`);
  console.log(`WORKTREE ${dir}`);
  if (info.self) console.log("SELF this is your own pull request: the review can only be posted as a comment");
  if (info.isCrossRepository) console.log("FORK the code comes from a fork: ask before running any of it");
}

function load(file) {
  if (!file || file.startsWith("-")) usage("an items file is needed");
  let r;
  try { r = JSON.parse(readFileSync(safePath(file), "utf8")); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(2); }
  const bad = problems(r);
  if (bad.length) { for (const b of bad) console.error(`BAD ${b}`); process.exit(2); }
  return r;
}

function parsePick(argv, total) {
  const out = { level: null, only: null, send: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--send") out.send = true;
    else if (argv[i] === "--level") {
      const l = String(argv[++i]).toLowerCase();
      out.level = l === "critical" ? "blocker" : l;
      if (!LEVELS.includes(out.level)) usage(`--level must be one of ${LEVELS.join(", ")}`);
    } else if (argv[i] === "--only") {
      out.only = String(argv[++i]).split(",").map(Number);
      if (out.only.some((n) => !Number.isInteger(n) || n < 1 || n > total)) usage(`--only takes numbers from 1 to ${total}`);
    } else usage(`unknown argument: ${argv[i]}`);
  }
  if (out.level && out.only) usage("use --level or --only, not both");
  return out;
}

function post(argv) {
  const r = load(argv[0]);
  const all = order(r.items);
  const opts = parsePick(argv.slice(1), all.length);
  if (!opts.level && !opts.only) usage("say which comments to post: --level or --only");
  for (const k of ["repo", "pr", "base", "head"]) if (!r[k]) usage(`the items file has no ${k}, so there is no pull request to post to`);
  if (!refOk(r.base) || !refOk(r.head)) usage("base and head must be commits");
  if (verdict(r) === "HOLD") { console.log("HOLD nothing is posted until what it waits on is in"); return; }
  preflight([nodeOk(), gitOk(), repoOk(), ghOk()]);
  const info = prInfo(String(r.pr), r.repo);
  if (info.headRefOid !== r.head) fail(`the pull request moved from ${r.head.slice(0, 9)} to ${info.headRefOid.slice(0, 9)} since the review. Review it again.`);
  const cache = new Map();
  const sidesOf = (path) => {
    if (!cache.has(path)) {
      const d = git(["diff", "-M", "-U3", "--no-color", "--no-ext-diff", r.base, r.head]);
      if (!d.ok) fail(`cannot read the diff: ${d.err}`);
      for (const part of ("\n" + d.out).split("\ndiff --git ").slice(1)) {
        const head = part.split("\n@@ ")[0].split("\n");
        const name = (p) => { const l = head.find((x) => x.startsWith(p)); return l && l.slice(p.length).split("\t")[0]; };
        const file = name("+++ b/") ?? name("--- a/");
        if (file) cache.set(file, diffLines(part));
      }
      if (!cache.has(path)) cache.set(path, null);
    }
    return cache.get(path);
  };
  const { review, rest, notes } = payload(r, pick(all, opts), sidesOf, info);
  console.log(`EVENT ${review.event}  (${verdict(r)})`);
  for (const n of notes) console.log(`NOTE ${n}`);
  for (const i of rest) console.log(`BODY ${i.n} ${where(i)} is not a line in the diff: it goes in the review's text`);
  console.log(`BODY-TEXT\n${review.body}`);
  for (const c of review.comments) console.log(`\nINLINE ${c.path}:${c.start_line ? `${c.start_line}-` : ""}${c.line} ${c.side}\n${c.body}`);
  if (!opts.send) { console.log("\nDRY-RUN nothing was sent. Add --send to post it."); return; }
  const sent = gh(["api", "--method", "POST", `repos/${info.repo}/pulls/${info.number}/reviews`, "--input", "-"], JSON.stringify(review));
  if (!sent.ok) fail(`GitHub refused the review, nothing was posted: ${sent.err}`);
  console.log(`\nPOSTED ${JSON.parse(sent.out).html_url}`);
}

function close(argv) {
  if (!argv[0]) usage("close needs the WORKTREE path that open printed");
  const dir = safePath(argv[0]);
  if (!dir.split(/[\\/]/).some((p) => p.startsWith("adversarial-review-"))) usage(`not a worktree that open made: ${dir}`);
  preflight([nodeOk(), gitOk(), repoOk()]);
  const r = git(["worktree", "remove", "--force", dir]);
  if (!r.ok) fail(`cannot remove ${dir}: ${r.err}`);
  console.log(`CLOSED ${dir}`);
}

function main([cmd, ...argv]) {
  if (cmd === "open") return open(argv);
  if (cmd === "post") return post(argv);
  if (cmd === "close") return close(argv);
  if (cmd !== "report") usage();
  preflight([nodeOk()]);
  const r = load(argv[0]);
  const all = order(r.items);
  const opts = parsePick(argv.slice(1), all.length);
  if (opts.send) usage("report never sends: use post");
  console.log(render(r, pick(all, { level: opts.level ?? "fix", only: opts.only })));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));

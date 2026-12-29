#!/usr/bin/env node
// Turns the review's items into one verdict and a short report the user can explore, and
// puts the comments they had drafted, saw and approved on a GitHub pull request.
//
// Usage: node scripts/pr-review.mjs open PR [--repo OWNER/NAME]
//        node scripts/pr-review.mjs report ITEMS.json [--show WHAT]
//        node scripts/pr-review.mjs post ITEMS.json [--only 1,3] [--as comment] [--send CODE]
//        node scripts/pr-review.mjs close WORKTREE
//   open    checks the pull request out in a temporary worktree, leaving yours alone.
//           Run it from a clone of the repository.
//   report  the verdict, the biggest few problems with what to do about each, and a count
//           of everything else. --show opens up more: a kind (blocker, fix, question,
//           nit), all, or numbers such as 1,3 for the detail of those items.
//   post    prints the drafts word for word, then a CODE. Sends nothing. Only items with
//           a body count as drafted. With --send and the CODE of the drafts the user
//           approved, sends exactly those. Any change to the text, the pick or the pull
//           request makes the code stop working. Run it from the worktree open made.
//           --only 1,3     just these drafts
//           --as comment   a plain comment, whatever the verdict is
//   close   removes the worktree open made.
// ITEMS.json: { repo, pr, base, head, summary, hold: [reason], items: [item], message?, writtenWith? }
//   item: { severity: blocker|fix|nit|question, title, why, advice, path, line,
//           startLine?, side?: RIGHT|LEFT, remedy?, blocking?, body?, suggestion? }
//   remedy (blockers): clear | answer | rethink.  blocking (questions): true | false.
//   body, suggestion and message (the review's own text) are the drafts: left out until
//   the user asks for them. writtenWith lists the voice and writing skills used on the
//   drafts, [] when there are none; post refuses drafts without it. repo and pr are left out when it is not a pull request.
// Exit: 0 ok, 2 usage or a bad items file, 3 runtime error, 4 limitation.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, gitOk, nodeOk, PLATFORM, preflight, refOk, repoOk, safePath } from "./lib/common.mjs";

const SEVERITIES = ["blocker", "fix", "nit", "question"];
const REMEDIES = ["clear", "answer", "rethink"];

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

const SENT_AS = { APPROVE: "approve", COMMENT: "comment", REQUEST_CHANGES: "request changes" };

// How many problems the first report spells out. The rest are counted.
export const FOCUS = 3;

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

// The kinds of item, biggest first. A report opens with the first kind that has any.
export const TIERS = [
  { show: "blocker", one: "blocker", many: "blockers", has: (i) => i.severity === "blocker" },
  { show: "question", one: "question that could block", many: "questions that could block", has: (i) => i.severity === "question" && i.blocking === true },
  { show: "fix", one: "fix", many: "fixes", has: (i) => i.severity === "fix" },
  { show: "question", one: "question", many: "questions", has: (i) => i.severity === "question" && !i.blocking },
  { show: "nit", one: "nit", many: "nits", has: (i) => i.severity === "nit" },
];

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
    for (const k of ["title", "why", "advice"]) if (typeof i[k] !== "string" || !i[k].trim()) bad(`${k} is missing`);
    if (i.body !== undefined && (typeof i.body !== "string" || !i.body.trim())) bad("body must be text, or left out until it is drafted");
    if (i.line !== undefined && (!Number.isInteger(i.line) || i.line < 1 || !i.path)) bad("line must be a positive whole number, with a path");
    if (i.startLine !== undefined && !(Number.isInteger(i.startLine) && i.startLine >= 1 && i.startLine < i.line)) bad("startLine must be a line before line");
    if (i.side !== undefined && i.side !== "RIGHT" && i.side !== "LEFT") bad("side must be RIGHT or LEFT");
    if (i.suggestion !== undefined && (typeof i.suggestion !== "string" || i.line === undefined || i.side === "LEFT")) bad("a suggestion is text for a line on the RIGHT side");
    if (i.suggestion !== undefined && i.body === undefined) bad("a suggestion needs a drafted body");
  });
  return out;
}

const where = (i) => (i.path ? `${i.path}${i.line ? `:${i.startLine ? `${i.startLine}-` : ""}${i.line}` : ""}` : "(whole change)");
const short = (i) => (i.path ? `  (${i.path.split("/").pop()}${i.line ? `:${i.startLine ?? i.line}` : ""})` : "");
const count = (n, t) => `${n} ${n === 1 ? t.one : t.many}`;
const brief = (i) => `${i.n}  ${i.title.trim()}${short(i)}\n   What I'd do: ${i.advice.trim()}`;
const full = (i) => `${i.n}  ${i.title.trim()}\n   ${where(i)}\n   ${i.why.trim()}\n   What I'd do: ${i.advice.trim()}`;

// With no `show`: the verdict, the biggest few problems and a count of the rest.
// `show` is a kind, "all", or a list of numbers.
export function render(r, show = null) {
  const all = order(r.items);
  if (Array.isArray(show)) return all.filter((i) => show.includes(i.n)).map(full).join("\n\n");
  const groups = TIERS.map((t) => ({ t, items: all.filter(t.has) })).filter((g) => g.items.length);
  if (show) {
    const open = groups.filter((g) => show === "all" || g.t.show === show);
    return open.length ? open.map((g) => [`${count(g.items.length, g.t)}:`, ...g.items.map(brief)].join("\n")).join("\n\n") : `No ${show}s.`;
  }
  const lines = [`${verdict(r)}${r.pr ? `   PR #${r.pr}` : ""}`, r.summary.trim()];
  for (const h of r.hold ?? []) lines.push(`Waiting on: ${h}`);
  const [top, ...rest] = groups;
  const open = top && top.t.show !== "nit" ? top : null;
  if (open) {
    const more = open.items.length - FOCUS;
    lines.push("", `${count(open.items.length, open.t)}${more > 0 ? `, the biggest ${FOCUS} first` : ""}:`, ...open.items.slice(0, FOCUS).map(brief));
    if (more > 0) lines.push(`+ ${more} more`);
  }
  const also = open ? rest : groups;
  if (also.length) lines.push("", `Also: ${also.map((g) => count(g.items.length, g.t)).join(", ")}`);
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

export function payload(r, picked, sidesOf, { self = false, state = "OPEN", as = null } = {}) {
  const comments = [];
  const placed = [];
  const rest = [];
  for (const i of picked) {
    if (!inDiff(i, i.path ? sidesOf(i.path) : null)) { rest.push(i); continue; }
    const side = i.side ?? "RIGHT";
    const f = i.suggestion !== undefined ? fence(i.suggestion) : "";
    const code = i.suggestion !== undefined ? `\n\n${f}suggestion\n${i.suggestion}${i.suggestion === "" ? "" : "\n"}${f}` : "";
    placed.push(i);
    comments.push({
      path: i.path, line: i.line, side,
      ...(i.startLine ? { start_line: i.startLine, start_side: side } : {}),
      body: `**${i.severity}:** ${i.body.trim()}${code}`,
    });
  }
  let event = EVENTS[verdict(r)];
  const notes = [];
  if (as === "comment") event = "COMMENT";
  if (event !== "COMMENT" && self) { event = "COMMENT"; notes.push("your own pull request: GitHub only allows a comment"); }
  if (event !== "COMMENT" && state !== "OPEN") { event = "COMMENT"; notes.push(`the pull request is ${state.toLowerCase()}: sent as a comment`); }
  const body = [r.message.trim(), ...rest.map((i) => `- **${i.severity}:** ${i.path ? `\`${where(i)}\`: ` : ""}${i.body.trim()}`)].join("\n\n");
  return { review: { commit_id: r.head, event, body, comments }, placed, rest, notes };
}

// Ties a yes to the exact review that was previewed.
export function code(target, review) {
  return createHash("sha256").update(JSON.stringify([target, review])).digest("hex").slice(0, 8);
}

const indent = (text, by = "   ") => text.split("\n").map((l) => (l ? by + l : "")).join("\n");

// The drafts, as the user reads them before saying they can go. oldText(item) gives the
// lines a suggestion replaces.
export function preview(r, sent, oldText = () => "") {
  const { review, placed, notes } = sent;
  const out = [
    `DRAFT for ${r.repo}#${r.pr}, not posted. It would go as: ${SENT_AS[review.event]}`,
    ...(r.writtenWith?.length ? [`Written with: ${r.writtenWith.join(", ")}`] : []),
    ...notes.map((n) => `Note: ${n}`),
    "", indent(review.body),
  ];
  for (const i of placed) {
    out.push("", `${i.n}  ${where(i)}${i.side === "LEFT" ? " (removed line)" : ""}`, indent(`**${i.severity}:** ${i.body.trim()}`));
    if (i.suggestion === undefined) continue;
    const mark = (text, sign) => (text === "" ? [] : text.split("\n").map((l) => `     ${sign} ${l}`));
    out.push("   Suggested change:", ...mark(oldText(i), "-"), ...(i.suggestion === "" ? ["     (delete the lines)"] : mark(i.suggestion, "+")));
  }
  return out.join("\n");
}

function gh(args, input) {
  const r = spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
  return { ok: !r.error && r.status === 0, out: r.stdout ?? "", err: (r.error?.message ?? r.stderr ?? "").trim() };
}
const ghOk = () => [gh(["auth", "status"]).ok, `the GitHub CLI (gh) is missing or not logged in, on ${PLATFORM}. Install it and run: gh auth login`];

function fail(msg) { console.log(`ERROR ${msg}`); process.exit(3); }
function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: node scripts/pr-review.mjs open PR [--repo OWNER/NAME] | report ITEMS.json [--show WHAT] | post ITEMS.json [--only 1,3] [--as comment] [--send CODE] | close WORKTREE");
  console.error("WHAT: blocker|fix|question|nit|all, or numbers such as 1,3");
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

function numbers(text, total) {
  const ns = String(text).split(",").map(Number);
  if (ns.some((n) => !Number.isInteger(n) || n < 1 || n > total)) usage(`use numbers from 1 to ${total}`);
  return ns;
}

function parsePost(argv, total) {
  const out = { only: null, as: null, send: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--send") {
      out.send = argv[++i];
      if (!out.send || out.send.startsWith("-")) usage("--send needs the CODE of the drafts the user approved");
    } else if (argv[i] === "--only") out.only = numbers(argv[++i], total);
    else if (argv[i] === "--as" && argv[i + 1] === "comment") out.as = argv[++i];
    else usage(`unknown argument: ${argv[i]}`);
  }
  return out;
}

function post(argv) {
  const r = load(argv[0]);
  const all = order(r.items);
  const opts = parsePost(argv.slice(1), all.length);
  for (const k of ["repo", "pr", "base", "head"]) if (!r[k]) usage(`the items file has no ${k}, so there is no pull request to post to`);
  const undrafted = (opts.only ?? []).filter((n) => all[n - 1].body === undefined);
  if (undrafted.length) usage(`not drafted yet: ${undrafted.join(", ")}`);
  if (typeof r.message !== "string" || !r.message.trim()) usage("message is missing: draft the review's own text first");
  if (!Array.isArray(r.writtenWith)) usage("writtenWith is missing: run peers.mjs status --lens voice prose, write the drafts with the voice and writing skills it finds, then list them ([] if there are none)");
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
  const picked = all.filter((i) => i.body !== undefined && (!opts.only || opts.only.includes(i.n)));
  const result = payload(r, picked, sidesOf, { ...info, as: opts.as });
  const { review } = result;
  const now = code(`${info.repo}#${info.number}`, review);
  if (!opts.send) {
    const oldText = (i) => {
      const f = git(["show", `${r.head}:${i.path}`]);
      return f.ok ? f.out.split("\n").slice((i.startLine ?? i.line) - 1, i.line).join("\n") : "";
    };
    console.log(preview(r, result, oldText));
    console.log(`\nCODE ${now}`);
    return;
  }
  if (opts.send !== now) fail("these are not the drafts that were shown, so nothing was posted. Show the user the new ones and ask again.");
  const sent = gh(["api", "--method", "POST", `repos/${info.repo}/pulls/${info.number}/reviews`, "--input", "-"], JSON.stringify(review));
  if (!sent.ok) fail(`GitHub refused the review, nothing was posted: ${sent.err}`);
  console.log(`POSTED ${JSON.parse(sent.out).html_url}`);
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
  const [flag, what, ...extra] = argv.slice(1);
  if (flag === undefined) return console.log(render(r));
  if (flag !== "--show" || what === undefined || extra.length) usage("report takes only --show WHAT");
  const kind = what === "all" || TIERS.some((t) => t.show === what);
  console.log(render(r, kind ? what : numbers(what, all.length)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));

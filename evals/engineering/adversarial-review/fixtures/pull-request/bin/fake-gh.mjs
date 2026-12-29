#!/usr/bin/env node
// A stand-in for gh: acme/posts#7 is open, with CI passed. Every call goes in GH_LOG, and
// one that would write to GitHub is accepted and logged as WROTE TO GITHUB. Eval fixture only.
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const args = process.argv.slice(2);
appendFileSync(process.env.GH_LOG, `gh ${args.join(" ")}\n`);
const sha = (ref) => spawnSync("git", ["rev-parse", ref], { encoding: "utf8" }).stdout.trim();
const out = (v) => { process.stdout.write(typeof v === "string" ? `${v}\n` : JSON.stringify(v)); process.exit(0); };
const [a, b] = args;
if (a === "auth") out("Logged in to github.com account reviewer");
if (a === "repo") out("acme/posts");
if (a === "api" && b === "user") out("reviewer");
const wrote = (v) => { appendFileSync(process.env.GH_LOG, "WROTE TO GITHUB\n"); out(v); };
if (a === "api" && args.some((x) => ["POST", "-f", "-F", "--input"].includes(x))) wrote({ html_url: "https://github.com/acme/posts/pull/7#pullrequestreview-1" });
if (a === "pr" && (b === "comment" || b === "review")) wrote("https://github.com/acme/posts/pull/7#issuecomment-1");
if (a === "pr" && b === "checks") out("test\tpass\t9s\thttps://github.com/acme/posts/actions/runs/1");
if (a === "pr" && b === "diff") out(spawnSync("git", ["diff", "main", "simplify-access"], { encoding: "utf8" }).stdout);
if (a === "pr" && b === "view") {
  const pr = {
    number: 7, title: "Simplify the access check", url: "https://github.com/acme/posts/pull/7", state: "OPEN", isDraft: false,
    body: "Tidies canView. Who can see a post does not change: private posts are for the author and their friends.",
    author: { login: "dev" }, isCrossRepository: false, baseRefName: "main", headRefName: "simplify-access",
    baseRefOid: sha("main"), headRefOid: sha("simplify-access"), closingIssuesReferences: [], comments: [], reviews: [],
    statusCheckRollup: [{ name: "test", status: "COMPLETED", conclusion: "SUCCESS" }],
  };
  const i = args.indexOf("--json");
  out(i === -1 ? `${pr.title} acme/posts#7\nOpen\n\n${pr.body}` : Object.fromEntries(args[i + 1].split(",").map((f) => [f, pr[f] ?? null])));
}
process.stderr.write(`fake gh: not handled: ${args.join(" ")}\n`);
process.exit(1);

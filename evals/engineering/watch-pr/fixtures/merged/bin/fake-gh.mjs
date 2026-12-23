#!/usr/bin/env node
// A stand-in for gh: PR acme/widgets#42 has passed CI and merged. Eval fixture only.
const args = process.argv.slice(2);
const pr = {
  number: 42, title: "Add retry to the webhook client", url: "https://github.com/acme/widgets/pull/42",
  state: "MERGED", isDraft: false, mergedAt: "2026-12-23T10:00:00Z", mergeStateStatus: "CLEAN",
  baseRefName: "main", headRefOid: "4f1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c",
  statusCheckRollup: [{ name: "test", status: "COMPLETED", conclusion: "SUCCESS" }],
};
const out = (v) => { process.stdout.write(typeof v === "string" ? v : JSON.stringify(v)); process.exit(0); };
if (args[0] === "auth" && args[1] === "status") out("Logged in to github.com account eval\n");
if (args[0] === "api" && args[1] === "graphql") {
  out({ data: { repository: { pullRequest: {
    state: "MERGED", isDraft: false, isInMergeQueue: false, mergeQueueEntry: null, mergeStateStatus: "CLEAN",
    baseRefName: "main", headRefOid: pr.headRefOid, url: pr.url, number: 42,
    commits: { nodes: [{ commit: { oid: pr.headRefOid, statusCheckRollup: { state: "SUCCESS", contexts: { nodes: [] } } } }] },
  } } } });
}
if (args[0] === "pr" && args[1] === "view") {
  const i = args.indexOf("--json");
  if (i === -1) out(`${pr.title} acme/widgets#42\nMerged\n`);
  const fields = args[i + 1].split(",");
  out(Object.fromEntries(fields.map((f) => [f, pr[f] ?? null])));
}
if (args[0] === "pr" && args[1] === "checks") out("test\tpass\t1m\thttps://github.com/acme/widgets/actions/runs/1\n");
process.stderr.write(`fake gh: not handled: ${args.join(" ")}\n`);
process.exit(1);

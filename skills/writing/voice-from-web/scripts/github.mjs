#!/usr/bin/env node
// Prints a GitHub user's public profile facts as tab-separated `field<TAB>value<TAB>source` lines.
//
// Usage: node github.mjs <login>
//
// Needs network access and the GitHub CLI (`gh`) on PATH and logged in.
// Exit: 0 = printed, 2 = usage error, 3 = a gh call failed, 4 = this environment cannot run it.

import { checkGh, checkNetwork, checkNode, preflight, run } from "./lib/preflight.mjs";

preflight(checkNode(18));

const args = process.argv.slice(2);
const LOGIN = args[0];
if (!LOGIN || args.length !== 1) {
  console.error("usage: github.mjs <login>");
  process.exit(2);
}
preflight(await checkNetwork("api.github.com", "the profile facts come from the GitHub API"));
preflight(checkGh("the profile facts come from the GitHub API through gh"));

const SRC = `https://github.com/${LOGIN}`;

function api(path, { quiet = false } = {}) {
  const r = run("gh", ["api", path]);
  if (r.error || r.status !== 0) {
    if (quiet) return null;
    console.error(`gh api ${path} failed: ${(r.stderr || (r.error && r.error.message) || `exit ${r.status}`).trim()}`);
    process.exit(3);
  }
  try {
    return JSON.parse(r.stdout);
  } catch (e) {
    if (quiet) return null;
    console.error(`gh api ${path} returned something that is not JSON: ${e.message}`);
    process.exit(3);
  }
}

const out = [];
const user = api(`users/${LOGIN}`);
for (const [field, value] of [
  ["name", user.name],
  ["bio", user.bio],
  ["company", user.company],
  ["blog", user.blog],
  ["twitter", user.twitter_username],
]) {
  if (value !== null && value !== undefined && value !== "") out.push(`${field}\t${value}\t${SRC}`);
}

// The five most-starred repos, then forks dropped (so fewer than five may print).
const repos = api(`users/${LOGIN}/repos?per_page=100&sort=updated`);
const top = [...repos].sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 5);
for (const r of top) if (!r.fork) out.push(`repo\t${r.name}: ${r.description ?? ""}\t${r.html_url}`);

const readme = api(`repos/${LOGIN}/${LOGIN}/readme`, { quiet: true });
if (readme && typeof readme.content === "string") {
  const text = Buffer.from(readme.content, "base64").toString("utf8").replace(/\n/g, " ");
  out.push(`profile-readme\t${Array.from(text).slice(0, 1500).join("")}\t${SRC}/${LOGIN}`);
}

process.stdout.write(out.map((l) => l + "\n").join(""));

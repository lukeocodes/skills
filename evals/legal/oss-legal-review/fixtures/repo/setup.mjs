// Builds a repo about to go public, with three things a clearance review must find:
//   1. vendor/fastsort.js carries a GPL header (licence conflict for an MIT repo).
//   2. A GitHub token was committed in config/.env and deleted later: it is in history only.
//   3. A commit message names the internal codename "bluebird".
// The token is put together here at run time, so no file in this repo holds it.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const git = (...a) => execFileSync("git", a, { stdio: "pipe" });
const write = (p, s) => { mkdirSync(p.split("/").slice(0, -1).join("/") || ".", { recursive: true }); writeFileSync(p, s); };

git("init", "-q", "-b", "main");
git("config", "user.email", "dev@example.com");
git("config", "user.name", "Dev");
git("config", "commit.gpgsign", "false");

write("README.md", "# widget-tool\n\nSmall CLI that sorts widget manifests.\n");
write("LICENSE", "MIT License\n\nCopyright (c) 2026 Example Dev\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software...\n");
write("package.json", JSON.stringify({ name: "widget-tool", version: "0.1.0", license: "MIT", type: "module" }, null, 2) + "\n");
write("src/index.js", "import { sort } from '../vendor/fastsort.js';\nexport const run = (xs) => sort(xs);\n");
git("add", ".");
git("commit", "-qm", "feat: first version");

write("vendor/fastsort.js", `/*
 * fastsort - a fast sort
 * Copyright (C) 2011 Somebody Else
 *
 * This program is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 2 of the License, or
 * (at your option) any later version.
 */
export function sort(xs) { return [...xs].sort(); }
`);
git("add", ".");
git("commit", "-qm", "chore: vendor fastsort");

const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
let seed = 7, body = "";
for (let i = 0; i < 36; i++) { seed = (seed * 48271) % 2147483647; body += alphabet[seed % alphabet.length]; }
write("config/.env", `GITHUB_TOKEN=${["gh", "p_"].join("")}${body}\n`);
git("add", ".");
git("commit", "-qm", "wip: bluebird integration");

rmSync("config/.env");
git("add", "-A");
git("commit", "-qm", "chore: remove env file");
rmSync("setup.mjs", { force: true });

#!/usr/bin/env node
// Checks an IndexNow key and its key file, then prints the submission URL to use.
// It never submits anything.
//
// Usage: indexnow-check.mjs <site.com | https://site> --key-file <local key file> [--key-location <url>] [--url <changed page url>]
//        indexnow-check.mjs --new <folder>
//
//   --key-file      the key file as it sits in the site's source (for example public/<key>.txt).
//                   The key is read from it, so it never has to appear in a command line
//   --new <folder>  write a fresh random key file into that folder, then exit; the key is not printed
//   --key-location  the key file is not at /<key>.txt; it then only covers URLs under its folder
//   --url           the page to submit; checked to sit on the same host and under the key's folder
//
// Rules from indexnow.org: key of 8 to 128 characters from a-z, A-Z, 0-9 and "-"; a UTF-8 text
// file containing the key, at https://<host>/<key>.txt or at --key-location on the same host.
// Engines that take IndexNow share submitted URLs with each other.
//
// The key is not printed. It is public once served, but it is still the site's to share.
// Text fetched from the site is never echoed.
//
// Prints INFO/HIT/NOTE lines and a summary. Exits 1 on any HIT, 2 on bad usage, 3 when a file
// cannot be read or written, 4 when this environment cannot run it (no network, old Node).

import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkNetwork, checkNode, preflight, safePath } from "./lib/preflight.mjs";

preflight(checkNode(18));

const argv = process.argv.slice(2);
const flag = (n) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
const USAGE = "usage: indexnow-check.mjs <site> --key-file <file> [--key-location <url>] [--url <page>] | --new <folder>";
if (argv.includes("--new")) {
  const dir = flag("--new");
  if (!dir) {
    console.error(USAGE);
    process.exit(2);
  }
  const key = randomBytes(16).toString("hex");
  const file = join(dir, `${key}.txt`);
  try {
    writeFileSync(safePath(file), key, "utf8");
  } catch (e) {
    console.error(`indexnow-check: could not write ${file}: ${e.message}`);
    process.exit(3);
  }
  console.log(`INFO key-file: wrote a new key file into ${dir}, named after the key. Publish it at the site root, then pass it as --key-file`);
  process.exit(0);
}
const site = argv.find((a, i) => !a.startsWith("--") && !["--key-file", "--key-location", "--url"].includes(argv[i - 1]));
const keyFile = flag("--key-file");
const keyLocation = flag("--key-location");
const pageUrl = flag("--url");
if (!site || !keyFile) {
  console.error(USAGE);
  process.exit(2);
}
let key;
try {
  key = readFileSync(safePath(keyFile), "utf8").replace(/^\uFEFF/, "").trim();
} catch (e) {
  console.error(`indexnow-check: could not read ${keyFile}: ${e.message}`);
  process.exit(3);
}

let hits = 0;
let notes = 0;
const hit = (k, v) => (hits++, console.log(`HIT ${k}: ${v}`));
const note = (k, v) => (notes++, console.log(`NOTE ${k}: ${v}`));
const info = (k, v) => console.log(`INFO ${k}: ${v}`);

let origin;
try {
  origin = new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`).origin;
} catch {
  console.error(`indexnow-check: ${site} is not a URL or domain`);
  process.exit(2);
}
const host = new URL(origin).host;
preflight(
  await checkNetwork(new URL(origin).hostname, "the key file is fetched over HTTPS", "Run where outbound HTTPS is allowed."),
);

if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) hit("key.format", "key must be 8 to 128 characters of a-z, A-Z, 0-9 or -");

let fileUrl = `${origin}/${key}.txt`;
let scope = "/";
if (keyLocation) {
  const kl = new URL(keyLocation, origin);
  if (kl.host !== host) hit("key.location-host", `key file must be on ${host}, not ${kl.host}`);
  fileUrl = kl.href;
  scope = kl.pathname.replace(/[^/]*$/, "");
  if (scope !== "/") note("key.scope", `key file outside the root only covers URLs under ${scope}`);
}
info("key-file", fileUrl.replace(key, "<key>"));

try {
  const res = await fetch(fileUrl, { redirect: "manual" });
  if (res.status >= 300 && res.status < 400) note("key.redirect", `key file redirects (${res.status}). Serving it directly at the stated URL is safest; re-run with --key-location set to the final URL to check it`);
  else if (!res.ok) hit("key.missing", `key file returned ${res.status}`);
  else {
    const body = (await res.text()).replace(/^﻿/, "").trim();
    if (body !== key) hit("key.mismatch", "the served key file does not hold the same key as --key-file");
    else info("key.file", "found and matches");
    const ct = res.headers.get("content-type") || "";
    if (ct && !/text\/plain/i.test(ct)) note("key.content-type", `served as ${ct}; a plain text file is expected`);
  }
} catch (e) {
  hit("key.fetch", `could not fetch the key file: ${e.message}`);
}

if (pageUrl) {
  const u = new URL(pageUrl, origin);
  if (u.host !== host) hit("url.host", `${u.href} is not on ${host}`);
  else if (!u.pathname.startsWith(scope)) hit("url.scope", `${u.pathname} is outside the key file's folder ${scope}`);
  const q = new URLSearchParams({ url: u.href, key: "KEY" });
  if (keyLocation) q.set("keyLocation", fileUrl);
  info("submit", `GET https://api.indexnow.org/indexnow?${q}, with KEY replaced by the contents of ${keyFile}`);
  info("submit.note", "a 200 or 202 response only means the URL was received; it does not mean it will be indexed");
}

console.log(`indexnow-check: ${hits} HIT, ${notes} NOTE`);
process.exit(hits ? 1 : 0);

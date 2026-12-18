#!/usr/bin/env node
// Checks an IndexNow key and its key file, then prints the submission URL to use.
// It never submits anything.
//
// Usage: indexnow-check.mjs <site.com | https://site> --key <key> [--key-location <url>] [--url <changed page url>]
//        indexnow-check.mjs --new
//
//   --new           print a fresh random key and the file to create, then exit
//   --key-location  the key file is not at /<key>.txt; it then only covers URLs under its folder
//   --url           the page to submit; checked to sit on the same host and under the key's folder
//
// Rules from indexnow.org: key of 8 to 128 characters from a-z, A-Z, 0-9 and "-"; a UTF-8 text
// file containing the key, at https://<host>/<key>.txt or at --key-location on the same host.
// Engines that take IndexNow share submitted URLs with each other.
//
// Prints INFO/HIT/NOTE lines and a summary. Exits 1 on any HIT, 2 on bad usage, 4 when this
// environment cannot run it (no network, old Node).

import { randomBytes } from "node:crypto";
import { checkNetwork, checkNode, preflight } from "./lib/preflight.mjs";

preflight(checkNode(18));

const argv = process.argv.slice(2);
const flag = (n) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
if (argv.includes("--new")) {
  const key = randomBytes(16).toString("hex");
  console.log(`key: ${key}`);
  console.log(`create: https://<your host>/${key}.txt containing exactly: ${key}`);
  process.exit(0);
}
const site = argv.find((a, i) => !a.startsWith("--") && !["--key", "--key-location", "--url"].includes(argv[i - 1]));
const key = flag("--key");
const keyLocation = flag("--key-location");
const pageUrl = flag("--url");
if (!site || !key) {
  console.error("usage: indexnow-check.mjs <site> --key <key> [--key-location <url>] [--url <page>] | --new");
  process.exit(2);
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
info("key-file", fileUrl);

try {
  const res = await fetch(fileUrl, { redirect: "manual" });
  if (res.status >= 300 && res.status < 400) note("key.redirect", `key file redirects (${res.status}) to ${res.headers.get("location")}. Serving it directly at the stated URL is safest; re-run with --key-location set to the final URL to check it`);
  else if (!res.ok) hit("key.missing", `key file returned ${res.status}`);
  else {
    const body = (await res.text()).replace(/^﻿/, "").trim();
    if (body !== key) hit("key.mismatch", `key file contains "${body.slice(0, 40)}", expected the key`);
    else info("key.file", "found and matches");
    const ct = res.headers.get("content-type") || "";
    if (ct && !/text\/plain/i.test(ct)) note("key.content-type", `served as ${ct}; a plain text file is expected`);
  }
} catch (e) {
  hit("key.fetch", `could not fetch ${fileUrl}: ${e.message}`);
}

if (pageUrl) {
  const u = new URL(pageUrl, origin);
  if (u.host !== host) hit("url.host", `${u.href} is not on ${host}`);
  else if (!u.pathname.startsWith(scope)) hit("url.scope", `${u.pathname} is outside the key file's folder ${scope}`);
  const q = new URLSearchParams({ url: u.href, key });
  if (keyLocation) q.set("keyLocation", fileUrl);
  info("submit", `GET https://api.indexnow.org/indexnow?${q}`);
  info("submit.note", "a 200 or 202 response only means the URL was received; it does not mean it will be indexed");
}

console.log(`indexnow-check: ${hits} HIT, ${notes} NOTE`);
process.exit(hits ? 1 : 0);

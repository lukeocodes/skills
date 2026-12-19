#!/usr/bin/env node
// Refresh references/claudisms.md from https://claudisms.ai/claudisms.md (CC0 1.0).
// Usage: node fetch-claudisms.mjs
// Keeps the existing copy if the download fails or does not look like the list.
//
// Exit codes: 0 updated, 1 download looks wrong (old copy kept), 2 usage error,
// 3 download failed (old copy kept), 4 limitation (no network, read-only
// references folder, Node too old).
// Set CLAUDISMS_URL to fetch from another http(s) URL.
// Node 18+, no dependencies.

import { readFileSync, writeFileSync, renameSync, unlinkSync, accessSync, constants } from 'node:fs';
import { lookup } from 'node:dns/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(DIR, 'references', 'claudisms.md');
const URL_ = process.env.CLAUDISMS_URL || 'https://claudisms.ai/claudisms.md';
const PLATFORM = { darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[process.platform] || process.platform;

function err(s) { process.stderr.write(s + '\n'); }

async function preflight() {
  const problems = [];
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18 || typeof fetch !== 'function') {
    problems.push(`LIMITATION: Node ${process.versions.node} has no built-in fetch, on ${PLATFORM} (this script downloads the list with it). Install Node 18 or newer from https://nodejs.org and re-run.`);
  }
  let host = '';
  try {
    const u = new URL(URL_);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('not http(s)');
    host = u.hostname;
  } catch (e) {
    err(`usage: CLAUDISMS_URL must be an http(s) URL, got ${URL_}`);
    return 2;
  }
  try {
    await lookup(host);
  } catch (e) {
    problems.push(`LIMITATION: cannot resolve ${host}, on ${PLATFORM} (the script needs network access to download the list). Run it where the network is reachable; ${OUT} is unchanged and the validator keeps using it.`);
  }
  try {
    accessSync(path.dirname(OUT), constants.W_OK);
  } catch (e) {
    problems.push(`LIMITATION: ${path.dirname(OUT)} is not writable, on ${PLATFORM} (the refreshed list is written there). Run from a writable copy of the skill.`);
  }
  if (problems.length) { problems.forEach(err); return 4; }
  return 0;
}

const countEntries = (s) => s.split(/\r?\n/).filter((l) => l.startsWith('- **')).length;

async function main() {
  if (process.argv.length > 2) { err('usage: node fetch-claudisms.mjs'); return 2; }
  const pre = await preflight();
  if (pre) return pre;

  let text;
  try {
    const res = await fetch(URL_, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    text = await res.text();
  } catch (e) {
    err(`download failed (${e && e.message ? e.message : e}); kept ${OUT}`);
    return 3;
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const newEntries = countEntries(text);
  let oldEntries = 0;
  try { oldEntries = countEntries(readFileSync(OUT, 'utf8')); } catch (e) { oldEntries = 0; }

  const lines = text.split(/\r?\n/);
  let problem = '';
  if (!/^# Claudisms/.test(lines[0] || '')) problem = "first line is not '# Claudisms'";
  if (!lines.some((l) => /^## Confirmed Claudisms/.test(l))) problem = "no '## Confirmed Claudisms' section";
  if (/<html/i.test(text)) problem = 'got HTML, not Markdown';
  if (newEntries < 50) problem = `only ${newEntries} entries`;
  // A list that shrinks by more than a fifth is more likely a broken page than a real edit.
  if (newEntries * 5 < oldEntries * 4) problem = `entries dropped from ${oldEntries} to ${newEntries}`;

  if (problem) {
    err(`download looks wrong (${problem}); kept ${OUT}`);
    return 1;
  }

  const date = new Date().toISOString().slice(0, 10);
  const header = '<!--\n'
    + `Source: ${URL_} (https://claudisms.ai/)\n`
    + 'Licence: CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/\n'
    + `Fetched: ${date} by scripts/fetch-claudisms.mjs. Do not edit by hand; re-run the script.\n`
    + '-->\n\n';
  const body = text.replace(/\r\n/g, '\n');
  const tmp = OUT + '.new';
  try {
    writeFileSync(tmp, header + body, 'utf8');
    renameSync(tmp, OUT);
  } catch (e) {
    try { unlinkSync(tmp); } catch (e2) { /* nothing to clean */ }
    err(`could not write ${OUT} (${e.message}); old copy kept`);
    return 3;
  }
  process.stdout.write(`updated ${OUT} (${oldEntries} -> ${newEntries} entries)\n`);
  return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => {
  err(`error: ${e && e.message ? e.message : e}`);
  process.exitCode = 3;
});

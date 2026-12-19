#!/usr/bin/env node
// watch-pr.mjs: watch one or more GitHub PRs (any repo or org, stacks, merge queue, CI).
// Needs: Node 18+, an authenticated gh CLI on PATH. No dependencies.
// Prints one stdout line per change worth knowing about; exits when every PR
// is done or something needs action. Errors go to stdout too, so a watcher
// never fails silently.
//
// Usage: node watch-pr.mjs [-i SECONDS] [--until merged|ci] [--ignore-check REGEX] PR [PR...]
//   PR: number (current repo), URL, or OWNER/REPO#N
//   --until merged (default): exit when all PRs merged/closed, or any PR
//       drops out of the merge queue, fails CI, hits a conflict, or closes.
//   --until ci: exit when every PR's head CI has finished (pass or fail).
//   --ignore-check REGEX: failed check names matching this never count as
//       a CI failure (a known non-required check that is red).
// Exit codes: 0 all merged / CI green, 1 needs action, 2 usage error,
//   3 API error, 4 this environment cannot run it (LIMITATION lines).
// WATCH_PR_GH=<path> overrides the gh binary (a .mjs/.js path runs under node); for tests.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const USAGE = `Usage: node watch-pr.mjs [-i SECONDS] [--until merged|ci] [--ignore-check REGEX] PR [PR...]
  PR: number (current repo), URL, or OWNER/REPO#N
  --until merged (default): exit when all PRs merged/closed, or any PR
      drops out of the merge queue, fails CI, hits a conflict, or closes.
  --until ci: exit when every PR's head CI has finished (pass or fail).
  --ignore-check REGEX: failed check names matching this never count as
      a CI failure (a known non-required check that is red).
Exit codes: 0 all merged / CI green, 1 needs action, 2 usage error,
  3 API error, 4 this environment cannot run it.
`;

const QUERY = `query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){
  state isDraft isInMergeQueue mergeStateStatus baseRefName headRefOid
  mergeQueueEntry{state position headCommit{statusCheckRollup{state
    contexts(first:100){nodes{...on CheckRun{name conclusion}...on StatusContext{context state}}}}}}
  commits(last:1){nodes{commit{statusCheckRollup{state
    contexts(first:100){nodes{...on CheckRun{name conclusion}...on StatusContext{context state}}}}}}}}}}`;

const FAILED = ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'];
const SEP = '\u001f';

class Exit extends Error {
  constructor(code) { super(`exit ${code}`); this.code = code; }
}

const stamp = () => new Date().toISOString().slice(11, 19) + 'Z';
const say = (msg) => { process.stdout.write(`${stamp()} ${String(msg).replace(/\r?\n/g, ' ')}\n`); };
const sleep = (s) => new Promise((res) => setTimeout(res, s * 1000));

// ---------- argument parsing ----------

function usageError(msg) { say(`ERROR ${msg}`); throw new Exit(2); }

function parseArgs(argv) {
  const opts = { interval: 30, until: 'merged', ignore: null, prs: [] };
  for (let k = 0; k < argv.length; k++) {
    const a = argv[k];
    const val = () => { if (k + 1 >= argv.length) usageError(`${a} needs a value`); return argv[++k]; };
    if (a === '-i') {
      const v = val();
      if (!/^\d+(\.\d+)?$/.test(v)) usageError(`-i must be a number of seconds, got ${v}`);
      opts.interval = Number(v);
    } else if (a === '--until') opts.until = val();
    else if (a === '--ignore-check') {
      const v = val();
      try { opts.ignore = v === '' ? null : new RegExp(v); } catch (e) { usageError(`--ignore-check is not a valid regex: ${e.message}`); }
    } else if (a === '-h' || a === '--help') { process.stdout.write(USAGE); throw new Exit(0); }
    else opts.prs.push(a);
  }
  if (opts.prs.length === 0) usageError('no PR given');
  if (opts.until !== 'merged' && opts.until !== 'ci') usageError('--until must be merged or ci');
  return opts;
}

// ---------- gh discovery and calls ----------

function findOnPath(name) {
  const dirs = (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32'
    ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : [''];
  for (const d of dirs) {
    for (const ext of exts) {
      const p = path.join(d, name + ext);
      try {
        if (!fs.statSync(p).isFile()) continue;
        if (process.platform !== 'win32') fs.accessSync(p, fs.constants.X_OK);
        return p;
      } catch { /* not here */ }
    }
  }
  return null;
}

let GH = null; // { cmd, pre: [] }

function resolveGh() {
  const override = process.env.WATCH_PR_GH;
  if (override) {
    if (/\.(mjs|cjs|js)$/i.test(override)) return { cmd: process.execPath, pre: [override] };
    return { cmd: override, pre: [] };
  }
  const p = findOnPath('gh');
  return p ? { cmd: p, pre: [] } : null;
}

function gh(args) {
  const r = spawnSync(GH.cmd, [...GH.pre, ...args], {
    encoding: 'utf8', shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) return { ok: false, stdout: '', out: `${r.error.code || ''} ${r.error.message}`.trim() };
  const stdout = r.stdout || '';
  return { ok: r.status === 0, stdout, out: (stdout + (r.stderr || '')).trim() };
}

// ---------- preflight ----------

function canReach(host, port, ms) {
  return new Promise((res) => {
    const s = net.connect({ host, port });
    const done = (ok) => { s.destroy(); res(ok); };
    s.setTimeout(ms, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

async function preflight() {
  const on = `on ${process.platform}`;
  const problems = [];
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    problems.push(`LIMITATION: Node ${process.versions.node} is too old, ${on} (the watcher needs Node 18+ built-ins). Install Node 18 or later and run it again.`);
  }
  GH = resolveGh();
  if (!GH) {
    const hint = process.platform === 'win32' ? 'winget install GitHub.cli'
      : process.platform === 'darwin' ? 'brew install gh' : 'see https://github.com/cli/cli#installation';
    problems.push(`LIMITATION: gh is not on PATH, ${on} (every PR lookup goes through gh). Install the GitHub CLI (${hint}) and run it again.`);
  } else if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(GH.cmd)) {
    problems.push(`LIMITATION: gh resolves to a batch shim (${GH.cmd}), ${on} (Node cannot run .cmd or .bat files without a shell). Put the real gh.exe first on PATH, or set WATCH_PR_GH to its full path.`);
    GH = null;
  }
  const proxied = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy'].some((k) => process.env[k]);
  if (!proxied && !(await canReach('api.github.com', 443, 5000))) {
    problems.push(`LIMITATION: cannot reach api.github.com:443, ${on} (the watcher polls GitHub's API). Run it where the network is available.`);
  }
  if (GH) {
    const a = gh(['auth', 'status']);
    if (!a.ok) {
      problems.push(`LIMITATION: gh is not authenticated, ${on} (the GraphQL API needs a token). Run gh auth login, then run it again. gh said: ${a.out.slice(0, 200)}`);
    }
  }
  if (problems.length) {
    for (const p of problems) say(p);
    throw new Exit(4);
  }
}

// ---------- PR resolution ----------

function resolvePr(p) {
  let m = /^([^/#]+)\/([^/#]+)#([0-9]+)$/.exec(p);
  if (m) return { o: m[1], r: m[2], n: m[3] };
  const res = gh(['pr', 'view', p, '--json', 'url']);
  let url = res.out;
  if (res.ok) {
    try { url = String(JSON.parse(res.stdout).url ?? ''); } catch { url = res.out; }
  } else {
    say(`ERROR cannot resolve PR ${p}: ${res.out}`); throw new Exit(3);
  }
  m = /github\.com\/([^/]+)\/([^/]+)\/pull\/([0-9]+)/.exec(url);
  if (!m) { say(`ERROR unexpected PR url: ${url}`); throw new Exit(3); }
  return { o: m[1], r: m[2], n: m[3] };
}

// ---------- GraphQL response to fields (same 12 fields as the bash/jq version) ----------

const alt = (v, d) => (v === null || v === undefined || v === false ? d : v);
const str = (v) => (v === null || v === undefined ? 'null' : String(v));

function failed(rollup) {
  const nodes = rollup?.contexts?.nodes;
  if (!Array.isArray(nodes)) return '';
  return nodes
    .filter((c) => c && FAILED.includes(alt(c.conclusion, c.state)))
    .map((c) => str(alt(c.name, c.context)))
    .join(',');
}

function fields(json) {
  const p = json?.data?.repository?.pullRequest;
  if (!p || typeof p !== 'object') return null;
  const mq = p.mergeQueueEntry;
  const head = p.commits?.nodes?.[0]?.commit?.statusCheckRollup;
  const qroll = mq?.headCommit?.statusCheckRollup;
  return [
    str(p.state), str(p.isDraft), str(p.isInMergeQueue),
    str(alt(mq?.state, '-')), str(alt(mq?.position, '-')),
    str(p.mergeStateStatus), str(p.baseRefName),
    typeof p.headRefOid === 'string' ? p.headRefOid.slice(0, 10) : 'null',
    str(alt(head?.state, 'NONE')), head ? failed(head) : '',
    str(alt(qroll?.state, '-')), qroll ? failed(qroll) : '',
  ];
}

// ---------- the watch loop ----------

async function watch(opts, keys) {
  const st8 = keys.map(() => ({ last: null, seenq: false, fin: false, gone: 0, qfails: '' }));
  let nfin = 0, errs = 0, first = true;
  for (;;) {
    let allDone = true, action = false;
    for (let i = 0; i < keys.length; i++) {
      const { o, r, n } = keys[i];
      const id = `${o}/${r}#${n}`;
      const s = st8[i];
      if (s.fin) continue;
      const res = gh(['api', 'graphql', '-f', `query=${QUERY}`, '-f', `o=${o}`, '-f', `r=${r}`, '-F', `n=${n}`]);
      let f = null;
      if (res.ok && res.stdout.trim()) {
        try { f = fields(JSON.parse(res.stdout)); } catch { f = null; }
      }
      if (!f) {
        errs++;
        say(`ERROR [${id}] api failed (${errs}/3): ${res.out.slice(0, 300)}`);
        if (first || errs >= 3) throw new Exit(3);
        allDone = false;
        continue;
      }
      errs = 0;
      let [stt, draft, inq, qst, qpos, mss, base, sha, ci, cifail, qci, qfail] = f;
      const sig = f.join(SEP);
      if (s.last !== sig) {
        say(`[${id}] state=${stt} draft=${draft} queue=${inq}/${qst}/pos${qpos} merge=${mss} base=${base} head=${sha} ci=${ci}${cifail ? ` failed:${cifail}` : ''} queueci=${qci}${qfail ? ` failed:${qfail}` : ''}`);
        s.last = sig;
      }
      if (inq === 'true') { s.seenq = true; s.gone = 0; }
      if (qfail) s.qfails = qfail;
      if (stt === 'MERGED') { say(`MERGED [${id}]`); s.fin = true; nfin++; continue; }
      if (stt === 'CLOSED') { say(`ACTION [${id}] closed without merging`); s.fin = true; nfin++; action = true; continue; }
      allDone = false;
      // Merging briefly reads as out-of-queue but still OPEN, so need two polls in a row.
      if (s.seenq && inq === 'false') {
        s.gone++;
        if (s.gone >= 2) {
          say(`ACTION [${id}] dropped out of the merge queue${s.qfails ? ` (queue checks failed: ${s.qfails})` : ''}`);
          action = true;
        }
      }
      if (mss === 'DIRTY') { say(`ACTION [${id}] merge conflict with ${base}`); action = true; }
      if (opts.ignore && cifail) {
        cifail = cifail.split(',').filter((c) => !opts.ignore.test(c)).join(',');
      }
      if (inq === 'false' && cifail) { say(`ACTION [${id}] CI failed on ${sha}: ${cifail}`); action = true; }
      if (opts.until === 'ci' && ci.includes('SUCCESS')) { say(`CI_PASSED [${id}]`); s.fin = true; nfin++; }
    }
    first = false;
    if (action) throw new Exit(1);
    if (allDone || nfin === keys.length) { say('DONE all PRs finished'); throw new Exit(0); }
    await sleep(opts.interval);
  }
}

// ---------- main ----------

function died(detail, code) {
  try { fs.writeSync(1, `${stamp()} ERROR watcher died unexpectedly (rc=${code}${detail ? `: ${String(detail).replace(/\r?\n/g, ' ').slice(0, 300)}` : ''}); re-arm it\n`); } catch { /* stdout gone */ }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await preflight();
  const keys = opts.prs.map(resolvePr);
  await watch(opts, keys);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const signals = process.platform === 'win32' ? ['SIGINT', 'SIGTERM', 'SIGBREAK'] : ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const nums = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15, SIGBREAK: 21 };
  for (const sig of signals) {
    process.on(sig, () => { died(sig, 128 + nums[sig]); process.exit(128 + nums[sig]); });
  }
  main().then(
    () => { process.exitCode = 0; },
    (e) => {
      if (e instanceof Exit) { process.exitCode = e.code; return; }
      died(e && e.stack ? e.message : e, 3);
      process.exitCode = 3;
    },
  );
}

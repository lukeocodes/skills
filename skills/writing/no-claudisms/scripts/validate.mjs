#!/usr/bin/env node
// no-claudisms validator.
//
// Usage:
//   node validate.mjs <file>                  run every check, print line-numbered hits
//   node validate.mjs --skip a,b <file>       run every check except the named ones
//   node validate.mjs --list                  print the check names and what each one flags
//
// Exit codes: 0 clean, 1 hits found, 2 usage error, 3 runtime error,
// 4 limitation (this environment cannot run it).
//
// Skipped before checking: YAML frontmatter, fenced code, inline code, HTML
// comments, blockquotes (quoted material is someone else's words) and URLs.
// Curly quotes and apostrophes are straightened so one pattern matches both.
// Node 18+, no dependencies.

import { readFileSync, statSync, accessSync, constants } from 'node:fs';
import path from 'node:path';
import { homedir as osHomedir, tmpdir as osTmpdir } from 'node:os';
import { resolve as pathResolve, sep as pathSep } from 'node:path';
import { fileURLToPath } from 'node:url';

// A path from the command line, resolved and limited to the current folder,
// the home folder or a temp folder (the system one, or /tmp). Anything else exits 2 (usage).
function safePath(p) {
  const file = pathResolve(String(p));
  if (!(file === process.cwd() || file.startsWith(process.cwd() + pathSep) || file.startsWith(osHomedir() + pathSep) || file.startsWith(osTmpdir() + pathSep) || file.startsWith('/tmp/') || file.startsWith('/private/tmp/'))) {
    console.error(`path outside the current, home or temp folder: ${file}`);
    process.exit(2);
  }
  return file;
}


const HERE = path.dirname(fileURLToPath(import.meta.url));
const REF = path.join(HERE, '..', 'references');
const WORDS = path.join(REF, 'banned-words.tsv');
const PHRASES = path.join(REF, 'banned-phrases.tsv');
const CLAUDISMS = path.join(REF, 'claudisms.md');

// Thresholds. SKILL.md quotes these numbers; change both together.
// Kept as strings where the report prints them, so "0.30" stays "0.30".
const STACCATO_MAX_WORDS = 5; // a sentence this short or shorter counts as a fragment
const STACCATO_RUN = 3; // this many fragments in a row is a hit
const BURST_MIN_SENTENCES = 4; // paragraphs with fewer sentences are not scored
const BURST_MIN_CV = '0.25'; // sentence-length spread (stdev / mean) below this is a hit
const RANGE_MIN_SENTENCES = 10; // documents with fewer sentences skip the range check
const RANGE_SHORT = 7; // the document needs at least one sentence this short or shorter
const RANGE_LONG = 21; // and at least one this long or longer
const PARA_MIN_PARAGRAPHS = 4; // documents with fewer prose paragraphs skip the check
const PARA_MIN_CV = '0.30'; // paragraph-length spread below this is a hit
const TRIADS_PER_PARAGRAPH = 2; // this many "a, b, and c" lists in one paragraph is a hit
const HOWEVER_MAX = 1; // sentence-initial "However," allowed this many times
const OPENER_RUN = 3; // this many sentences in a row starting with the same word is a hit

const CHECKS = ['em-dash', 'banned-word', 'banned-phrase', 'claudism', 'negative-parallelism', 'ing-tail', 'however', 'staccato', 'repeated-opener', 'verdict-ending', 'triads', 'burstiness', 'sentence-range', 'paragraph-uniformity', 'hr-divider', 'title-case-heading', 'bold-lead-list', 'emoji'];
// Review checks list every occurrence for a literal-or-figurative decision. They never fail the run.
const REVIEW = ['figurative-word', 'crowned-superlative'];

const DESCRIBE = {
  'em-dash': 'em dash, spaced en dash, or spaced double hyphen used as a dash',
  'banned-word': 'single words from references/banned-words.tsv',
  'banned-phrase': 'phrases from references/banned-phrases.tsv',
  claudism: 'multi-word phrases quoted in references/claudisms.md',
  'negative-parallelism': "'not just X, but Y', 'it isn't X, it's Y', 'No X. No Y. Just Z.'",
  'ing-tail': "a sentence that ends on ', highlighting/underscoring/ensuring ...'",
  however: `more than ${HOWEVER_MAX} sentence-initial 'However,'`,
  'repeated-opener': `${OPENER_RUN}+ sentences in a row that start with the same word`,
  'figurative-word': 'review: words the claudisms list bans only in their figurative sense',
  'crowned-superlative': "review: 'the only / the whole / the entire / the single / the best / the most ...'",
  staccato: `${STACCATO_RUN}+ sentences in a row of <= ${STACCATO_MAX_WORDS} words each`,
  'verdict-ending': 'a paragraph whose last sentence comments on the paragraph (last paragraph exempt)',
  triads: `${TRIADS_PER_PARAGRAPH}+ 'a, b, and c' lists in one paragraph`,
  burstiness: `paragraph of >= ${BURST_MIN_SENTENCES} sentences with sentence-length CV < ${BURST_MIN_CV}`,
  'sentence-range': `document of >= ${RANGE_MIN_SENTENCES} sentences with no sentence <= ${RANGE_SHORT} words or none >= ${RANGE_LONG} words`,
  'paragraph-uniformity': `document of >= ${PARA_MIN_PARAGRAPHS} prose paragraphs with paragraph-length CV < ${PARA_MIN_CV}`,
  'hr-divider': 'horizontal rule used as a section divider',
  'title-case-heading': 'H2-H6 heading in Title Case',
  'bold-lead-list': "3+ list items that open with '**Term**:'",
  emoji: 'emoji anywhere in prose',
};

const PLATFORM = { darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[process.platform] || process.platform;
const USAGE = 'usage: node validate.mjs [--skip check,check] <file> | node validate.mjs --list';

let OUT = '';
function out(s) { OUT += s + '\n'; }
function err(s) { process.stderr.write(s + '\n'); }
function pad(s, n) { return s.length >= n ? s : s + ' '.repeat(n - s.length); }

// ---- preflight -------------------------------------------------------------
function preflight() {
  const problems = [];
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) problems.push(`LIMITATION: Node ${process.versions.node} is too old, on ${PLATFORM} (this script needs Node 18 or newer). Install Node 18+ from https://nodejs.org and re-run.`);
  for (const f of [WORDS, PHRASES]) {
    try { accessSync(f, constants.R_OK); } catch (e) {
      problems.push(`LIMITATION: cannot read ${f}, on ${PLATFORM} (the ${f === WORDS ? 'banned-word' : 'banned-phrase'} check reads it). Reinstall the no-claudisms skill so its references/ folder is complete.`);
    }
  }
  if (problems.length) { problems.forEach(err); die(4); }
}

// Exits go through die() so buffered output is written before Node exits.
class Exit { constructor(code) { this.code = code; } }
function die(code) { throw new Exit(code); }

function main() {
  // ---- arguments -------------------------------------------------------------
  const args = process.argv.slice(2);
  if (args[0] === '--list') {
    for (const c of CHECKS.concat(REVIEW)) out(pad(c, 22) + ' ' + DESCRIBE[c]);
    die(0);
  }
  let skip = new Set();
  if (args[0] === '--skip') {
    if (args.length < 2) { err('usage: node validate.mjs [--skip check,check] <file>'); die(2); }
    for (const c of args[1].split(',').filter(Boolean)) {
      if (!CHECKS.includes(c) && !REVIEW.includes(c)) { err(`unknown check: ${c} (see --list)`); die(2); }
      skip.add(c);
    }
    args.splice(0, 2);
  }
  function isFile(p) { try { return statSync(p).isFile(); } catch (e) { return false; } }
  if (args.length !== 1 || !isFile(args[0])) { err(USAGE); die(2); }
  const FILE = args[0];

  preflight();

  function readText(p) {
    let s = readFileSync(safePath(p), 'utf8');
    if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    const lines = s.split(/\r?\n/);
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  let source;
  try { source = readText(FILE); } catch (e) { err(`error: cannot read ${FILE}: ${e.message}`); die(3); }

  // ---- 1. strip what is not the writer's own prose ---------------------------
  // Line count is preserved so line numbers match the file.
  const PROSE = [];
  {
    let fm = false, fence = false, incomment = false;
    source.forEach((raw, idx) => {
      if (idx === 0 && /^---[ \t]*$/.test(raw)) { fm = true; PROSE.push(''); return; }
      if (fm) { if (/^(---|\.\.\.)[ \t]*$/.test(raw)) fm = false; PROSE.push(''); return; }
      if (/^[ \t]*(```|~~~)/.test(raw)) { fence = !fence; PROSE.push(''); return; }
      if (fence) { PROSE.push(''); return; }
      let line = raw;
      if (incomment) {
        const e = line.indexOf('-->');
        if (e >= 0) { line = line.slice(e + 3); incomment = false; } else { PROSE.push(''); return; }
      }
      let s;
      while ((s = line.indexOf('<!--')) >= 0) {
        const rest = line.slice(s + 4);
        const e = rest.indexOf('-->');
        if (e >= 0) line = line.slice(0, s) + rest.slice(e + 3);
        else { line = line.slice(0, s); incomment = true; }
      }
      if (/^[ \t]*>/.test(line)) { PROSE.push(''); return; }
      line = line.replace(/`[^`]*`/g, 'code')
        .replace(/\]\([^)]*\)/g, ']')
        .replace(/https?:\/\/[^ )>]+/g, 'URL')
        .replace(/[\u2019\u2018]/g, "'")
        .replace(/[\u201C\u201D]/g, '"');
      PROSE.push(line);
    });
  }

  // ---- hits ------------------------------------------------------------------
  // Each hit is the row "check\tline\tmessage". The report prints the third
  // tab-separated field, as the shell version did.
  const HITS = [];
  function hit(check, ln, msg) { HITS.push(`${check}\t${ln}\t${msg}`); }

  function cut140(s) { return Array.from(s).slice(0, 140).join(''); }

  // Every line of the prose that matches re -> one hit, labelled.
  function grepHits(re, check, label) {
    PROSE.forEach((line, i) => {
      if (re.test(line)) hit(check, i + 1, label + cut140(line.replace(/^\s+/, '')));
    });
  }

  // Word boundaries the way the patterns expect them: letters, digits and _ are
  // word characters; B_L also treats an apostrophe as part of the word.
  const B_L = "(?:^|[^\\p{L}\\p{N}_'])";
  const B_R = '(?:[^\\p{L}\\p{N}_]|$)';

  // POSIX ERE (as written in the .tsv files) -> JavaScript. Only the bracket
  // classes differ; everything else the lists use is shared syntax.
  function ere2js(p) {
    return p.replace(/\[:alnum:\]/g, '\\p{L}\\p{N}').replace(/\[:alpha:\]/g, '\\p{L}')
      .replace(/\[:upper:\]/g, '\\p{Lu}').replace(/\[:lower:\]/g, '\\p{Ll}')
      .replace(/\[:digit:\]/g, '0-9').replace(/\[:space:\]/g, '\\s');
  }
  function ci(src) { return new RegExp(src, 'iu'); }

  // em-dash
  grepHits(/\u2014| \u2013 | -- /u, 'em-dash', '');

  // banned-word / banned-phrase: one pattern per row, so each hit names its rule and its fix
  for (const [check, list] of [['banned-word', WORDS], ['banned-phrase', PHRASES]]) {
    for (const row of readText(list)) {
      if (row.startsWith('#')) continue;
      // Tabs separate the fields; empty fields between tabs collapse, as in the shell's read.
      const parts = row.split('\t').filter((x) => x !== '');
      const cat = parts[0] || '';
      const pat = parts[1] || '';
      const fix = parts.slice(2).join('\t');
      if (!pat) continue;
      let re;
      try { re = ci(`${B_L}(${ere2js(pat)})${B_R}`); } catch (e) {
        err(`error: bad pattern in ${list}: ${pat} (${e.message})`); die(3);
      }
      grepHits(re, check, `[${cat}] /${pat}/ instead: ${fix} | `);
    }
  }

  // claudism: every multi-word quoted phrase in an entry whose bold label opens with a quote
  let claudismsText = null;
  try { claudismsText = readText(CLAUDISMS); } catch (e) { claudismsText = null; }
  if (claudismsText) {
    const phrases = new Set();
    for (const row of claudismsText) {
      if (!row.startsWith('- **"')) continue;
      let label = row.replace(/^- \*\*/, '').replace(/\*\*.*/, '');
      let m;
      while ((m = /"[^"]+"/.exec(label))) {
        let q = m[0].slice(1, -1);
        label = label.slice(m.index + m[0].length);
        q = q.replace(/(\u2026|\.\.\.|[.,!?])+$/, '');
        if (/\u2026|\.\.\.|\[|:/.test(q) || /(^| )[XYZ]( |$)/.test(q) || !/ /.test(q)) continue;
        phrases.add(q);
      }
    }
    for (const phrase of phrases) {
      const esc = phrase.replace(/[\][\\.*^$+?(){}|/]/g, '\\$&');
      grepHits(ci(`${B_L}(${esc})${B_R}`), 'claudism', `"${phrase}" (see its entry in references/claudisms.md) | `);
    }
  }

  // negative-parallelism
  grepHits(ci(`${B_L}not (just|only|merely|simply) [^.;:!?]{1,80}[,;.] *(but|it'?s|it is|this is|that'?s|they'?re|we'?re)${B_R}`), 'negative-parallelism', '');
  grepHits(ci(`${B_L}(isn'?t|is not|wasn'?t|was not|aren'?t|are not|it'?s not|this is not|that'?s not) (about|just|only|merely|really about) [^.!?]{1,80}[.;,] *(it'?s|it is|this is|that'?s|they'?re|it was|but)${B_R}`), 'negative-parallelism', '');
  grepHits(ci(`(^|[.!?] +)no [^.!?]{1,40}\\. +no [^.!?]{1,40}\\. +(just|only|simply) `), 'negative-parallelism', '');
  grepHits(ci(`${B_L}not because [^.!?]{1,80}, but because${B_R}`), 'negative-parallelism', '');

  // ing-tail
  grepHits(ci(', (highlighting|underscoring|emphasi[sz]ing|showcasing|reflecting|symboli[sz]ing|cementing|solidifying|ensuring|fostering|contributing to|paving the way|signal(l)?ing|demonstrating|illustrating) [^.!?]*[.!?]'), 'ing-tail', '');

  // however
  {
    let hc = 0;
    for (const line of PROSE) hc += (line.match(/(^|[.!?] +)However,/gu) || []).length;
    if (hc > HOWEVER_MAX) grepHits(/(^|[.!?] +)However,/u, 'however', `(${hc} in file) `);
  }

  // review: figurative-word, crowned-superlative
  grepHits(ci(`${B_L}(shape[sd]?|lives|physics|engine|hold(s|ing)?|carr(y|ies|ying)|moves?|points?|pointing|surfac(e|es|ed|ing)|lands?|names|naming|quieter|louder|compound(s|ing)?|settled|turns|hands|sit(s|ting)? with|honest)${B_R}`), 'figurative-word', '');
  grepHits(ci(`${B_L}the (only|whole|entire|single|best|biggest|most [a-z]+) [a-z]+`), 'crowned-superlative', '');

  // emoji: the pictograph blocks and the common dingbats
  grepHits(/[\u{1F000}-\u{1FFFF}\u2600-\u263F\u2700-\u277F\u2B00-\u2B7F]/u, 'emoji', '');

  // ---- line-structure and paragraph checks ----------------------------------
  {
    const nwords = (s) => s.split(/[ \t]+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    const cv = (arr) => {
      const n = arr.length;
      const mean = arr.reduce((a, b) => a + b, 0) / n;
      if (mean === 0) return 0;
      const ss = arr.reduce((a, b) => a + (b - mean) ** 2, 0);
      return Math.sqrt(ss / n) / mean;
    };
    const ITEM = "\\p{L}[\\p{L}'-]*(?: [\\p{L}'-]+)?(?: [\\p{L}'-]+)?";
    const TRIAD = new RegExp(`${ITEM}, ${ITEM}, (and|or) ${ITEM}`, 'u');

    let ptext = '', pstart = 0, prevblank = false;
    const PW = [], ALLWC = [], VERD = [], BL = [];

    const flush = () => {
      if (ptext === '') return;
      let t = ptext.replace(/[Ee]\.g\./g, 'eg').replace(/[Ii]\.e\./g, 'ie').replace(/etc\./g, 'etc')
        .replace(/vs\./g, 'vs').replace(/(Mr|Mrs|Ms|Dr|St|No|Fig)\./g, 'Xx')
        .replace(/[.!?]+["')\]]*[ \t]+/g, '$&\n');
      const SEN = [], WC = [];
      for (const s of t.split('\n')) { const w = nwords(s); if (w > 0) { SEN.push(s); WC.push(w); } }
      const k = SEN.length;
      if (k === 0) { ptext = ''; return; }
      PW.push(WC.reduce((a, b) => a + b, 0));
      ALLWC.push(...WC);
      // staccato
      let run = 0, runstart = 0;
      for (let i = 0; i < k; i++) {
        if (WC[i] <= STACCATO_MAX_WORDS) { run++; if (run === 1) runstart = i; } else run = 0;
        if (run === STACCATO_RUN) hit('staccato', pstart, `${SEN[runstart]} ${SEN[runstart + 1]} ${SEN[runstart + 2]}`);
      }
      // repeated-opener
      run = 0;
      let prevw = '';
      for (let i = 0; i < k; i++) {
        const w = SEN[i].replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}'][\s\S]*$/u, '').toLowerCase();
        if (w !== '' && w === prevw) run++; else run = 1;
        prevw = w;
        if (run === OPENER_RUN) hit('repeated-opener', pstart, `${OPENER_RUN} sentences in a row start with "${w}"`);
      }
      // burstiness
      if (k >= BURST_MIN_SENTENCES) {
        const c = cv(WC);
        if (c < Number(BURST_MIN_CV)) hit('burstiness', pstart, `sentence lengths ${WC.join(',')} (CV ${c.toFixed(2)} < ${BURST_MIN_CV})`);
      }
      // verdict-ending: remember the candidate, report at the end unless it is the last paragraph
      const last = SEN[k - 1].replace(/[ \t]+$/, '');
      const l = last.toLowerCase().replace(/^[*_"'( ]+/, '');
      let verd = null;
      if (k >= 2 && (
        /^(that'?s|this is|that is|which is|and that'?s|and that is|so yes|the lesson|the takeaway|the result|the bottom line|in short|simple|period|full stop|nothing more)([^\p{L}\p{N}]|$)/u.test(l) ||
        /^it'?s (what|why|how|proof|a reminder|a lesson|the (point|lesson|difference|whole|real))([^\p{L}\p{N}]|$)/u.test(l) ||
        /(matters|is the point|is everything|changes everything|says it all|is what counts|makes all the difference|is the difference|is no accident|for a reason|and it shows)[.!]?["'*_)]*$/u.test(l) ||
        /, which (is|means|makes|tells|says|shows)[^\p{L}\p{N}]/u.test(l)))
        verd = [pstart, Array.from(last).slice(0, 140).join('')];
      VERD.push(verd);
      // triads: "a, b, and c" with up to three words per item
      let cnt = 0, rest = ptext, m;
      while ((m = posixMatch(TRIAD, rest))) { cnt++; rest = rest.slice(m.index + m.length); }
      if (cnt >= TRIADS_PER_PARAGRAPH) hit('triads', pstart, `${cnt} three-item lists in one paragraph`);
      ptext = '';
    };

    PROSE.forEach((line, idx) => {
      const NR = idx + 1;
      if (/^[ \t]*$/.test(line)) { flush(); prevblank = true; return; }
      if (/^#{1,6}[ \t]/.test(line)) {
        flush();
        if (/^#{2,6}[ \t]/.test(line)) {
          // Sentence case capitalises the first word anyway, so only words after it count.
          const h = line.replace(/^#+[ \t]+/, '');
          const HW = h.split(/[ \t]+/);
          let caps = 0, longw = 0;
          for (let i = 1; i < HW.length; i++) {
            const w = HW[i];
            if (Array.from(w).length >= 4 && /^\p{L}/u.test(w) && !/^\p{Lu}+s?$/u.test(w)) { longw++; if (/^\p{Lu}/u.test(w)) caps++; }
          }
          if (longw >= 2 && caps === longw) hit('title-case-heading', NR, h);
        }
        prevblank = false; return;
      }
      if (/^[ \t]*(-[ \t]*-[ \t]*-[- \t]*|\*[ \t]*\*[ \t]*\*[* \t]*|_[ \t]*_[ \t]*_[_ \t]*)$/.test(line)) {
        if (prevblank || NR === 1 || ptext === '') hit('hr-divider', NR, line);
        flush(); prevblank = false; return;
      }
      if (/^[ \t]*([-*+]|[0-9]+[.)])[ \t]/.test(line)) {
        flush();
        if (/^[ \t]*([-*+]|[0-9]+[.)])[ \t]+\*\*[^*]+\*\*[ \t]*[:.]/.test(line) || /^[ \t]*([-*+]|[0-9]+[.)])[ \t]+\*\*[^*]+[:.]\*\*/.test(line)) BL.push([NR, line]);
        prevblank = false; return;
      }
      if (/^[ \t]*\|/.test(line)) { flush(); prevblank = false; return; }
      if (ptext === '') { ptext = line; pstart = NR; } else ptext = ptext + ' ' + line;
      prevblank = false;
    });
    flush();
    const np = PW.length, ns = ALLWC.length;
    for (let i = 0; i < np - 1; i++) if (VERD[i]) hit('verdict-ending', VERD[i][0], VERD[i][1]);
    if (ns >= RANGE_MIN_SENTENCES) {
      const mn = Math.min(...ALLWC), mx = Math.max(...ALLWC);
      if (mn > RANGE_SHORT || mx < RANGE_LONG) hit('sentence-range', 1, `${ns} sentences, shortest ${mn} words, longest ${mx} words (need one <= ${RANGE_SHORT} and one >= ${RANGE_LONG})`);
    }
    if (np >= PARA_MIN_PARAGRAPHS) {
      const c = cv(PW);
      if (c < Number(PARA_MIN_CV)) hit('paragraph-uniformity', 1, `paragraph lengths in words ${PW.join(',')} (CV ${c.toFixed(2)} < ${PARA_MIN_CV})`);
    }
    if (BL.length >= 3) for (const [n, line] of BL) hit('bold-lead-list', n, line);
  }

  // Leftmost-longest match (POSIX semantics, as awk's match() gives), starting
  // the search at the leftmost match JavaScript finds. Returns {index, length}.
  function posixMatch(re, str) {
    const m = re.exec(str);
    if (!m) return null;
    const flags = re.flags.replace(/[gy]/g, '');
    for (let end = str.length; end > m.index + m[0].length; end--) {
      const probe = new RegExp(`(?:${re.source})(?=[\\s\\S]{${str.length - end}}$)`, flags + 'y');
      probe.lastIndex = m.index;
      if (probe.test(str)) return { index: m.index, length: end - m.index };
    }
    return { index: m.index, length: m[0].length };
  }

  // ---- report, grouped in the fixed check order -----------------------------
  const collator = new Intl.Collator('en');
  function rows(c) {
    const sel = HITS.filter((r) => r.split('\t')[0] === c);
    const key3 = (r) => r.split('\t').slice(2).join('\t');
    sel.sort((a, b) => (Number(a.split('\t')[1]) - Number(b.split('\t')[1])) ||
      collator.compare(key3(a), key3(b)) || (key3(a) < key3(b) ? -1 : key3(a) > key3(b) ? 1 : 0));
    return sel.filter((r, i) => i === 0 || r !== sel[i - 1]);
  }
  function printRows(rs) { for (const r of rs) { const f = r.split('\t'); out(`  L${f[1]}: ${f[2]}`); } }

  let total = 0, failed = 0;
  const counts = {};
  for (const c of CHECKS) {
    if (skip.has(c)) continue;
    const rs = rows(c);
    counts[c] = rs.length;
    if (rs.length > 0) { out(`== ${c} (${rs.length}) ==`); printRows(rs); total += rs.length; failed++; }
  }
  for (const c of REVIEW) {
    if (skip.has(c)) continue;
    const rs = rows(c);
    if (rs.length > 0) { out(`== review: ${c} (${rs.length}, does not fail the run) ==`); printRows(rs); }
  }
  out('');
  out('SUMMARY');
  for (const c of CHECKS) {
    if (skip.has(c)) { out(`  ${pad(c, 22)} skipped`); continue; }
    out(`  ${pad(c, 22)} ${counts[c]}`);
  }
  if (total > 0) { out(`RESULT: ${total} hit(s) across ${failed} check(s)`); die(1); }
  out('RESULT: clean');
  die(0);
}

try {
  main();
} catch (e) {
  if (e instanceof Exit) process.exitCode = e.code;
  else { err(`error: ${e && e.message ? e.message : e}`); process.exitCode = 3; }
}
process.stdout.write(OUT);

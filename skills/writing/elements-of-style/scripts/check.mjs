#!/usr/bin/env node
// check.mjs: flag the mechanically detectable rules of Strunk's 1918
// "The Elements of Style" in a prose or Markdown file.
//
// Usage: node check.mjs [--strict] <file>
//   --strict   also flag rules from the 1918 text that modern usage has
//              dropped (split infinitive, shall/will, to-day, and so on).
//
// Output, one hit per line:
//   <file>:<line> [<rule>] <LEVEL>: <message> :: "<matched text>"
// LEVEL is FIX (almost always a violation) or REVIEW (often a violation,
// confirm by reading the sentence). <line> is the first line of the
// paragraph the hit is in. A final summary line gives the counts.
//
// Exit status: 0 no FIX hits, 1 at least one FIX hit, 2 usage error,
// 3 runtime error, 4 limitation (this environment cannot run it).
//
// Fenced code blocks, inline code, URLs, YAML front matter, headings,
// tables and HTML comments are ignored.
// Node 18+, no dependencies. Patterns are ASCII, as in the C-locale original.

import { readFileSync, statSync } from 'node:fs';
import { homedir as osHomedir, tmpdir as osTmpdir } from 'node:os';
import { resolve as pathResolve, sep as pathSep } from 'node:path';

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


const PLATFORM = { darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[process.platform] || process.platform;
let OUT = '';
const out = (s) => { OUT += s + '\n'; };
const err = (s) => process.stderr.write(s + '\n');
class Exit { constructor(code) { this.code = code; } }
const die = (code) => { throw new Exit(code); };

function preflight() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    err(`LIMITATION: Node ${process.versions.node} is too old, on ${PLATFORM} (this script needs Node 18 or newer). Install Node 18+ from https://nodejs.org and re-run.`);
    die(4);
  }
}

// Leftmost-longest match, as grep -o reports it (POSIX), starting from the
// leftmost match JavaScript finds. Returns the matched text or null.
function posixFirst(re, str) {
  const m = re.exec(str);
  if (!m) return null;
  const flags = re.flags.replace(/[gy]/g, '');
  for (let end = str.length; end > m.index + m[0].length; end--) {
    const probe = new RegExp(`(?:${re.source})(?=[\\s\\S]{${str.length - end}}$)`, flags + 'y');
    probe.lastIndex = m.index;
    if (probe.test(str)) return str.slice(m.index, end);
  }
  return m[0];
}

// One prose paragraph per entry: [startline, text]. List items are their own paragraphs.
function paragraphs(lines) {
  const paras = [];
  let infence = false, infm = false, incomment = false, start = 0, buf = '';
  const flush = () => { if (buf !== '') paras.push([start, buf]); buf = ''; start = 0; };
  lines.forEach((raw, idx) => {
    const NR = idx + 1;
    let l = raw;
    if (NR === 1 && /^---[ \t]*$/.test(l)) { infm = true; return; }
    if (infm) { if (/^---[ \t]*$/.test(l)) infm = false; return; }
    if (/^[ \t]*(```|~~~)/.test(l)) { flush(); infence = !infence; return; }
    if (infence) return;
    if (l.includes('<!--')) incomment = true;
    if (incomment) { if (l.includes('-->')) incomment = false; flush(); return; }
    if (/^[ \t]*$/.test(l)) { flush(); return; }
    if (/^[ \t]*#/.test(l)) { flush(); return; }
    if (/^[ \t]*\|/.test(l)) { flush(); return; }
    if (/^[ \t]*([-*+]|[0-9]+[.)])[ \t]/.test(l)) { flush(); l = l.replace(/^[ \t]*([-*+]|[0-9]+[.)])[ \t]+/, ''); }
    let line = l.replace(/^[ \t]*>[ \t]?/, '')
      .replace(/`[^`]*`/g, 'CODE')
      .replace(/https?:\/\/[^ )>]*/g, 'URL')
      .replace(/\]\([^)]*\)/g, ']')
      .replace(/[*_]+/g, '')
      .replace(/[ \t]+/g, ' ');
    if (buf === '') { start = NR; buf = line; } else buf = buf + ' ' + line;
  });
  flush();
  return paras;
}

// Sentence start: paragraph start or after terminal punctuation.
const SS = `(\\t|[.!?]["')]* +)`;

// [id, level, pattern, message, strictOnly]
const RULES = [
  // ---- II. Elementary rules of usage
  ['R1', 'REVIEW', String.raw`\b[A-Z][a-z]+s' `, "singular possessive takes 's even after s (Charles's, Burns's); plural possessives are fine"],
  ['R2', 'REVIEW', String.raw`\b[A-Za-z-]+, [A-Za-z-]+( [A-Za-z-]+)? (and|or) [A-Za-z-]+`, 'series of three or more: put a comma after each term except the last (red, white, and blue)'],
  ['R5', 'FIX', String.raw`, (therefore|thus|accordingly|consequently|hence|besides|otherwise|nevertheless) [a-z]`, 'independent clauses joined by an adverb need a semicolon (or two sentences), not a comma'],
  ['R5', 'REVIEW', String.raw`, (it|this|that|they|he|she|we|I) (is|are|was|were|has|have|will|can|does|did) [^,.;]{3,}\.`, 'possible comma splice: two complete clauses joined by a comma; use a semicolon, a period, or a conjunction'],
  ['R6', 'REVIEW', String.raw`[a-z]\. (Which|Who|Whom|Whose|Coming|Being|Having|A man who|One who) [^.!?]*[.!?]`, 'possible sentence broken in two: a fragment that belongs to the previous sentence'],
  ['R7', 'REVIEW', `${SS}` + String.raw`(Being|Having|On [a-z]+ing|After [a-z]+ing|Upon [a-z]+ing|When [a-z]+ing|While [a-z]+ing|[A-Z][a-z]+ing)( [^,]{0,60})?, (it|there|the|this|that|a|an) `, 'opening participial phrase must refer to the subject that follows; check who is doing the -ing'],

  // ---- III. Elementary principles of composition
  ['R10', 'REVIEW', String.raw`\b(is|are|was|were|be|been|being) [a-z]+(ed|en) by\b`, 'passive with an agent: prefer the active voice unless the receiver of the action is the topic'],
  ['R10', 'FIX', String.raw`\b(was|were|is|are|be|been) [a-z]+ed to (be|have been) [a-z]+ed\b`, 'one passive depending on another; recast (It has been proved that he was seen...)'],
  ['R10', 'FIX', String.raw`\b(a|an|the) (survey|mobilization|mobilisation|confirmation|examination|analysis|review|investigation|decision|selection|determination|evaluation|assessment|installation|configuration) of [^.]{1,60} (was|were|is|are|can be|cannot be|will be) (made|effected|obtained|carried out|performed|done|conducted|undertaken)\b`, 'the action is buried in a noun; make it the verb (This region was surveyed)'],
  ['R10', 'REVIEW', `${SS}` + String.raw`(There|It) (is|are|was|were) [^.]{0,40}(that|who|which) `, "perfunctory 'there is / it was ... that' opening; replace with a subject and an active verb"],
  ['R10', 'REVIEW', String.raw`\bcould be (heard|seen|felt|noticed)\b`, "perfunctory 'could be heard/seen'; give the thing its own active verb"],
  ['R11', 'REVIEW', String.raw`\bnot (very|often|much|many|important|honest|able|possible|certain|sure|clear)\b|\bdid not (remember|pay any attention|have much|think)\b`, 'statement in negative form; say what is, not what is not (forgot, ignored, distrusted)'],
  ['R13', 'FIX', String.raw`\bthe question as to whether\b|\bas to whether\b`, "needless words: use 'whether'"],
  ['R13', 'FIX', String.raw`\bthere is no doubt but that\b|\bno doubt but that\b`, "needless words: use 'no doubt' or 'doubtless'"],
  ['R13', 'FIX', String.raw`\bused for [a-z]+ purposes\b`, "needless words: drop 'purposes'"],
  ['R13', 'FIX', String.raw`\b(he|she|it) is a (man|woman|person|thing|tool|product|country|city|company) (who|which|that)\b`, "needless words: 'he is a man who' becomes 'he'"],
  ['R13', 'FIX', String.raw`\bin an? [a-z]+ (manner|fashion|way)\b`, 'needless words: use the adverb (hastily, not in a hasty manner)'],
  ['R13', 'FIX', String.raw`\bthis is an? [a-z]+ (which|that)\b`, "needless words: 'this is a subject which' becomes 'this subject'"],
  ['R13', 'FIX', String.raw`\b(the fact that|owing to the fact|in spite of the fact|despite the fact|due to the fact|call your attention to the fact|aware of the fact|unaware of the fact)\b`, "revise 'the fact that' out of the sentence (since, though, remind you, his failure)"],
  ['R13', 'REVIEW', String.raw`[a-z]+, (who|which) (is|are|was|were) `, "'who is / which was' is often superfluous (His brother, a member of the firm)"],
  ['R13', 'REVIEW', String.raw`\b(is|was) a [a-z]+ one\b`, "needless words: 'His story is a strange one' becomes 'His story is strange'"],

  // ---- V. Words and expressions commonly misused
  ['V', 'FIX', String.raw`\balright\b`, "write 'all right', two words; better avoided outside 'Agreed' or 'Go ahead'"],
  ['V', 'FIX', String.raw`\bas (good|bad|much|many|fast|large|big|well) or (better|worse|more|faster|larger|bigger) than\b`, "rearrange: 'as good as his, or better'"],
  ['V', 'FIX', String.raw`\b(no doubt|help|doubt) but\b`, "'but' is unnecessary after doubt and help"],
  ['V', 'REVIEW', String.raw`\. But [^.]*\bbut\b|\bbut [^.]*\. But\b`, "one 'but' following another: a reservation to a reservation; rearrange"],
  ['V', 'REVIEW', String.raw`\bcertainly\b`, "'certainly' used as a general intensifier is a mannerism"],
  ['V', 'FIX', String.raw`\bof an? [a-z]+ (character|nature)\b`, "redundant: 'acts of a hostile character' becomes 'hostile acts'"],
  ['V', 'REVIEW', String.raw`\bclaim(s|ed)? that\b`, "'claim' means lay claim to; not a substitute for declare, maintain, or charge"],
  ['V', 'REVIEW', String.raw`\bclever\b`, "overused; keep 'clever' for ingenuity in small matters"],
  ['V', 'REVIEW', String.raw`\bconsider(s|ed)? [a-z]+ as (a|an|the)?\b`, "'consider' meaning 'believe to be' takes no 'as'"],
  ['V', 'FIX', String.raw`\bdata (is|was|has|shows|suggests)\b`, "'data' is plural: 'these data were'"],
  ['V', 'REVIEW', String.raw`\bdependable\b`, 'needless substitute for reliable or trustworthy'],
  ['V', 'FIX', String.raw`\bdifferent than\b`, "use 'different from', 'other than', or 'unlike'"],
  ['V', 'REVIEW', String.raw`, due to\b|` + `${SS}` + String.raw`Due to\b`, "'due to' used adverbially; use 'because of', 'owing to', or 'through'"],
  ['V', 'FIX', String.raw`\b(he|she|it) don't\b`, "'don't' is 'do not'; with he, she, it use 'doesn't'"],
  ['V', 'FIX', String.raw`\bsuch as [^.;]*,? etc\b|\bfor example[^.;]*,? etc\b|\be\.g\.[^.;]*,? etc\b`, "'etc.' is incorrect after 'such as' or 'for example'"],
  ['V', 'REVIEW', String.raw`\b(factor|factors)\b`, "hackneyed: replace the 'factor' expression with something direct"],
  ['V', 'REVIEW', String.raw`\b(feature|features|featured|featuring)\b`, 'hackneyed: usually adds nothing; say what the thing is or does'],
  ['V', 'REVIEW', String.raw`\bhave got\b`, "'have got' for 'have' is colloquial"],
  ['V', 'FIX', `${SS}However, `, "'However' meaning 'nevertheless' should not open the sentence; move it inside"],
  ['V', 'FIX', String.raw`\b(an interesting|it is interesting to|it's interesting to|interestingly)\b`, 'do not announce that something is interesting; make it so'],
  ['V', 'REVIEW', String.raw`\b(kind of|sort of) [a-z]+(ly|ed|ing)?\b`, "'kind of / sort of' only in the literal sense (a kind of resin), not for 'rather'"],
  ['V', 'REVIEW', String.raw`\bless [a-z]+s\b`, "'less' is for quantity, 'fewer' for number"],
  ['V', 'FIX', String.raw`\blike (I|he|she|we|they|you) (did|do|does|said|say|thought|think|was|were|am|is|are)\b`, "'like' governs nouns; before a clause use 'as'"],
  ['V', 'FIX', String.raw`\balong (these|the same|those|the) lines?\b`, "'along these lines' is overworked; say the thing directly"],
  ['V', 'FIX', String.raw`\bliterally\b|\bliteral (flood|storm|ton|mountain|army)\b`, "'literally' used for exaggeration; drop it"],
  ['V', 'FIX', String.raw`\b(lose|lost|win|won|try|tried|sign|signed|register|registered) (out|up)\b`, "'lose out', 'try out', 'sign up' are weaker than the plain verb"],
  ['V', 'FIX', String.raw`\bmost (everybody|everyone|everything|all|anybody|anyone)\b`, "'most' is not 'almost'"],
  ['V', 'FIX', String.raw`\b(oftentimes|ofttimes)\b`, "archaic; write 'often'"],
  ['V', 'REVIEW', `${SS}` + String.raw`One of the most\b`, 'threadbare opening formula'],
  ['V', 'FIX', String.raw`\bone of the [a-z]+ [a-z]+ (that|who|which) (has|is|was)\b`, "after 'one of the ... that', the verb is plural (that have attacked this problem)"],
  ['V', 'REVIEW', String.raw`\b(another|this|that|the next) phase of\b`, "'phase' means a stage of development, not an aspect or topic"],
  ['V', 'FIX', String.raw`\b(possess|possesses|possessed|possessor)\b`, "use 'have' or 'own'"],
  ['V', 'FIX', String.raw`\brespective(ly)?\b`, "'respective/respectively' can usually be dropped"],
  ['V', 'REVIEW', String.raw`\bso (good|bad|warm|cold|delightful|great|nice|much|many|easy|hard|important|cool|fast|slow|simple)\b`, "'so' as an intensifier; drop it or use a stronger word"],
  ['V', 'REVIEW', String.raw`\b(stated|states) that\b`, "'state' means express fully; not a substitute for 'say'"],
  ['V', 'FIX', String.raw`\bstudent body\b`, "write 'students'"],
  ['V', 'REVIEW', String.raw`\b[a-z]+ system of [a-z]+\b|\bthe [a-z]+ system\b`, "'system' is often used without need (government by commission, dormitories)"],
  ['V', 'FIX', String.raw`\bthank(ing)? you in advance\b`, "write 'Will you please' and acknowledge later"],
  ['V', 'REVIEW', String.raw`\bvery\b`, "use 'very' sparingly; prefer a word strong in itself"],
  ['V', 'FIX', String.raw`\bviewpoint\b`, "write 'point of view', and only for a point of view, not an opinion"],
  ['V', 'REVIEW', String.raw`, while\b`, "'while' as a substitute for 'and' or 'but'; use a semicolon, or 'while' only in the sense of 'during the time that'"],
  ['V', 'FIX', String.raw`\bwhom (he|she|they|we|I|you) (said|thought|believed|felt|knew|assumed)\b`, "'whom' is the subject of the next verb here; use 'who'"],
  ['V', 'FIX', String.raw`\bworth ?while (story|book|project|idea|thing|cause|effort)\b|\b(not|isn't|aren't) worth ?while\b`, "'worth while' is vague approval; say what it is worth (worth reading)"],
  ['VI', 'FIX', String.raw`\b(tho|thru|altho)\b`, 'unaccepted simplified spelling; write though, through, although'],

  // ---- --strict: 1918 usage that modern style has dropped
  ['V-1918', 'REVIEW', String.raw`\bto (really|actually|fully|simply|quickly|easily|diligently|carefully|clearly|better|further|boldly|always|never) [a-z]+\b`, "split infinitive (1918: 'in disfavor'; modern usage accepts it)", true],
  ['V-1918', 'REVIEW', String.raw`\b(I|we) will\b`, "1918: plain future in the first person takes 'shall'; 'will' expresses determination", true],
  ['V-1918', 'REVIEW', String.raw`\b(I|we) would (not )?have\b`, "1918: first-person conditional takes 'should'", true],
  ['V-1918', 'REVIEW', String.raw`\b(today|tonight|tomorrow)\b`, '1918 spelling: to-day, to-night, to-morrow', true],
  ['V-1918', 'REVIEW', String.raw`\b(anyone|everyone|someone)\b`, '1918 spelling: any one, every one, some one', true],
  ['V-1918', 'REVIEW', String.raw`\b(everybody|everyone|each one|anybody|anyone|somebody|someone) [^.]{0,30}\b(they|their|them)\b`, "1918: singular antecedent takes a singular pronoun (modern usage accepts singular 'they')", true],
  ['V-1918', 'REVIEW', String.raw`\bcan I\b|\bcan we\b|\byou can (go|leave|take|use)\b`, "1918: 'can' means 'is able'; for permission use 'may'", true],
];

function main() {
  const args = process.argv.slice(2);
  let strict = false;
  if (args[0] === '--strict') { strict = true; args.shift(); }
  const file = args[0] || '';
  let isFile = false;
  try { isFile = file !== '' && statSync(file).isFile(); } catch (e) { isFile = false; }
  if (!isFile) { err('usage: node check.mjs [--strict] <file>'); die(2); }
  preflight();

  let text;
  try { text = readFileSync(safePath(file), 'utf8'); } catch (e) { err(`error: cannot read ${file}: ${e.message}`); die(3); }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const paras = paragraphs(lines);

  const hits = []; // [line, text]
  for (const [id, level, pat, msg, strictOnly] of RULES) {
    if (strictOnly && !strict) continue;
    const re = new RegExp(pat, 'i');
    for (const [ln, ptext] of paras) {
      if (!re.test(`${ln}\t${ptext}`)) continue;
      const found = posixFirst(re, `\t${ptext}`);
      const m = found === null ? '' : found.replace(/\t/g, '').replace(/^[.!?"') ]*/, '');
      hits.push([ln, `${file}:${ln} [${id}] ${level}: ${msg} :: "${m}"`]);
    }
  }

  // ---- Paragraph-level checks (Rules 8 and 14)
  for (const [ln, ptext] of paras) {
    // Rule 8: a single sentence printed as a paragraph.
    const n = (ptext.match(/[.!?]["')]*( |$)/g) || []).length;
    if (n === 1 && ptext.length > 60)
      hits.push([ln, `${file}:${ln} [R8] REVIEW: single-sentence paragraph; allowed for transitions, otherwise merge or develop :: "${ptext.slice(0, 70)}"`]);
    // Rule 14: three or more loose sentences in a row
    // (two clauses, the second opened by and/but/so/while/which/who).
    let run = 0, best = 0, s = ptext;
    while (s.length > 0) {
      let sent;
      const m = /[.!?]["')]*( |$)/.exec(s);
      if (m) { sent = s.slice(0, m.index + m[0].length); s = s.slice(m.index + m[0].length); } else { sent = s; s = ''; }
      if (/, (and|but|so|while|which|who|when|where) /.test(sent)) { run++; if (run > best) best = run; } else run = 0;
    }
    if (best >= 3)
      hits.push([ln, `${file}:${ln} [R14] REVIEW: ${best} loose sentences in a row (clause, and/but/which...); recast some as simple, semicolon, or periodic sentences :: "${ptext.slice(0, 70)}"`]);
  }

  // Unique lines, ordered by line number, then byte order (as sort -u; sort -k2,2n did).
  const bytes = (a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  hits.sort((a, b) => (a[0] - b[0]) || bytes(a[1], b[1]));
  const uniq = hits.filter((h, i) => i === 0 || h[1] !== hits[i - 1][1]);
  let fix = 0, rev = 0;
  for (const [, line] of uniq) {
    out(line);
    if (line.includes('] FIX:')) fix++;
    if (line.includes('] REVIEW:')) rev++;
  }
  out(`SUMMARY: ${fix} FIX, ${rev} REVIEW`);
  die(fix === 0 ? 0 : 1);
}

try {
  main();
} catch (e) {
  if (e instanceof Exit) process.exitCode = e.code;
  else { err(`error: ${e && e.message ? e.message : e}`); process.exitCode = 3; }
}
process.stdout.write(OUT);

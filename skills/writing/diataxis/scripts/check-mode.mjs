#!/usr/bin/env node
// check-mode.mjs: check a Markdown page against the writing rules of one
// Diataxis mode.
//
// Usage: node check-mode.mjs <tutorial|how-to|reference|explanation> <file.md>
//
// Output, one finding per line:
//   <file>:<line> [<mode>/<check>] <LEVEL>: <message> :: "<excerpt>"
// LEVEL is FIX (breaks a rule of the mode), REVIEW (often breaks it;
// confirm by reading), or MISSING (something the mode needs is absent;
// line is 0). A final SUMMARY line gives the counts.
//
// Exit status: 0 no FIX or MISSING, 1 at least one, 2 usage error,
// 3 runtime error, 4 limitation (this environment cannot run it).
// Node 18+, no dependencies.

import { readLines, asciiLower, preflight, run, Exit } from './lib/common.mjs';

const USAGE = 'usage: node check-mode.mjs <tutorial|how-to|reference|explanation> <file.md>';
const MODES = ['tutorial', 'how-to', 'reference', 'explanation'];

const EXPL = 'why|because|the reason|reasons|historically|trade-off|tradeoff|in contrast|on the other hand|we chose|was designed|design decision|this means that|in other words|philosophy|rationale';
const OPTS = 'alternatively|you can also|you could also|optionally|another way|if you prefer|or you can|instead, you can';
const TEACH = "you will learn|you.ll learn|we will learn|let.s learn|in this tutorial|in this lesson";
const OPIN = 'we recommend|best practice|should probably|in our opinion|we think|we believe|simply|just|easy|easily|obviously|of course';
const NARR = "we will|we.ll|let.s|let us|you will see|you should see|notice that";
const EXPECT = "you should see|you will see|you.ll see|should look like|should look something like|output|notice that|you.ll notice|you will notice|returns|responds|prints|displays";
const IMP = /^(run|open|install|create|add|set|click|select|edit|copy|paste|enter|go|navigate|change|replace|configure|enable|disable|restart|save|download|deploy|start|stop|make sure|check|update|remove|delete|build|clone|import|call|write|place)( |$)/;

const cache = new Map();
function has(s, w) {
  let re = cache.get(w);
  if (!re) { re = new RegExp(`(^|[^a-z])(${w})([^a-z]|$)`); cache.set(w, re); }
  return re.test(s);
}
const EXPL_TERMS = EXPL.split('|');

function main(argv, out, err) {
  let mode = argv[0] || '';
  const file = argv[1] || '';
  if (!MODES.includes(mode)) mode = '';
  if (mode === '' || file === '') { err(USAGE); throw new Exit(2); }
  const lines = readLines(file, USAGE, err);
  preflight(err);

  let nbad = 0, nrev = 0;
  const hit = (line, check, level, msg, text) => {
    const t = Array.from(String(text).replace(/\t/g, ' ')).slice(0, 80).join('');
    out(`${file}:${line} [${mode}/${check}] ${level}: ${msg} :: "${t}"`);
    if (level === 'FIX' || level === 'MISSING') nbad++;
    if (level === 'REVIEW') nrev++;
  };

  let infence = false, codeblocks = 0, title = '', titleline = 0, prose = 0;
  let sawwe = false, sawexpect = false, sawintro = false, sawsteps = false, sawcond = false, sawwhy = false;
  let numbered = 0, tablerows = 0, tablestart = 0, deflist = 0;

  const flushTable = () => {
    if ((mode === 'how-to' || mode === 'tutorial') && tablerows > 8)
      hit(tablestart, 'table', 'REVIEW', `a ${tablerows}-row table is reference material; link to the reference instead`, 'table');
    if (mode === 'explanation' && tablerows > 8)
      hit(tablestart, 'table', 'REVIEW', `a ${tablerows}-row table is reference material; link to it`, 'table');
    tablerows = 0;
  };

  lines.forEach((raw, idx) => {
    const NR = idx + 1;
    let low = asciiLower(raw).replace(/\u2019/g, "'");
    if (/^[ \t]*(```|~~~)/.test(low)) { if (!infence) codeblocks++; infence = !infence; return; }
    if (infence) return;
    if (/^# /.test(low) && title === '') { title = raw.slice(2); titleline = NR; return; }
    if (/^#/.test(low)) return;
    if (/^[ \t]*\|/.test(low)) {
      if (tablerows === 0) tablestart = NR;
      if (!/^[ \t]*\|[ \t:|-]*$/.test(low)) tablerows++;
      return;
    }
    if (tablerows > 0) flushTable();
    if (/^[ \t]*$/.test(low)) return;
    prose++;
    low = low.replace(/`[^`]*`/g, ' code ');
    const item = low.replace(/^[ \t]*([-*+]|[0-9]+[.)])[ \t]+/, '').replace(/^(first|now|next|then|finally),? /, '');
    const isnum = /^[ \t]*[0-9]+[.)][ \t]/.test(low);
    const isimp = IMP.test(item);
    if (isnum) numbered++;
    if (isnum || isimp) sawsteps = true;
    if (/^[ \t]*[-*+][ \t]+`[^`]+`[ \t]*([:(]|-)/.test(raw)) deflist++;
    if (has(low, "we|we.ll|we.re|let.s|our")) sawwe = true;
    if (has(low, EXPECT)) sawexpect = true;
    if (prose <= 3 && has(low, 'in this tutorial,? we|we will|we.ll|we are going to')) sawintro = true;
    if (has(low, 'if you|if your|to [a-z]+ [^,]*, |in order to|when you')) sawcond = true;
    if (has(low, 'why|because|the reason|reasons|rationale|historically|design')) sawwhy = true;
    // count explanation markers on this line
    let nexp = 0;
    for (const term of EXPL_TERMS) if (has(low, term)) nexp++;

    if (mode === 'tutorial') {
      if (has(low, "you will learn|you.ll learn")) hit(NR, 'promise', 'FIX', 'do not promise what the learner will learn; say what we will build or do', raw);
      if (has(low, OPTS)) hit(NR, 'options', 'REVIEW', 'tutorials ignore options and alternatives; keep one path', raw);
      if (nexp >= 2) hit(NR, 'explain', 'REVIEW', 'explanation in a tutorial; keep one short clause and link to an explanation page', raw);
    }
    if (mode === 'how-to') {
      if (has(low, TEACH)) hit(NR, 'teach', 'FIX', 'a how-to guide serves work, not study; drop the teaching frame', raw);
      if (nexp >= 2) hit(NR, 'explain', 'REVIEW', 'explanation in a how-to guide; link to it instead', raw);
    }
    if (mode === 'reference') {
      if (isnum || isimp) hit(NR, 'instruct', 'REVIEW', 'reference describes; it does not instruct. Move steps to a how-to guide', raw);
      if (has(low, OPIN)) hit(NR, 'opinion', 'REVIEW', 'reference is neutral and austere; drop opinion and reassurance', raw);
      if (has(low, NARR)) hit(NR, 'narrative', 'REVIEW', 'narrative voice in reference; state facts about the machinery', raw);
      if (nexp >= 1 && has(low, 'why|historically|the reason|we chose|design decision|trade-off|tradeoff')) hit(NR, 'explain', 'REVIEW', 'explanation in reference; link to an explanation page', raw);
    }
    if (mode === 'explanation') {
      if (isimp) hit(NR, 'instruct', 'REVIEW', 'instruction in explanation; move it to a how-to guide or tutorial', raw);
    }
  });

  if (tablerows > 0) flushTable();
  const t = asciiLower(title);
  if (mode === 'how-to') {
    if (title === '') hit(0, 'title', 'MISSING', 'no H1 title; name it "How to <goal>"', '');
    else if (!/^how to /.test(t)) hit(titleline, 'title', 'FIX', 'title should say exactly what it shows: "How to <goal>"', title);
    if (!sawsteps) hit(0, 'steps', 'MISSING', 'no steps found (numbered list or imperative lines)', '');
    if (!sawcond) hit(0, 'conditional', 'REVIEW', 'no conditional imperatives ("If you want x, do y"); real work forks', '');
    if (deflist >= 6) hit(0, 'reference', 'REVIEW', `${deflist} option-style list items; that is reference, link to it`, '');
  }
  if (mode === 'tutorial') {
    if (!sawintro) hit(0, 'intro', 'MISSING', 'opening does not say what we will build or do ("In this tutorial, we will...")', '');
    if (!sawwe) hit(0, 'we', 'REVIEW', 'no first-person plural; tutorials speak as "we"', '');
    if (!sawexpect) hit(0, 'expected', 'MISSING', 'no expected results ("You should see...", sample output)', '');
    if (!sawsteps && codeblocks === 0) hit(0, 'steps', 'MISSING', 'no concrete actions for the learner to do', '');
    if (/^how to /.test(t)) hit(titleline, 'title', 'FIX', 'a "How to" title promises a how-to guide, not a lesson', title);
  }
  if (mode === 'reference') {
    if (codeblocks === 0) hit(0, 'examples', 'REVIEW', 'no examples; a short usage example illustrates without instructing', '');
    if (/^how to /.test(t)) hit(titleline, 'title', 'FIX', 'a "How to" title promises a how-to guide, not reference', title);
  }
  if (mode === 'explanation') {
    if (numbered >= 3) hit(0, 'steps', 'FIX', `${numbered} numbered steps; procedures belong in a how-to guide or tutorial`, '');
    if (deflist >= 6) hit(0, 'reference', 'REVIEW', `${deflist} option-style list items; that is reference, link to it`, '');
    if (!sawwhy) hit(0, 'why', 'MISSING', 'nothing answers why (reasons, history, design decisions, constraints)', '');
    if (/^how to /.test(t)) hit(titleline, 'title', 'FIX', 'a "How to" title promises a how-to guide; explanation titles take an implicit "About"', title);
  }
  out(`SUMMARY: ${nbad} FIX or MISSING, ${nrev} REVIEW`);
  throw new Exit(nbad > 0 ? 1 : 0);
}

run(main);

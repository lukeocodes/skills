#!/usr/bin/env node
// classify.mjs: score a Markdown docs page for the four Diataxis modes
// (tutorial, how-to, reference, explanation), per H2 section and for the
// whole page, and print a first-pass verdict.
//
// Usage: node classify.mjs <file.md>
//
// Output (tab-separated, fixed columns):
//   SECTION  LINE  TUT  HOW  REF  EXP  ACTION  VERDICT  FLAG
// then one PAGE line with the same columns.
//
//   TUT/HOW/REF/EXP  weighted signal counts for each mode
//   ACTION           generic action signals (numbered steps, imperative
//                    lines, shell blocks) that fit tutorial or how-to
//   VERDICT          tutorial | how-to | reference | explanation |
//                    action-unsure (steps, but nothing says study or work) |
//                    unclear (no signals)
//   FLAG             MIXED when the runner-up mode scores at least half of
//                    the leader and at least 3; otherwise "-"
//
// The verdict is a first pass. Confirm it with the compass questions in
// SKILL.md before acting on it.
//
// Exit status: 0 page has a single verdict, 1 the page or any section is
// MIXED or the page verdict is unclear or action-unsure, 2 usage error,
// 3 runtime error, 4 limitation (this environment cannot run it).
// Node 18+, no dependencies.

import { readLines, asciiLower, preflight, run, Exit } from './lib/common.mjs';

const TUT = "in this tutorial|we will|we.ll|let.s|let us|now that we|now that you have|you should see|you will see|you.ll see|notice that|you will notice|you.ll notice|the output should|should look like|should look something like|by the end of this|congratulations|you have built|you have created|you.ve built|you.ve created|our first|your first";
const HOW = 'how to|this guide shows|if you want|if you need|prerequisites|before you begin|before you start|troubleshoot|troubleshooting|alternatively|depending on|in that case|if this fails|if that fails|if it fails|for example, if|you can also|to do this|to change|to configure|to enable|to disable';
const REF = 'default|defaults to|returns|return value|parameter|parameters|argument|arguments|required|optional|deprecated|accepts|valid values|must be|must not|raises|throws|exit code|status code|enum|field|fields|property|properties|syntax|signature';
const EXP = 'why|because|the reason|reasons|historically|history|trade-off|tradeoff|trade-offs|on the other hand|in contrast|compared with|compared to|we chose|was designed|design decision|the idea|this means that|analogous|in other words|philosophy|think of|understand|understanding|background|context|motivation|rationale';
const IMP = /^(run|open|install|create|add|set|click|select|edit|copy|paste|type|enter|go|navigate|change|replace|configure|enable|disable|restart|save|download|deploy|start|stop|make sure|check|update|remove|delete|build|clone|import|define|call|write|place|use)( |$)/;

// One compiled matcher per term: the term with a non-letter (or the edge) on each side.
const terms = (list) => list.split('|').map((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`));
const TUT_RE = terms(TUT), HOW_RE = terms(HOW), REF_RE = terms(REF), EXP_RE = terms(EXP);
const count = (s, res) => res.reduce((k, re) => k + (re.test(s) ? 1 : 0), 0);

function verdict(t, h, r, e, a) {
  let st = 2 * t, sh = 2 * h;
  if (a > 0) { if (t > h) st += a; else if (h > t) sh += a; }
  const sc = [st, sh, 2 * r, 2 * e];
  const nm = ['tutorial', 'how-to', 'reference', 'explanation'];
  let best = 0, second = 0, name = '';
  for (let i = 0; i < 4; i++) {
    if (sc[i] > best) { second = best; best = sc[i]; name = nm[i]; } else if (sc[i] > second) second = sc[i];
  }
  if (best === 0 && a > 0) return ['action-unsure', '-'];
  if (best === 0) return ['unclear', '-'];
  if (t === h && a > 0 && (name === 'tutorial' || name === 'how-to')) name = 'action-unsure';
  return [name, (second >= 3 && second * 2 >= best) ? 'MIXED' : '-'];
}

function main(argv, out, err) {
  const file = argv[0] || '';
  const lines = readLines(file, 'usage: node classify.mjs <file.md>', err);
  preflight(err);

  let bad = 0;
  const rows = ['SECTION\tLINE\tTUT\tHOW\tREF\tEXP\tACTION\tVERDICT\tFLAG'];
  const emit = (label, line, t, h, r, e, a) => {
    const [V, F] = verdict(t, h, r, e, a);
    rows.push(`${label}\t${line}\t${t}\t${h}\t${r}\t${e}\t${a}\t${V}\t${F}`);
    if (F === 'MIXED' || (label === 'PAGE' && (V === 'unclear' || V === 'action-unsure'))) bad = 1;
  };

  let sec = '(intro)', secline = 1, infence = false;
  let st = 0, sh = 0, sr = 0, se = 0, sa = 0;
  let pt = 0, ph = 0, pr = 0, pe = 0, pa = 0;
  const closeSection = () => {
    if (sec !== '(intro)' || st + sh + sr + se + sa > 0) emit(sec, secline, st, sh, sr, se, sa);
    st = sh = sr = se = sa = 0;
  };

  lines.forEach((raw, idx) => {
    const NR = idx + 1;
    let low = asciiLower(raw).replace(/\u2019/g, "'");
    if (/^[ \t]*(```|~~~)/.test(low)) {
      if (!infence) {
        infence = true;
        if (/(```|~~~)[ \t]*(sh|bash|zsh|shell|console|terminal|powershell|ps1|cmd)[ \t]*$/.test(low)) { sa++; pa++; }
      } else infence = false;
      return;
    }
    if (infence) return;
    if (/^# /.test(low)) {
      const title = low.slice(2);
      if (/^how to /.test(title)) ph += 3;
      else if (/^about /.test(title)) pe += 3;
      else if (/(tutorial|your first|getting started with)/.test(title)) pt += 3;
      else if (/(reference|api|cli|configuration options|options|settings|glossary)/.test(title)) pr += 3;
      return;
    }
    if (/^## /.test(low)) { closeSection(); sec = raw.slice(3); secline = NR; return; }
    if (/^[ \t]*\|/.test(low)) {
      if (!/^[ \t]*\|[ \t:|-]*$/.test(low)) { sr++; pr++; }
      return;
    }
    low = low.replace(/`[^`]*`/g, ' code ');
    const t = count(low, TUT_RE), h = count(low, HOW_RE), e = count(low, EXP_RE);
    let r = count(low, REF_RE);
    let a = 0;
    const item = low.replace(/^[ \t]*([-*+]|[0-9]+[.)])[ \t]+/, '').replace(/^(first|now|next|then|finally),? /, '');
    if (/^[ \t]*[0-9]+[.)][ \t]/.test(low)) a++;
    if (IMP.test(item)) a++;
    if (/^[ \t]*[-*+][ \t]+`[^`]+`[ \t]*([:(]|-)/.test(raw)) r++;
    st += t; sh += h; sr += r; se += e; sa += a;
    pt += t; ph += h; pr += r; pe += e; pa += a;
  });
  closeSection();
  emit('PAGE', 1, pt, ph, pr, pe, pa);
  rows.forEach((l) => out(l));
  throw new Exit(bad);
}

run(main);

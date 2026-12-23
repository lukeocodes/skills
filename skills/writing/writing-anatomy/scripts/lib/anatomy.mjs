// Builds a writing anatomy and the prompt that asks an agent to follow it.
// Pure functions: no file or process access. scripts/anatomy.mjs is the command line around them.

export const FAMILY = {
  HEADING: "frame", RITUAL: "frame", SIGNPOST: "frame",
  FACT: "inform", CONTEXT: "inform", DEFINITION: "inform", MECHANISM: "inform", NARRATION: "inform", DESCRIPTION: "inform",
  CLAIM: "argue", EXAMPLE: "argue", QUOTE: "argue", CONCESSION: "argue", TURN: "argue", QUESTION: "argue",
  VERDICT: "judge", OVERTURE: "judge",
  DIRECTIVE: "act", PROMISE: "act",
  DIALOGUE: "voice", ASIDE: "voice",
};

const JOB = {
  FACT: "reports a checkable fact, event, number or spec",
  CONTEXT: "background the reader needs before the point",
  DEFINITION: "says what a thing is",
  MECHANISM: "explains how or why something works (cause and effect)",
  NARRATION: "something happens in the story's timeline",
  DESCRIPTION: "what something looks or feels like",
  CLAIM: "a point you will back up nearby (points forward)",
  EXAMPLE: "a specific named case that backs a claim",
  QUOTE: "someone else's words, with a named source",
  CONCESSION: "grants a limit, an exception or the other side",
  TURN: "pivots against what came before",
  QUESTION: "asks something",
  DIRECTIVE: "tells the reader what to do",
  PROMISE: "a plan, goal or commitment",
  DIALOGUE: "a character speaks",
  ASIDE: "a side remark that could be cut without losing the thread",
  SIGNPOST: "says neutrally what is in the text or where the reader is",
  VERDICT: "judges what was already said and adds no checkable fact",
  OVERTURE: "announces importance or teases a reveal without giving information",
};

export const CHOICES = {
  verdictPlace: ["end", "open", "quote"],
  answer: ["first", "para", "end"],
  ending: ["stop", "verdict", "act", "coda"],
  close: ["fact", "turn", "free"],
};

export const LIMITS = {
  words: [150, 6000],
  sentenceLength: [8, 30],
  lengthVariety: [0.2, 0.8],
  sentencesPerParagraph: [1, 8],
  mix: [0, 100],
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Upper limits that depend on length.
export function bounds(words) {
  return {
    sections: words < 400 ? 1 : Math.min(15, Math.floor(words / 250)),
    quotes: Math.max(1, Math.floor(words / 150)),
    questions: Math.max(0, Math.floor(words / 500)),
    verdicts: Math.max(1, Math.floor(words / 500)),
  };
}

// The options a preset implies at a given length.
export function defaults(preset, words) {
  const w = clamp(Math.round(words), ...LIMITS.words);
  const b = bounds(w);
  const at = (per1k, max) => clamp(Math.round((per1k * w) / 1000), 0, max);
  const verdicts = Math.min(1, at(preset.verdictsPer1k, b.verdicts)) || (preset.ending === "verdict" ? 1 : 0);
  return {
    words: w,
    subject: "",
    reader: "",
    question: "",
    sections: at(preset.headingsPer1k, b.sections),
    sentencesPerParagraph: preset.sentencesPerParagraph,
    sentenceLength: clamp(preset.sentenceLength, ...LIMITS.sentenceLength),
    lengthVariety: clamp(preset.lengthVariety, ...LIMITS.lengthVariety),
    mix: { ...preset.mix },
    quotes: at(preset.quotesPer1k, b.quotes),
    questions: at(preset.questionsPer1k, b.questions),
    verdicts,
    verdictPlace: preset.verdictsPer1k === 0 && preset.form === "press release" ? "quote" : "end",
    overture: false,
    answer: preset.answer,
    ending: preset.ending,
    close: "fact",
    fragments: preset.fragments,
    you: preset.you,
    we: preset.we,
  };
}

// Splits a whole number across weighted keys, largest remainder first.
export function split(total, weights) {
  const keys = Object.keys(weights).filter((k) => weights[k] > 0);
  const sum = keys.reduce((a, k) => a + weights[k], 0);
  const out = {};
  if (!sum || total <= 0) return out;
  let used = 0;
  const rest = [];
  for (const k of keys) {
    const x = (total * weights[k]) / sum;
    out[k] = Math.floor(x);
    used += out[k];
    rest.push([k, x - out[k]]);
  }
  rest.sort((a, b) => b[1] - a[1]);
  for (let i = 0; i < total - used; i++) out[rest[i % rest.length][0]]++;
  return out;
}

// Clamps every option to its limits. Returns the clamped options and a note per change.
export function normalise(input) {
  const o = structuredClone(input);
  const notes = [];
  const fix = (key, value, why) => {
    if (o[key] !== value) notes.push(`${key} ${o[key]} -> ${value} (${why})`);
    o[key] = value;
  };
  fix("words", clamp(Math.round(o.words), ...LIMITS.words), `${LIMITS.words[0]} to ${LIMITS.words[1]}`);
  const b = bounds(o.words);
  fix("sentenceLength", clamp(Math.round(o.sentenceLength), ...LIMITS.sentenceLength), "8 to 30 words");
  fix("lengthVariety", clamp(o.lengthVariety, ...LIMITS.lengthVariety), "0.2 to 0.8");
  fix("sentencesPerParagraph", clamp(Math.round(o.sentencesPerParagraph * 2) / 2, ...LIMITS.sentencesPerParagraph), "1 to 8, in halves");
  for (const k of ["sections", "quotes", "questions", "verdicts"])
    fix(k, clamp(Math.round(o[k]), 0, b[k]), `0 to ${b[k]} at ${o.words} words`);
  for (const k of Object.keys(o.mix)) {
    const v = clamp(Math.round(o.mix[k]), ...LIMITS.mix);
    if (v !== o.mix[k]) notes.push(`${k} ${o.mix[k]} -> ${v} (0 to 100)`);
    o.mix[k] = v;
  }
  if (o.ending === "verdict" && o.verdicts === 0) fix("verdicts", 1, "ending on the verdict needs one");
  return { options: o, notes };
}

// The whole design: numbers, sentence budget, anatomy lines and the prompt.
export function design(input, preset) {
  const { options: o, notes } = normalise(input);
  const words = o.words, len = o.sentenceLength, cv = o.lengthVariety, spp = o.sentencesPerParagraph;
  const K = o.sections, V = o.verdicts, ov = o.overture ? 1 : 0;
  const S = Math.max(3, Math.round(words / len));
  const P = Math.max(1, Math.round(S / spp));
  const body = Math.max(0, S - V - ov - o.quotes - o.questions);
  const fallback = { inform: { FACT: 1 }, argue: { CLAIM: 2, EXAMPLE: 1 }, act: { DIRECTIVE: 1 }, voice: { ASIDE: 1 } };
  const budget = {};
  const famN = split(body, o.mix);
  for (const F of Object.keys(famN)) {
    const jobs = Object.keys(preset.jobs[F] || {}).length ? preset.jobs[F] : fallback[F];
    Object.assign(budget, split(famN[F], jobs));
  }
  if (o.quotes) budget.QUOTE = o.quotes;
  if (o.questions) budget.QUESTION = o.questions;
  if (V) budget.VERDICT = V;
  if (ov) budget.OVERTURE = ov;
  const order = Object.entries(budget).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);

  const short = Math.max(3, Math.round(len * 0.5));
  const long = Math.round(len * 1.6);
  const openW = clamp(Math.round(words * 0.1), 25, 180);
  const endW = clamp(Math.round(words * 0.07), 15, 150);
  const secW = K ? Math.round((words - openW - endW) / K) : 0;
  const answer = {
    first: "the answer comes in the first sentence, before any background.",
    para: "the answer comes by the end of the first paragraph.",
    end: "hook with a concrete fact or image; hold the answer to the end.",
  }[o.answer];
  const ending = {
    stop: "Ending: stop after the last fact. No summary.",
    verdict: "Ending: a verdict, as the final sentence.",
    act: "Ending: one thing for the reader to do.",
    coda: "Ending: return to the opening image, changed by what came between.",
  }[o.ending];
  const closer = {
    fact: "Close on a fact, mechanism or example.",
    turn: "Close on a sentence that sets up the next point, still adding information.",
    free: "Close on whatever fits, but never on a verdict.",
  }[o.close];
  const variety = cv >= 0.5 ? `mix hard between short (≤${short}) and long (≥${long})` : cv >= 0.35 ? "some short, some long" : "fairly even lengths";
  const plan = [
    `Title: names the subject or the answer${K ? "" : " (no other headings)"}.`,
    `Opening (~${openW} words): ${answer}`,
    K
      ? `Body: ${K} sections of ~${secW} words. Each: heading, an opener sentence that states the section's point, paragraphs, exit on its last fact.`
      : `Body: ${Math.max(1, P - 2)} paragraphs, no headings, ordered most important first${o.answer === "end" ? " (or in time order, building to the answer)" : ""}.`,
    `Paragraphs: ~${spp} sentences. Open with ${(preset.paragraphOpeners || ["CLAIM"]).join(" or ")}. ${closer}`,
    `Sentences: ~${len} words on average; ${variety}.`,
    ending,
  ];

  const subject = o.subject.trim() || "[SUBJECT]";
  const reader = o.reader.trim() || "[READER: who, and what they already know]";
  const question = o.question.trim() || "[THE ONE QUESTION THEY CAME WITH]";
  const where = {
    end: V > 1 ? ". The last one is the final sentence; the others go in the last third" : ", as the final sentence",
    open: V > 1 ? ". One goes at the end of the opening; the others go in the last third" : ", at the end of the opening",
    quote: `, and ${V > 1 ? "each" : "it"} must be the words of a named person I supply or you can cite. You may not voice ${V > 1 ? "them" : "it"} yourself`,
  }[o.verdictPlace];
  const lengthRule =
    cv >= 0.5
      ? `At least one sentence in five under ${short} words and one in five over ${long}.`
      : cv >= 0.35
        ? `Vary length: some under ${short} words, some over ${long}.`
        : `Keep most sentences within ${Math.round(len * 0.7)} to ${Math.round(len * 1.3)} words.`;
  const L = [
    `Write a ${preset.form} about: ${subject}`,
    `Reader: ${reader}`,
    `Their one question: ${question}`,
    "",
    "Follow the anatomy below exactly. It was designed from measured structure in well-known writing. Do not add parts it does not list.",
    "",
    "## 1. Whole piece",
    `- About ${words.toLocaleString("en-GB")} words (stay within 10%). About ${S} sentences in ${P} paragraphs.`,
    ...plan.map((x) => "- " + x),
    "",
    "## 2. Sentence jobs",
    "Every sentence does one job. Use this budget (within 20%):",
    ...order.map(([f, n]) => `- ${f} × ${n}: ${JOB[f]}`),
    "",
    "Definitions you must follow:",
    "- VERDICT: a sentence that judges what was already said and adds no checkable fact. Test: delete it. If the reader loses only an opinion, it was a verdict.",
    '- OVERTURE: a sentence that announces importance or teases a reveal without giving information ("Here\'s why that matters.", "This changes everything.").',
    "- CLAIM points forward and gets backed up nearby. VERDICT points backward. A thesis is a claim, not a verdict.",
    "- Keep runs: real writing often puts two or three sentences with the same job together (fact, fact, mechanism). Do not alternate fact and judgement line by line.",
    "",
    "## 3. Judgement rules",
    V ? `- Exactly ${V} verdict${V > 1 ? "s" : ""} in the whole piece${where}. No other sentence may judge.` : "- No verdicts. Let the facts carry the judgement.",
    ov ? "- At most one overture, and only in the opening." : "- No overtures.",
    "- No body paragraph ends on a verdict.",
    '- No "This isn\'t just X, it\'s Y" constructions. No summary paragraph that restates the point.',
    "",
    "## 4. Sentences",
    `- Average about ${len} words. ${lengthRule}`,
    "- Start most sentences with their subject. Put the new or important information at the end of the sentence.",
    `- At most ${Math.max(5, preset.conjunctionOpeners || 0)}% of sentences may start with And, But or So.`,
    o.fragments ? "- Fragments are allowed, sparingly, for emphasis." : "- No sentence fragments.",
    o.you ? '- Address the reader as "you".' : '- Do not address the reader as "you".',
    o.we ? '- Write in the first person ("I" or "we") where natural.' : "- No first person.",
    o.quotes ? `- Use ${o.quotes} direct quote${o.quotes > 1 ? "s" : ""} from named people or documents, attributed.` : "- No direct quotes.",
    o.questions ? `- At most ${o.questions} question${o.questions > 1 ? "s" : ""}.` : "- No questions, rhetorical or otherwise.",
    "",
    "## 5. Before you write: fill the slots",
    "1. Turn the anatomy into a slot list: for each part and section, list what it needs (facts with numbers and dates, named examples, quotes with sources, definitions).",
    "2. Mark each slot as FILLED (from what I gave you, with where it came from) or MISSING.",
    "3. For every MISSING slot, do not invent anything. Either ask me, as one numbered list of short questions, or offer to research it (say what you would look for and where). Wait for my answers before drafting.",
    "4. If a slot cannot be filled, tell me which part of the anatomy you will drop or shrink, and get my OK.",
    "",
    "## 6. After drafting: check",
    "Under the draft, give a table: paragraph number, the job of each sentence in order, word count. Then: totals per job vs the budget, verdict count and where each one sits, overture count, average sentence length. Fix anything more than 20% off budget, or any verdict or overture beyond the rules, before you hand it over.",
  ];
  return {
    options: o,
    notes,
    bounds: bounds(words),
    numbers: { sentences: S, paragraphs: P, sections: K, openingWords: openW, endingWords: endW, wordsPerSection: secW, verdictsPer1k: +((1000 * V) / words).toFixed(1) },
    budget: Object.fromEntries(order),
    plan,
    prompt: L.join("\n") + "\n",
  };
}

// How far a measured piece sits from each form, nearest first. Each feature is divided by a
// scale so a typical gap between two forms counts about 1.
const SCALE = { sentenceLength: 5, lengthVariety: 0.15, sentencesPerParagraph: 1.5, headingsPer1k: 2, quotesPer1k: 5, questionsPer1k: 2, conjunctionOpeners: 8 };
const FEATURE_OF = { sentenceLength: "sentenceLength", lengthVariety: "lengthVariety", sentencesPerParagraph: "sentencesPerParagraph", headingsPer1k: "headingsPer1k", quotesPer1k: "quotesPer1k", questionsPer1k: "questionsPer1k", conjunctionOpeners: "conjunctionOpeners" };
export function match(features, presets) {
  const rows = Object.entries(presets).map(([id, p]) => {
    let sum = 0;
    for (const [k, scale] of Object.entries(SCALE)) {
      const a = Number(features[k]), b = Number(p[FEATURE_OF[k]]);
      if (Number.isFinite(a) && Number.isFinite(b)) sum += ((a - b) / scale) ** 2;
    }
    return { form: id, label: p.label, distance: Math.round(Math.sqrt(sum) * 100) / 100 };
  });
  return rows.sort((a, b) => a.distance - b.distance);
}

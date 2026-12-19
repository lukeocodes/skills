---
name: no-claudisms
description: "Find and remove the word-, phrase- and pattern-level tells that mark text as machine-written: banned AI vocabulary and stock phrases, em dashes, three-fragment staccato runs, paragraph-final verdicts, negative parallelism and other structural tics, and uniform sentence and paragraph length. Ships a validator script with a named check per rule. Use when drafting or editing any prose a person will read (articles, posts, docs, emails, release notes, PR descriptions), when the user says a draft 'reads like AI', 'sounds like ChatGPT/Claude', 'is slop', or asks to de-AI, humanise, or clean up machine-sounding text, and before delivering any long-form text."
---

# No Claudisms

Remove the surface tells of machine writing. This skill works on words, phrases, sentences and paragraph rhythm. It does not decide what the piece says or how it is organised.

The tells come from two public lists: the CC0 list at claudisms.ai (shipped as [references/claudisms.md](references/claudisms.md)) and Wikipedia's "Signs of AI writing" page. A tell is a habit, not proof. Human writers use every one of these sometimes; the aim is text that does not lean on them.

## When to run

- After writing any draft of 150 words or more that a person will read, before showing it.
- After every revision of that draft.
- On text the user hands you to clean up.
- Short replies (under 150 words) skip the script but still follow the rules.

Paths below are relative to this skill's folder.

## The rules

| Rule | Why | Do instead | Check |
|---|---|---|---|
| No words from `references/banned-words.tsv` | These words appear far more often in model output than in human text of the same kind, so they mark it | Use the `write instead` column; most say "cut" | `banned-word` |
| No phrases from `references/banned-phrases.tsv` or the quoted phrases in `references/claudisms.md` | Stock openers, closers, chatbot replies and puffery say nothing and are recognisable on sight | Use the `write instead` column, or the note on that phrase's claudisms entry | `banned-phrase`, `claudism` |
| No em dashes (and no spaced en dash or ` -- ` standing in for one) | Models use the dash as an all-purpose connector at a rate few people do | Rewrite the sentence with a comma, colon, parentheses, a full stop, or "and"/"so". Never swap in another dash character | `em-dash` |
| No three short fragments in a row ("Faster setup. Lower costs. Better DX.") | Clipped runs read as ad copy produced by formula | Join them into one sentence or a list | `staccato` |
| No "not X, but Y" contrasts ("It's not just X, it's Y", "This isn't about X. It's about Y.", "No X. No Y. Just Z.") | The most widely cited machine pattern; it argues against a claim nobody made | State the positive claim alone | `negative-parallelism` |
| A paragraph ends on its last fact, not on a comment about the paragraph ("That's the whole game.", "Which is the point.") | A closing verdict tells the reader what to think after the information has already done it | Delete the sentence. If it held a fact, move the fact earlier | `verdict-ending` |
| No trailing participle that grades the sentence (", highlighting its commitment to...") | It bolts unsourced significance onto a plain fact | Delete the clause, or make it its own sentence with a source | `ing-tail` |
| "However," opens at most one sentence per piece | Repeated stock transitions are a formula marker | Cut it; the contrast usually stands without it | `however` |
| No three sentences in a row starting with the same word | Same-opener runs ("It runs... It reports... It caches...") come from list-like generation | Merge two of them, or reorder so a different word leads | `repeated-opener` |
| At most one "a, b, and c" list per paragraph | Models default to threes to make thin analysis look complete | Keep the items that carry information; often that is one or two | `triads` |
| Vary sentence length inside a paragraph | Uniform mid-length sentences are the clearest rhythm tell; Wikipedia's editors report newer models keeping sentences in a narrow 8 to 20 word band | Split one sentence short, let another run long | `burstiness`, `sentence-range` |
| Vary paragraph length | Equal blocks look generated | Merge two short paragraphs or split a long one so lengths differ | `paragraph-uniformity` |
| No horizontal rules between sections | A bare divider is structure without a label | Use a heading, or nothing | `hr-divider` |
| Headings in sentence case | Title Case section headings are a listed machine habit | Lowercase every word after the first except proper nouns | `title-case-heading` |
| No run of list items that each open with a bold term and a colon | The inline-header list is the most recognisable machine list | Write the items as plain sentences, or use a table if the terms are labels | `bold-lead-list` |
| No emoji in prose | Decorative glyphs in headings and lists are a chatbot habit | Delete them | `emoji` |
| Figurative uses of the words in the `figurative-word` review list ("the shape of", "the risk lives in", "hold that tension") | Borrowed metaphors stand in for a plain statement | Use the plain verb: "is", "happens", "depends on", "gives" | `figurative-word` (review) |
| No crowned superlatives ("the only thing that matters", "the whole point", "the best thing you can do") | A single invented peak inflates one point and quietly demotes the rest | Say what the thing does at its real size; if one comes first, give the reason | `crowned-superlative` (review) |

Thresholds are fixed in `scripts/validate.mjs` and printed by `node scripts/validate.mjs --list`: staccato is 3 sentences of 5 words or fewer; burstiness fails a paragraph of 4 or more sentences whose length coefficient of variation (stdev / mean) is under 0.25; sentence-range fails a text of 10 or more sentences with no sentence of 7 words or fewer, or none of 21 words or more; paragraph-uniformity fails 4 or more prose paragraphs whose word-count CV is under 0.30.

## Procedure

1. Before drafting, read `references/banned-words.tsv` and `references/banned-phrases.tsv`. Read `references/claudisms.md` once per session.
2. Write the draft to a file (Markdown or plain text).
3. Run `node scripts/validate.mjs <file>`. Exit 0 is clean, 1 means hits, 2 is a usage error, 3 a runtime error. Exit 4 prints a `LIMITATION:` line: this machine cannot run the validator (Node older than 18, or a missing `references/` file); tell the user what the line says and apply the rules and checklist by hand.
4. Fix every hit with the "Do instead" for its check, one check at a time in the order the script prints them. Fixing one can create another (a deleted verdict can shorten a paragraph), so do not batch across checks.
5. For each `review` hit, decide literal or figurative. Literal ("the cake's shape", "she holds the cup"): leave it. Figurative: rewrite it.
6. Re-run. Stop when the run exits 0, or after three passes; list whatever remains as exceptions.
7. Work through the checklist below.

**Allowed exceptions.** Leave a hit in place only when one of these is true, and list it in the report:

- The `write instead` text or the claudisms entry says the literal sense is fine, and this is the literal sense.
- The words are a quotation, a proper name, a title, or a term being discussed (as on this page).
- The user asked for the word.

**Allowed skips.** Pass `--skip burstiness,sentence-range,paragraph-uniformity` only when the text is not read top to bottom: a reference table, a command list, a changelog, release notes made of bullet points. Skip nothing else.

## Checklist (judgement, in this order)

The script cannot see these. Check each, fix what fails, and record the result.

1. **Verdicts the regex missed.** Read the last sentence of every paragraph except the final one. If deleting it loses no fact, delete it.
2. **Contrasts the regex missed.** Any sentence that sets up a view only to reject it ("Many think X. In fact, Y.") when nobody in the text held X: keep Y, cut X.
3. **Significance padding.** Any clause that says something "reflects a broader trend", "marks a shift" or is "a reminder" without a source: cut it.
4. **Vague attribution.** "Experts", "observers", "many people", "most teams" with no named source: name one or cut the claim.
5. **Announced structure.** "Three things to know", "first, let's look at": cut; let headings carry the structure.
6. **Non-Oxford threes and adjective stacks** ("fast, cheap and simple"): keep only the items with information behind them.
7. **Chat residue.** Greetings, offers of more help, restating the question, apologies: delete.

## Report

After the final pass, give this block in your reply (not inside the delivered text):

```
no-claudisms: validate.mjs exit <0|1> after <n> pass(es)<, skipped: checks>
Exceptions: <none | L<line> <check>: <reason>; ...>
Checklist: 1 <ok|fixed> 2 <ok|fixed> 3 <ok|fixed> 4 <ok|fixed> 5 <ok|fixed> 6 <ok|fixed> 7 <ok|fixed>
```

## Keeping the list current

`node scripts/fetch-claudisms.mjs` downloads the latest list from claudisms.ai into `references/claudisms.md`. It keeps the old copy if the download fails (exit 3), does not look like the list, or loses more than a fifth of its entries (exit 1). With no network, or a read-only skill folder, it prints a `LIMITATION:` line and exits 4 before downloading anything; the shipped copy keeps working. The `claudism` check reads that file on every run, so a refresh needs no other change.

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools; both scripts use only Node built-ins.
- Network access to claudisms.ai, for `fetch-claudisms.mjs` only. The validator works offline.

## Sources

- Claudisms, https://claudisms.ai/ (list at https://claudisms.ai/claudisms.md). CC0 1.0 Universal. Shipped verbatim in `references/claudisms.md`; phrase checks are extracted from it.
- Wikipedia, "Wikipedia:Signs of AI writing", https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing. CC BY-SA 4.0. Paraphrased: AI vocabulary, undue significance, superficial participle clauses, copula avoidance ("serves as"), negative parallelism, rule of three, vague attribution, collaborative chat residue, title-case headings, inline-header lists, emoji, the narrow sentence-length band of newer models, and the caveat that style tells are not proof of authorship.

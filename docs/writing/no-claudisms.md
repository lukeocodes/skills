## What it does

Removes the surface tells that mark text as machine-written: stock AI vocabulary, chatbot phrases, em dashes, three-fragment staccato runs, paragraphs that end on a verdict, "not X, but Y" contrasts, and sentences or paragraphs that all come out the same length. It works on words and rhythm only, and leaves what the piece says and how it is organised alone.

Every rule that a script can detect is a named check in [`validate.mjs`](../../skills/writing/no-claudisms/scripts/validate.mjs), with a fixed threshold and a fixed fix. The agent does not decide whether a paragraph is "varied enough"; the script measures it, prints line-numbered hits, and exits 1 until they are fixed or listed as exceptions. Only the few rules a script cannot see are left to judgement, and those run as a short ordered checklist.

## When to use it

Type `/no-claudisms`, or the agent uses it automatically when a task fits. Use it when a draft reads like AI, when you are about to publish anything longer than a few paragraphs, or when someone gives you text to de-AI.

## Prerequisites

Node 18 or newer, on Windows, macOS or Linux. The scripts use only Node built-ins. Refreshing the claudisms.ai list needs network access; the validator runs offline. Where Node is missing or too old, a script prints a `LIMITATION:` line and exits 4 instead of failing halfway.

## The checks

`node scripts/validate.mjs --list` prints them all. They fall into four groups:

| Group | Checks |
|---|---|
| Words and phrases | `banned-word`, `banned-phrase`, `claudism` (every quoted phrase on the claudisms.ai list) |
| Punctuation and formatting | `em-dash`, `hr-divider`, `title-case-heading`, `bold-lead-list`, `emoji` |
| Sentence patterns | `negative-parallelism`, `ing-tail`, `however`, `staccato`, `repeated-opener`, `verdict-ending`, `triads` |
| Rhythm (numeric) | `burstiness` (sentence-length spread per paragraph), `sentence-range` (at least one short and one long sentence), `paragraph-uniformity` (paragraph-length spread) |

Two more, `figurative-word` and `crowned-superlative`, are review lists: they print every occurrence of words like "shape" or "the only" so the agent can decide literal or figurative. They never fail a run.

## Lists you can edit

The banned words and phrases are plain tab-separated files in [`references/`](../../skills/writing/no-claudisms/references/), each row with a category, a pattern and what to write instead. Add a row and the check picks it up. The claudisms.ai list ships as [`references/claudisms.md`](../../skills/writing/no-claudisms/references/claudisms.md) under its CC0 licence, and `node scripts/fetch-claudisms.mjs` refreshes it, keeping the old copy if the download looks wrong.

## Common questions

**It flagged a word I meant in its plain sense. Is that a bug?**
No. Words like "shape" are fine when they mean the literal thing; the list targets the figurative uses. The row's `write instead` text says when the literal sense is allowed, and the agent lists that hit as an exception instead of rewriting it.

**Does passing mean the text will get past an AI detector?**
No, and nothing here claims it. These are habits that make prose read as generated. Wikipedia's own guidance warns that style tells are not proof of authorship, and humans use all of them sometimes.

**My README fails the rhythm checks.**
Reference material made of short lines is not meant to be read top to bottom. The skill allows skipping the three rhythm checks for tables, command lists, changelogs and bullet-point release notes, and nothing else.

## It's working if

- `validate.mjs` on the final draft prints `RESULT: clean`, or every remaining hit is named in the exceptions line.
- No paragraph in the body ends on a sentence you could delete without losing a fact.
- Sentence lengths in a paragraph visibly differ: some under eight words, some over twenty.
- The agent's reply ends with the three-line report: exit code, exceptions, checklist.

## Where it fits

A use-it-anytime standalone, run as the last pass on any prose before it ships. It cleans the surface of a draft after the content and structure are settled, so it pairs with whatever decided those.

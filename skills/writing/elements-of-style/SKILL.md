---
name: elements-of-style
description: "Sentence- and paragraph-level composition rules from William Strunk Jr.'s 1918 The Elements of Style (public domain): commas and semicolons, possessives, dangling participles, one topic per paragraph, active voice, positive form, concrete language, omitting needless words, parallel construction, keeping related words together, emphatic endings, and the 1918 list of misused words. Ships a checker script. Use when editing, tightening, proofreading, or copy-editing prose; when the user says 'tighten this', 'make it concise', 'omit needless words', 'fix the grammar', 'too wordy', 'passive voice', 'comma splice', 'dangling modifier', 'Strunk', 'Elements of Style', or 'line edit'; or before handing back any paragraph-level rewrite."
---

# elements-of-style

Apply the rules of Strunk's 1918 *The Elements of Style* to prose, sentence by sentence and paragraph by paragraph. The script catches what a pattern can catch. A fixed checklist covers the rest. Full rule text with the book's own examples is in [references/rules.md](references/rules.md); read the entry for a rule before rewriting a sentence under it.

## Procedure

Run these steps in order, every time. Do not skip step 1 because the text looks clean.

1. **Run the checker.** Save the text to a file if it is not one already, then run:

   ```sh
   node <this-skill-dir>/scripts/check.mjs <file>            # modern mode (default)
   node <this-skill-dir>/scripts/check.mjs --strict <file>   # also flag 1918-only usage
   ```

   Use `--strict` only when the user asks for strict or period-faithful Strunk. Each hit prints as `<file>:<line> [<rule>] <LEVEL>: <message> :: "<match>"`, where `<line>` is the first line of the paragraph. Exit status 0 means no FIX hit, 1 at least one FIX hit, 2 a usage error, 3 a runtime error. Exit 4 prints a `LIMITATION:` line: this machine cannot run the checker (for example Node is older than 18); tell the user what the line says and apply the checklist by hand.

2. **Handle every hit by its level.**

   | Level | What to do |
   |---|---|
   | `FIX` | Rewrite the sentence. Recast the whole sentence rather than swap one word, following the rule's entry in `references/rules.md`. Leave it only if the match is inside a quotation, a proper name, or a term of art, or the word is being mentioned rather than used (*the word "very"*); record why. |
   | `REVIEW` | Read the sentence. If it breaks the rule, rewrite it as for FIX. If it does not (the passive keeps the topic as subject, the series has two terms, *very* is literal), leave it and record "kept: <reason>". |
   | `V-1918` | Only appears with `--strict`. Apply it as REVIEW. |

3. **Re-run the checker** on the edited file. Repeat until it reports `0 FIX` and every remaining REVIEW hit has a recorded reason.

4. **Work the judgement checklist** below on every paragraph, in order. These rules cannot be grepped.

5. **Report** in the fixed format at the end of this file.

## Judgement checklist

For each paragraph, answer each question yes or no. Every "no" is an edit.

1. **Rule 8.** Does the paragraph cover exactly one topic? If it covers two, split it. If it is one sentence and not a transition, merge or develop it.
2. **Rule 9.** Does the first sentence state the topic? Does the last sentence reinforce it or state a consequence, rather than trail off on a digression or minor detail?
3. **Rule 12.** Is every general claim backed by at least one specific, concrete instance? Replace vague phrases ("a period of unfavorable weather") with the concrete fact ("it rained every day for a week").
4. **Rule 13.** Could any sentence be removed without loss? Could a run of short sentences telling one idea step by step become one sentence? Cut or combine.
5. **Rule 15.** Are items of equal weight (list items, paired clauses, *either/or*, *not only/but also*) in the same grammatical form?
6. **Rule 16.** Is each modifier next to the word it modifies (*only*, *not all*)? Does each relative pronoun follow its antecedent? Is the subject kept close to its verb?
7. **Rule 17.** In a summary, is one tense used throughout, with the source named once rather than "he said" repeated?
8. **Rule 18.** Does each important sentence end on its new or emphatic element?
9. **Rule 3.** Is every parenthetic expression enclosed by a pair of commas, never one?
10. **Rule 7.** In every sentence that opens with a phrase, is the subject right after the comma the one doing the action?

## The rules

Rule numbers are Strunk's. The checker's tags match them.

**II. Elementary rules of usage**

1. Form the possessive singular by adding *'s*, whatever the final consonant (*Charles's*).
2. In a series of three or more with one conjunction, put a comma after each term but the last.
3. Enclose parenthetic expressions between commas; never use just one of the pair.
4. Put a comma before a conjunction that introduces a co-ordinate clause.
5. Do not join independent clauses with a comma; use a semicolon or two sentences.
6. Do not break sentences in two; do not use a period where a comma belongs.
7. An opening participial phrase must refer to the grammatical subject.

**III. Elementary principles of composition**

8. One paragraph to each topic.
9. Begin each paragraph with a topic sentence; end it in keeping with the beginning.
10. Use the active voice. Keep the passive where the receiver of the action is the topic; never stack one passive on another.
11. Put statements in positive form (*forgot*, not *did not remember*).
12. Use definite, specific, concrete language.
13. Omit needless words (*whether*, not *the question as to whether*; never *the fact that*).
14. Avoid a run of loose sentences (clause, *and* / *but* / *which* clause).
15. Express co-ordinate ideas in similar form.
16. Keep related words together.
17. In summaries, keep to one tense.
18. Place the emphatic words of a sentence at the end.

**IV. Matters of form**: figures for dates and serial numbers; punctuation around parentheses; how to introduce quotations; references in parentheses or footnotes; word division at line end; titles in italics. Details in `references/rules.md`.

**V. Words and expressions commonly misused**: about sixty entries (*all right*, *different than*, *due to*, *data*, *factor*, *feature*, *however* at the start, *interesting*, *less* for *fewer*, *like* for *as*, *literally*, *one of the most*, *respectively*, *very*, *while* for *and*, *whom* for *who*, and more). The checker covers most; the full table is in `references/rules.md`.

**VI. Spelling**: no unaccepted simplified spellings (*tho*); the 1918 list of commonly misspelled words is in `references/rules.md`.

### Dated rules

A few 1918 rules no longer match standard usage: *shall* for the first-person future, *should* for the first-person conditional, the ban on split infinitives, *to-day* and *any one* spellings, *can* never meaning *may*, and a singular *he* for *everybody* or *anyone*. Apply them only in `--strict` mode or when the user asks. Never apply the 1918 *they* rule to rewrite a singular *they* that refers to a person.

## Self-check

Before handing the text back, confirm:

- [ ] `scripts/check.mjs` was run on the final text and reports `0 FIX`.
- [ ] Every remaining REVIEW hit has a one-line "kept" reason.
- [ ] All ten checklist questions were answered for every paragraph.
- [ ] No rewrite changed the meaning. Where a rewrite guessed at intent (Strunk's own warning under Rule 11), the guess is flagged to the user.

## Report format

```
Checker: <n> FIX fixed, <n> REVIEW fixed, <n> REVIEW kept
Kept:
- <line> [<rule>] <reason>
Checklist edits:
- <paragraph line> Rule <n>: <what changed>
Flagged for the user:
- <anything where intent had to be guessed, or "none">
```

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools; the checker uses only Node built-ins.

## Sources

- William Strunk Jr., *The Elements of Style* (1918). Public domain. Text used: Project Gutenberg eBook #37134, https://www.gutenberg.org/ebooks/37134 (transcribed from the Harcourt, Brace and Howe printing of the 1918 text). Also available at https://www.bartleby.com/141/. Only this 1918 text is used. Later editions revised by E. B. White and others are under copyright and are not used.

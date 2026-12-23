## What it does

Reviews a finished piece against the anatomy its form should have, and suggests edits that keep the writer's voice. It measures the piece, works out its type, tags what every sentence does, builds the anatomy that type would have at that length, and compares the two row by row: sentence length, paragraph size, sections, the mix of sentence jobs, and how many sentences judge instead of inform.

The comparison is done by a script, and the tagging is done by a fresh subagent that never sees the suggested anatomy. Two reviews of the same tags give the same gaps, and the tags are not bent towards the answer.

## When to use it

Type `/anatomy-review`, or the agent uses it automatically when a task fits. Use it when a draft reads like AI, editorialises, feels the wrong shape for its type, or needs a structural edit that should still sound like its writer. To plan a piece before it is written, use [writing-anatomy](./writing-anatomy.md) instead.

## Prerequisites

The [writing-anatomy](./writing-anatomy.md) skill, which holds the job definitions, the measured forms and the anatomy builder. [no-claudisms](./no-claudisms.md) is optional: without it the word tell is skipped.

## The review

| Step | What happens |
|---|---|
| Measure | `measure.mjs` counts words, sentences, paragraphs and headings, and records the writer's voice: sentence length range, contractions, "I", "we" and "you", usual openers |
| Tag | A subagent gives every sentence one job (FACT, CLAIM, VERDICT and so on) |
| Type | writing-anatomy ranks its measured forms by distance from the piece; a far match is confirmed by reading, or reported as "no measured form fits" |
| Suggest | writing-anatomy builds the anatomy for that form and length |
| Compare | `diff.mjs` lists each gap as OK, MINOR or MAJOR, and names every judging sentence by paragraph and sentence number |
| Change | One edit per gap: judgement first, then structure, then the job mix |

## Slop, and the facts behind it

Every review also grades five **slop tells** that hold for any form, set from a study of ten real pieces and eleven publicly known AI-written ones. **Voice slop** (a model writing as a writer) judges as it goes: more than 3.7 verdicts per 1,000 words, paragraphs that end on a verdict, overtures, and a sentence job that changes almost every line. **Template slop** (content-farm output) is flat: sentence lengths that barely vary. **Word slop** is what [no-claudisms](./no-claudisms.md) catches in your own writing ("delve", "embark", "journey", stock phrases), turned round to spot it in someone else's: the review runs that skill's validator on the piece and grades the hit rate. None of the real pieces trips any of the three; every AI piece long enough to judge trips at least one.

That is why the review also lists every sentence with a number, a name, a quote or a citation, and checks each against a source. The famous AI failures (books that do not exist, a wrong film order, a garbled obituary) were facts that no structure check can see. The lines and the evidence are in [tells.md](../../skills/writing/anatomy-review/references/tells.md).

## Keeping the voice

Edits touch only the sentences a gap points at. Surviving sentences keep the writer's words, and rewrites stay inside their sentence length range, person and contractions. Missing facts become questions for the writer, never invented numbers. When the edits are applied, `measure.mjs --baseline` compares the revision's voice with the original's and prints `DRIFT` for anything that moved too far.

## Common questions

**What if my piece is not one of the measured forms?**
The review says "no measured form fits" and why. It still checks the rows that hold for any form: verdicts, overtures, and paragraphs that end on a verdict.

**Is a slop flag proof that AI wrote it?**
No. The tells describe how the piece is built, and the lines were set on a small study. A human can write flat or preachy prose, and two real pieces sit right on a line. Read the flagged rows as "this is how slop is built", not "a model wrote this".

**Will it rewrite my whole draft?**
No. A sentence no gap points at stays exactly as written. Most stay.

## It's working if

- The report says which kind of slop the piece is (voice, template, word), if any, and which tells fired.
- Every number, name and quote in the piece comes back marked ok, wrong or unverified.
- The report names each judging sentence by paragraph and sentence number.
- Each change cites the gap it fixes.
- After applying, `measure.mjs --baseline` prints no `DRIFT` and the `RESULT` line has fewer major gaps.

## Where it fits

The reverse of [writing-anatomy](./writing-anatomy.md): that one plans a piece, this one reviews one. Run [no-claudisms](./no-claudisms.md) after it for word-level tells, since this review works on what sentences do, not on the words in them.

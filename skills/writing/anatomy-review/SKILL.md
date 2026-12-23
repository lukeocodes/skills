---
name: anatomy-review
description: "Review any piece of writing against the anatomy its form should have: measure its length and type, tag what every sentence does, compare that with a suggested anatomy for the same form and length, flag AI slop (voice slop that judges as it goes, template slop with flat rhythm, word slop counted with no-claudisms' validator), list every checkable claim for fact-checking, and suggest changes that keep the author's voice. Scripts do the measuring and the comparison; a fresh subagent tags the sentences without seeing the suggestion. Use when the user asks to review, audit, diagnose or tighten a draft's structure, asks whether a piece is AI slop or why it reads like AI or editorialises, asks whether it has too many verdicts, the wrong mix of sentences, or the wrong shape for its type, or wants a structural edit that keeps the writer's voice."
---

# Anatomy review

Reverse of writing-anatomy. Take a finished piece, find its **current anatomy** (what each sentence does, how the paragraphs and sentences are built), set it beside the **suggested anatomy** for its form and length, and turn each gap into a change. The comparison is a script, so two runs on the same tags give the same gaps. It also grades the **slop tells** that hold for any form, and lists every sentence a reader could fact-check; [references/tells.md](references/tells.md) has the lines and the evidence for them. Changes keep the author's voice: their words, their sentence habits, their person.

## Procedure

Every review runs steps 1 to 5, even when the user asks one narrow question ("which sentences editorialise?", "is this slop?"): the answer comes from `diff.mjs`'s rows and `FLAG` lines, not from reading the piece. Scripts resolve their own paths; call them with `node`. Work in a scratch folder. If the piece was pasted, save it there as a file first.

1. **Measure.** `node scripts/measure.mjs <file> --out units.json`. It prints `WORDS`, `FEATURES` and `VOICE` lines and writes every sentence to `units.json` with an empty `fn`. Exit 2 with "no sentences found" means the file has no prose: tell the user and stop.

2. **Tag the current anatomy, blind.** Call the Skill tool with "writing-anatomy" to load it; its folder holds `references/jobs.md`, the job definitions. Start a subagent with a fresh context window and give it only this: the path to `units.json`, the path to that `jobs.md`, and the instruction "Read jobs.md. Fill `fn` for every unit whose `fn` is null with one job code, following its tie order. Save the result as `tagged.json` beside `units.json`." The subagent never sees a suggested anatomy, which is what keeps the tags honest. Without a subagent tool, tag it yourself now, before step 3 exists.

3. **Find the type.** With writing-anatomy loaded, run its `node scripts/anatomy.mjs --match units.json`.

   | Nearest distance | Do |
   |---|---|
   | under 2 | Take that form. |
   | 2 to 3.5 | Read the piece and take the nearest form that fits it; say in one line why. |
   | over 3.5, or the piece is a kind no form covers (docs, FAQ, recipe, changelog) | Take the nearest form, and report `TYPE: no measured form fits` with the reason. Only the judgement rows (VERDICT, OVERTURE, paragraphs ending on a verdict) count as findings then. |

   A form the user names wins over the match.

4. **Suggest an anatomy.** Run writing-anatomy's `node scripts/anatomy.mjs --form <form> --words <WORDS from step 1> --json --out suggested.json`, adding any setting the user asked for.

5. **Compare.** First the word-level tells: call the Skill tool with "no-claudisms" and run its `node scripts/validate.mjs <file> > claudisms.txt` on the original piece (exit 1 there just means it found hits). Then `node scripts/diff.mjs --tags tagged.json --suggested suggested.json --claudisms claudisms.txt`. If no-claudisms is not installed, drop `--claudisms` and report `CLAUDISMS: not run`.

   | Result | Do |
   |---|---|
   | `TAG p<n> s<n>: ...` lines | Send those units back to the tagger (or tag them), then run step 5 again. |
   | Rows, `FLAG`, `CHECK` and `SLOP:` lines, `RESULT: <n> major, <m> minor` | Continue. Exit 1 here just means there are MAJOR rows. |
   | exit 2 or 3 | Fix what the message names. |
   | exit 4, `LIMITATION: ...` | Tell the user that line and stop. |

6. **Check the facts.** Every `CHECK` line is a sentence with a number, a name, a quote or a citation. Check each against a primary source (a link, the cited document, the person quoted). Mark it `ok <source>`, `wrong <what the source says>`, or `unverified`. A `wrong` line becomes a change; an `unverified` one goes in `ASK`. Slop's worst failures were facts the structure rows cannot see, so no `CHECK` line is skipped.

7. **Write the changes.** One change per gap, MAJOR rows first, in this order:
   1. **Judgement.** For each `FLAG` beyond the budget, and for each voice tell that fired: cut it, or replace it with the fact it stood in for. If the anatomy allows a verdict, keep the author's strongest one and move it to the anatomy's place.
   2. **Words.** For each claudism hit in `claudisms.txt`, use the replacement that hit line gives (`instead: ...`), and change only the words it names.
   3. **Structure.** Split, merge or move sentences and paragraphs for the length, paragraph and section rows. A template tell (flat rhythm) is fixed here: split a long sentence or join two short ones until lengths vary, using the author's words.
   4. **Job mix.** A job that is short of budget becomes a slot: name what it needs ("a named example for p4") and ask the author. Facts, numbers, names and quotes come from the author or a cited source.

   Every change keeps the **voice**: the author's own words wherever a sentence survives, their sentence length range, person, contractions and usual openers from the `VOICE` line. Reword only the sentence a row points at. Sentences no row points at stay exactly as written. If the author is the user and the my-voice skill is installed, call the Skill tool with "my-voice" before rewording.

8. **Report** in exactly this format:

   ```
   TYPE:       <form> (distance <d>; next <form> <d>) | no measured form fits: <why>
   LENGTH:     <words> words, <sentences> sentences, <paragraphs> paragraphs
   RESULT:     <n> major, <m> minor
   SLOP:       <voice, template and/or word | none | too short to judge>, from <the tell rows that fired>
   CLAUDISMS:  <n> hits (<n> per 1k): <check names> | not run
   GAPS:
     <SEVERITY> <measure>: suggested <s>, current <c>
   CHANGES:
     1. [<measure or claudism check>] p<n> s<n>, <cut | replace | move | split | merge>: "<before>" -> "<after>"
   FACTS:      <n> checked: <n> ok, <n> wrong, <n> unverified
     <ok | wrong | unverified> p<n> s<n>: <claim> (<source or what it says>)
   VOICE KEPT: <the VOICE markers every change keeps>
   ASK:        <numbered questions for facts the changes need> | none
   ```

9. **Apply, when asked.** Write the revised piece to a new file. Run `node scripts/measure.mjs <revised> --baseline units.json`: each `DRIFT` line names a voice marker that moved too far, so revert the wording behind it. Then repeat steps 1, 2 and 5 on the revision and report the new `RESULT` line beside the old one.

Done when every MAJOR row and every `wrong` or `unverified` fact has a change or a question in `ASK`, and, if applied, `measure.mjs --baseline` prints no `DRIFT`.

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools.
- The writing-anatomy skill, for the job definitions, the form match and the suggested anatomy.
- The no-claudisms skill, for the word-level tells. Without it the review runs and reports `CLAUDISMS: not run`.
- Paths given to the scripts must be inside the current, home or temp folder.

## Sources

- George D. Gopen and Judith A. Swan, "The Science of Scientific Writing", *American Scientist* 78 (1990): https://www.americanscientist.org/blog/the-long-view/the-science-of-scientific-writing (paraphrased). The stress position at the end of a sentence, used when a change moves new information.

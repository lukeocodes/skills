---
name: writing-formula
description: "Shape a whole article or page so it serves one reader: pick a content type (news or update recap, opinion or thought piece, announcement or launch, FAQ page, case study), lay out its required sections in order, answer first, back claims with concrete evidence, place the single verdict deliberately, and stop when done. Ships scripts that scaffold the sections and check a draft's structure. Use when drafting, outlining, restructuring, or reviewing a blog post, newsletter, recap, opinion piece, launch post, FAQ page, or case study, or when the user says a draft buries the point, rambles, has no clear structure, ends weakly, or keeps editorialising."
---

# Writing formula

A piece works when one reader gets the answer to one question fast, sees the evidence for it, and is let go when the piece is done. This skill fixes the shape of the whole piece. It does not cover word choice or sentence style.

Content types live in one file, [references/types.tsv](references/types.tsv): each type, its sections in order, how many of each, word and sentence ceilings, and the job of each section. The scripts read the same file. Print it as a table with `node scripts/scaffold.mjs --table`.

## Procedure

Run these in order. Scripts resolve their own paths; call them from anywhere with `node`. Each script exits 0 when clean, 1 on findings, 2 on a usage error, 3 on a runtime error, and 4 with a `LIMITATION:` line when this environment cannot run it; on 4, tell the user that line and stop.

1. **Brief.** Before drafting, write this block and show it to the user if anything in it is a guess:

   ```
   READER:   <one person, with what they already know>
   QUESTION: <the one question they came with>
   ANSWER:   <the answer, in one sentence>
   TYPE:     <one of: scaffold.mjs --list>
   ```

   No single reader or no single question means the piece is two pieces. Say so and split it. If no type fits, say so and do not force one.

2. **Scaffold.** `node scripts/scaffold.mjs <type> --out draft.md`. It prints each section with a `<!-- role: NAME -->` marker line and its job. Keep every marker. Duplicate a marker block for repeating sections (`1+`, `2+`). Delete optional (`0-1`) blocks you do not need.

3. **Anatomy, when asked for.** When the user wants control below the sections (which jobs the sentences do, how many verdicts, how long the sentences run), call the Skill tool with "writing-anatomy" and give it the brief and the type. The scaffold sets the sections; the anatomy sets the sentences inside them.

4. **Draft** to the rules below, replacing every `[...]` placeholder.

5. **Check.** `node scripts/check-structure.mjs draft.md <type>`. Fix every `FAIL` and re-run until `RESULT: pass`. For each `WARN verdict-like ending`, either add the fact the sentence was standing in for or cut the sentence; leave it only if it already states something checkable.

6. **Review** the judgement items in the self-check below and report them in its format.

7. **Publish copy.** `node scripts/strip-roles.mjs draft.md --out final.md` removes the markers.

## Rules

1. **One reader, one question.** Write for the reader in the brief and nobody else. Material for a second audience goes in a separate piece.
2. **Answer first.** The opening section (`lead`, `thesis`, `summary`, or the first sentence of each FAQ answer) gives the answer before any background. Background, history and method come later or not at all. The opening has a word ceiling in `types.tsv`; the script enforces it.
3. **Most important first, then taper.** Order sections and the points inside them by how much they matter to the reader, so the piece can be cut from the bottom without losing the point.
4. **Each section does its job and only its job.** The job column says what belongs. A fact that serves no section's job is cut, not parked.
5. **Evidence over assertion.** Every claim in a body section is backed by something the reader could check: a number with its unit and date, a named thing, a link to the primary source, a direct quote. A claim with nothing behind it is cut or sourced.
6. **One verdict, placed deliberately.** A verdict is a sentence that tells the reader what to think rather than adding information. Types with a required `verdict` section (`news-recap`, `opinion`, `case-study`) hold exactly one, there, as one sentence. In `announcement` and `faq` the `verdict` section is optional: include it only when the facts do not already make the judgement plain, and otherwise leave it out so the facts carry the piece.
7. **Body paragraphs end where the information ends.** The last sentence of a body paragraph adds a fact. If it only comments on the facts above it, delete it.
8. **Stop when done.** The last section in `types.tsv` is the last thing in the piece. No recap, no restated thesis, no trailing section after the ending.

## Self-check

Report in exactly this format after step 5 passes:

```
STRUCTURE: pass (check-structure.mjs <type>, <n> warn reviewed)
READER:    <from the brief> | drifted: <where>
ANSWER:    <the opening's answer sentence, quoted>
EVIDENCE:  none missing | <claim, line> without a checkable specific
VERDICT:   <the verdict sentence, quoted> | none (optional and left out)
CUTS:      none | <section or paragraph> serves no section job
```

Anything other than `none` in EVIDENCE or CUTS is fixed before handing back, unless the user decides otherwise.

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools.
- `--out` writes UTF-8 on every shell. Prefer it over `>`, which Windows PowerShell 5.1 writes as UTF-16.

## Sources

- Purdue OWL, "The Inverted Pyramid": https://owl.purdue.edu/owl/subject_specific_writing/journalism_and_journalistic_writing/the_inverted_pyramid.html (all rights reserved; paraphrased). Most fundamental information in the lead, remaining details from most to least important.
- Nielsen Norman Group, Amy Schade, "Inverted Pyramid: Writing for Comprehension" (2018): https://www.nngroup.com/articles/inverted-pyramid/ (copyrighted; paraphrased). Readers can stop at any point and keep the main point; the piece can be trimmed from the end.
- US Army, AR 25-50 "Preparing and Managing Correspondence" (17 May 2013), para 1-36: https://web.archive.org/web/20250317140055/https://home.army.mil/wood/application/files/3015/5751/8343/AR_25_50_Army_Correspondence.pdf (US government work). Main point at the beginning ("bottom line up front"); writing understood in a single rapid reading.
- Will Larson, "Notes on The Pyramid Principle" (2018), a public summary of Barbara Minto's *The Pyramid Principle*: https://lethain.com/pyramid-principle/ (paraphrased). Give the summarising idea before the ideas it summarises; situation, complication, question as the frame for an argument.
- GOV.UK content and publishing guidance, "Write content to meet user needs" and "Create a clear structure for your content": https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/meet-user-needs/ and https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-structure/ (Open Government Licence v3.0). Identify the user need first and publish only what meets it; frontload, then taper.
- Digital.gov plain language guide (carried forward from PlainLanguage.gov), "Write for your reader" and "Organize": https://digital.gov/guides/plain-language/principles/write-for-reader and https://digital.gov/guides/plain-language/principles/organize (US government work). Write for a specific audience, keep separate audiences separate, put the most important information and the bottom line first.

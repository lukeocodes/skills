---
status: accepted
date: 2026-12-23
decision-makers: Luke Oliff
---

# Anatomy presets are counts from a tagged corpus, shipped without the texts

## Context and Problem Statement

`writing-anatomy` sets a budget of sentence jobs, a sentence length and a paragraph shape for each form. Those starting numbers need a source. Where do they come from, and what of that source ships in the repo?

## Decision Drivers

* A budget should start from how a form is actually written, not from a guess.
* Most of the source pieces are under copyright, and this repo is public.
* Anyone reading a preset should be able to see what it was measured from.

## Considered Options

* Counts from tagging every sentence of named pieces, shipped as numbers only
* Ship the tagged sentence files with the skill
* Hand-written presets with no measurement

## Decision Outcome

Chosen option: "Counts from tagging every sentence of named pieces, shipped as numbers only". Every sentence of ten pieces (a short story, three news reports, a blog post, a white paper, a speech, an essay, a press release, a letter) was given one job from `references/jobs.md`. `references/presets.json` holds only the resulting counts and rates per form. `SKILL.md` names each source piece in its `## Sources` section.

We rejected shipping the tagged files, because each line carries the opening words of a copyrighted sentence, and the counts are all the script reads.

We rejected hand-written presets, because the point of the skill is that a budget starts from measured writing, and a guess would carry the same habits the skill exists to correct.

### Consequences

* Good, because each preset can be traced to a named piece.
* Good, because the repo holds no source text.
* Bad, because each form rests on one piece (news on three), tagged by one reader, so a preset describes that piece more than the whole form.
* Bad, because adding or re-measuring a form means tagging a new piece outside the repo and regenerating `presets.json` by hand.

### Confirmation

`test/writing-anatomy/anatomy.test.mjs` checks that every preset has the fields the builder reads.

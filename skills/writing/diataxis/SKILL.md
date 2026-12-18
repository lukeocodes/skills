---
name: diataxis
description: "The four documentation modes of Diátaxis (tutorial, how-to guide, reference, explanation): classify which mode a docs page is, write a page correctly for its mode, split a page that mixes modes, and grow a docs set around the four. Ships a classifier and a per-mode checker. Use when writing, reviewing, restructuring, or auditing documentation; when the user mentions Diátaxis or Diataxis, 'tutorial vs how-to', 'what kind of doc is this', 'docs structure', 'information architecture', 'reference docs', 'explanation page', 'concept page', 'getting started guide', 'this page does too much', or 'split this doc'; or before creating a new docs page."
---

# diataxis

Documentation comes in four modes, each serving a different reader need. A page should be one mode. Most docs problems come from pages that blur two.

| Mode | Serves | Reader's question | Form |
|---|---|---|---|
| Tutorial | study, through action | "Can you teach me to ...?" | a lesson |
| How-to guide | work, through action | "How do I ...?" | directions to a goal |
| Reference | work, through knowledge | "What is ...?" | austere description |
| Explanation | study, through knowledge | "Why ...?" | discussion |

Fuller rules per mode, the tutorial/how-to and reference/explanation distinctions, and how to work on a whole docs set are in [references/modes.md](references/modes.md). Read the section for the mode you are writing before you write it.

## The compass

Two questions place any page, section, paragraph, or sentence:

1. **Action or cognition?** Does the content tell the reader what to *do* (action), or what to *know* (cognition)?
2. **Acquisition or application?** Does it serve the reader's *study* (acquiring skill) or their *work* (applying skill)?

| | Acquisition (study) | Application (work) |
|---|---|---|
| **Action** | tutorial | how-to guide |
| **Cognition** | explanation | reference |

## Pick the task, then follow its procedure

| The user wants to ... | Procedure |
|---|---|
| know what kind of page this is, or review a page | A. Classify |
| write a new page or rewrite one | B. Write |
| fix a page that does too much | C. Split |
| organise or improve a whole docs set | D. Grow a docs set |

Scripts live in this skill's `scripts/` folder. Run them with `node <this-skill-dir>/scripts/<name>.mjs`. They read Markdown; save other formats as Markdown first.

### A. Classify

1. Run `node scripts/classify.mjs <page.md>`. It prints one row per H2 section and a `PAGE` row: signal counts for each mode, a `VERDICT`, and a `FLAG`.
2. For the page, and for every section the script marks `MIXED`, `action-unsure`, or `unclear`, answer the compass questions yourself, quoting the sentence that decides each answer. The script counts words; the compass decides.
3. If your answer and the script's verdict differ, your compass answer wins. Note the disagreement in the report.
4. Report in this format:

```
Page: <path>
Script verdict: <verdict> <flag>
Compass: <action|cognition> ("<quote>") + <acquisition|application> ("<quote>") = <mode>
Sections out of mode:
- <section> (line <n>): <mode it actually is>
Next action: <one concrete change, or "none">
```

### B. Write

1. Fix the mode before writing. Answer the two compass questions about the reader's need and write the answers down. If you cannot answer, ask the user who the reader is and whether they are learning or doing a job.
2. Write to the mode's checklist below.
3. Run `node scripts/check-mode.mjs <mode> <page.md>`. Handle every finding:

   | Level | What to do |
   |---|---|
   | `FIX` | Change the page. |
   | `MISSING` | Add what is missing. |
   | `REVIEW` | Read the line. If it breaks the mode, move or cut it (see C). If not, keep it and note why. |

4. Run `classify.mjs` on the result. The `PAGE` verdict must be the mode you chose, with no `MIXED` flag. If not, go back to step 2.

**Tutorial checklist**
- [ ] Opens by saying what we will build or do; never "you will learn".
- [ ] Written as "we"; steps are concrete and in a single line, with no options or alternatives.
- [ ] Every step produces a visible result, and the page says what that result looks like.
- [ ] Points out what to notice; flags known ways it goes wrong.
- [ ] Explanation cut to one clause per step, with a link out.
- [ ] Works for every reader every time; tested end to end.
- [ ] Ends by naming what the reader has accomplished.

**How-to guide checklist**
- [ ] Title is "How to <specific goal>".
- [ ] Opens with the problem or task it solves.
- [ ] Assumes a competent reader; no teaching.
- [ ] Steps are actions in a meaningful order; forks are written "if you need X, do Y".
- [ ] Covers what can go wrong in real use.
- [ ] Starts and stops at sensible points; links to reference for options and to explanation for "why".

**Reference checklist**
- [ ] Describes only: no steps, no opinion, no "why", no narrative "we".
- [ ] Every entry of a kind uses the same headings, fields, and order.
- [ ] Structure mirrors the product's structure.
- [ ] Short usage examples present.
- [ ] Stated with authority; warnings as rules ("must", "must not").

**Explanation checklist**
- [ ] Title reads naturally with "About" in front.
- [ ] Bounded by a "why" question, stated or implied.
- [ ] Gives context: design decisions, history, constraints, connections to other topics.
- [ ] Weighs alternatives and admits perspective.
- [ ] No procedures and no option tables; links to them instead.

### C. Split a mixed page

1. Run `classify.mjs`. Every section with a verdict different from the page's, or flagged `MIXED`, is a candidate.
2. Go through the page paragraph by paragraph (and list or table by list or table). Apply the compass to each and label it T, H, R, or E. Write the labels down as a list of line ranges.
3. Decide which mode the page keeps: the one that matches its title and the reader who arrives at it. If the title fits none, retitle per the naming rules (How to ..., About ..., or the name of the thing described).
4. Move every block of another mode into a page of that mode. Add to an existing page of that mode if one covers the topic; otherwise create one, titled by the naming rules.
5. Leave a link where each block was. In a tutorial, keep at most one clause of explanation before the link ("we use X because it is safer"). In a how-to, replace option tables with a link to the reference.
6. Run `check-mode.mjs` on the kept page and every new or changed page, with each page's mode. Run `classify.mjs` on each. Repeat until every page has a single verdict and no FIX or MISSING findings.
7. Report:

```
Kept: <path> as <mode>
Moved:
- lines <a-b> (<mode>) -> <path> (new|existing)
Links added: <n>
Checks: <page>: classify <verdict>, check-mode <n> FIX/MISSING
```

### D. Grow a docs set

1. Do not create empty tutorial, how-to, reference, and explanation sections up front.
2. Work in a loop on small pieces: pick one page or paragraph (the one in front of you will do), classify it (A), choose the single change that best improves it for its mode, make it (B or C), commit, repeat.
3. When several pages of one mode accumulate around a topic, group them under a heading for that mode. Structure appears as pages are fixed; it is not imposed first.
4. Make sure every page links to its neighbours in the other modes on the same topic.

## Self-check

- [ ] Each page you touched has a mode, decided by the two compass questions, with quotes.
- [ ] `classify.mjs` shows a single verdict and no `MIXED` flag for each page you touched.
- [ ] `check-mode.mjs` shows `0 FIX or MISSING` for each page you touched.
- [ ] Every kept REVIEW finding has a reason.
- [ ] Nothing was deleted when splitting; every moved block is reachable by a link.

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools; the scripts use only Node built-ins.

## Sources

- Daniele Procida, *Diátaxis*, https://diataxis.fr. Licensed under Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/ (licence confirmed in the site's source repository, https://github.com/evildmp/diataxis-documentation-framework). Pages used: Start here (/start-here/), Tutorials (/tutorials/), How-to guides (/how-to-guides/), Reference (/reference/), Explanation (/explanation/), The compass (/compass/), The map (/map/), Diátaxis as a guide to work (/how-to-use-diataxis/), The difference between a tutorial and how-to guide (/tutorials-how-to/), The difference between reference and explanation (/reference-explanation/).
- This SKILL.md, `references/modes.md`, and the signal lists in `scripts/` paraphrase and adapt that material (condensed, reworded, turned into checklists and scripts). The derived material is shared under CC BY-SA 4.0.

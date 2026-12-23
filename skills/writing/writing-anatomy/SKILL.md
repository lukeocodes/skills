---
name: writing-anatomy
description: "Design a piece's anatomy at sentence level and turn it into a prompt for a writing agent: a budget of sentence jobs (fact, claim, example, mechanism, verdict...), sentence length and variety, paragraph shape, sections, quotes, questions, where the answer and the one verdict go, sized to a word count and started from forms measured sentence by sentence (story, news, blog post, white paper, speech, essay, press release, letter). Ships a script that prints the prompt, and the prompt makes the writer ask for or research missing facts before drafting. Use when the user wants a writing prompt or brief for an agent, asks to design or tune an anatomy, sentence budget or verdict count, says a draft judges in every paragraph or has the wrong mix of sentence types, or when writing-formula hands off for sentence-level control."
---

# Writing anatomy

An **anatomy** is the plan of a piece from the whole down to the sentence: its parts, how many paragraphs, how long the sentences run, and a **budget** of sentence jobs. Each sentence does one job. The presets come from real pieces in which every sentence was tagged with its job, so a budget starts from how that form is actually written. The script turns an anatomy into a prompt an agent can follow.

Job definitions, the tests for VERDICT and OVERTURE, and the order for settling a tie are in [references/jobs.md](references/jobs.md). Read it before you check a draft against a budget.

## Procedure

The script resolves its own paths; call it from anywhere with `node`.

1. **Pick the form.** `node scripts/anatomy.mjs --list` prints the measured forms. Take the one the user named. For an existing piece measured by anatomy-review, `node scripts/anatomy.mjs --match <units.json>` ranks the forms by distance from it. When writing-formula handed off, map its type:

   | writing-formula type | form |
   |---|---|
   | `news-recap` | `news` |
   | `opinion` | `essay`, or `blog` for a post in the first person |
   | `announcement` | `release` |
   | `case-study` | `paper` |
   | `faq` | none: say no measured form fits, and stop |

2. **Gather the inputs.** Length in words, subject, reader, and the reader's one question. Take what the user or writing-formula's brief already gave. Ask once, in one message, for anything missing. Leave a field empty only if the user says to: the prompt then carries a `[PLACEHOLDER]` for it.

3. **Set the knobs the user asked for.** Every other value comes from the form's preset at that length. `node scripts/anatomy.mjs --bounds --words N` shows the limits at a length. Flags: `--sections --paragraph --length --variety --inform --argue --act --voice --quotes --questions --verdicts` (numbers), `--verdict-place end|open|quote`, `--answer first|para|end`, `--ending stop|verdict|act|coda`, `--close fact|turn|free`, `--overture`, `--fragments|--no-fragments`, `--you|--no-you`, `--we|--no-we`.

4. **Run it.** `node scripts/anatomy.mjs --form <id> --words <n> --subject "..." --reader "..." --question "..." [knobs] --out prompt.md`. Add `--json` to get the numbers and budget as well.

   | Result | Do |
   |---|---|
   | exit 0 | Continue. |
   | `NOTE: <knob> <asked> -> <used> (<limit>)` | Tell the user each value that was clamped and why, in one line each. |
   | exit 2 | Fix the flag the message names and run again. |
   | exit 3 | Report the error line to the user and stop. |
   | exit 4, `LIMITATION: ...` | Tell the user that line and stop. |

5. **Deliver.** Two branches:
   - **The user wants the prompt.** Give them the contents of `prompt.md` in one fenced block, ready to copy, and the clamp notes above it.
   - **The user wants the piece.** Follow `prompt.md` as your own instructions, section by section. Section 5 stops you before drafting until every slot is filled or the user has agreed what to drop. Section 6 ends on a budget table; check each row against [references/jobs.md](references/jobs.md) before you hand the draft over.

Done when the user has the prompt, or a draft whose budget table is within 20% on every job and has no verdict or overture beyond the anatomy.

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools.
- `--out` writes UTF-8 on every shell, and only inside the current, home or temp folder.

## Sources

- George D. Gopen and Judith A. Swan, "The Science of Scientific Writing", *American Scientist* 78 (1990): https://www.americanscientist.org/blog/the-long-view/the-science-of-scientific-writing (paraphrased). Readers expect old information at the start of a sentence and weight the end, the stress position.
- The presets in `references/presets.json` are counts from tagging every sentence of these pieces (numbers only, no text): O. Henry, "The Gift of the Magi" (1905); BBC News, "Osama Bin Laden, al-Qaeda leader, dead - Barack Obama" (2011); John Noble Wilford, "Men Walk on Moon", *The New York Times* (1969); "Titanic Sinks Four Hours After Hitting Iceberg", *The New York Times* (1912); Paul Graham, "Do Things that Don't Scale" (2013); Satoshi Nakamoto, "Bitcoin: A Peer-to-Peer Electronic Cash System" (2008); Abraham Lincoln, the Gettysburg Address (1863); George Orwell, "Politics and the English Language" (1946); Apple, "Apple Reinvents the Phone with iPhone" (2007); Jeff Bezos, 1997 letter to Amazon shareholders.

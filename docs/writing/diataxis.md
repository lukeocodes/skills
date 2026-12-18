## What it does

Sorts documentation into the four modes of [Diátaxis](https://diataxis.fr) (tutorial, how-to guide, reference, explanation), then writes, checks, or splits pages so each one is a single mode. Two questions, the compass, place any page: does it tell the reader what to do or what to know, and does it serve their study or their work? The skill paraphrases Diátaxis and is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

A page that mixes modes is treated as a defect, not a style choice. The skill does not tidy a mixed page in place; it moves each out-of-mode block to a page of its own mode and leaves a link behind.

## When to use it

Type `/diataxis`, or the agent uses it automatically when a task fits. Use it when writing or reviewing docs pages, when a "getting started" page has turned into a manual, when reference pages keep sprouting essays, or when a docs set needs structure. It covers documentation, not articles, posts, or marketing pages.

## Prerequisites

Node 18 or newer, on Windows, macOS or Linux, for the two scripts. They use only Node built-ins. Where Node is missing or too old, a script prints a `LIMITATION:` line and exits 4, and the agent applies the compass and checklists by hand.

## The compass

| | Study (acquiring skill) | Work (applying skill) |
|---|---|---|
| **Do** (action) | tutorial | how-to guide |
| **Know** (cognition) | explanation | reference |

The skill runs four procedures off this grid:

| Procedure | What happens |
|---|---|
| Classify | `scripts/classify.mjs` scores each section for the four modes and flags `MIXED` ones. The agent then answers the compass questions with quotes, and its answer wins over the script's count. |
| Write | Pick the mode first, write to that mode's checklist, then run `scripts/check-mode.mjs <mode>` until no `FIX` or `MISSING` findings remain. |
| Split | Label every block by mode, keep the page's own mode, move the rest out, link back, and re-check every page you edited. |
| Grow a docs set | Improve one small piece at a time and add sections once pages settle, instead of creating four empty sections first. |

## Common questions

**Is a beginner page always a tutorial?**
No. Basic versus advanced is not the test. A routine task for a competent reader is a how-to guide; a lesson in an advanced skill is still a tutorial. The question is whether the reader is learning or doing a job.

**The classifier says one thing and the agent says another. Which is right?**
The agent's compass answer. The script counts phrases as a first pass; the report records the disagreement so you can check it.

**Can a tutorial explain anything at all?**
One short clause per step ("we use HTTPS because it is more secure"), then a link to the full explanation.

## It's working if

- Each page you touched names its mode, with the two compass answers quoted from the page.
- `classify.mjs` shows one verdict and no `MIXED` flag for each page.
- How-to titles start "How to", and explanation titles read naturally after "About".
- After a split, nothing was deleted: every moved block is reachable from the original page by a link.

## Where it fits

A use-it-anytime standalone for documentation. It decides which kind of page something is and what belongs on it, and leaves sentence style and the shape of non-documentation pieces to other passes.

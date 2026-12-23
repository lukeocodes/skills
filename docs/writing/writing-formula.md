## What it does

Gives a whole article or page its structure. You pick a content type, and the skill lays out that type's sections in order, each with one job, then checks the draft against that structure. The structure lives in one table, [`types.tsv`](../../skills/writing/writing-formula/references/types.tsv), which both the agent and the scripts read, so the rules the agent follows and the rules the check enforces cannot drift apart.

It works on the piece, not the sentence. It decides what goes first, what each section is for, where the one verdict sits and where the piece stops. Word choice and sentence style are out of its scope.

## When to use it

Type `/writing-formula`, or the agent uses it automatically when a task fits. Use it when you are drafting or restructuring a recap, opinion piece, launch post, FAQ page or case study, or when a draft buries its point, rambles, or keeps editorialising.

## The content types

| Type | Sections, in order |
|---|---|
| `news-recap` | lead, one or more items, verdict |
| `opinion` | thesis, context (optional), one or more evidence sections, objection, implications, verdict |
| `announcement` | lead, what changes, availability, verdict (optional), next step |
| `faq` | intro (optional), two or more questions, verdict (optional) |
| `case-study` | summary, challenge, approach, results, verdict |

Each section's job and limits are in the table itself; `node scripts/scaffold.mjs --table` prints it in full.

## Answer first, one verdict, then stop

The skill rests on these ideas:

| Idea | Rule |
|---|---|
| Answer first | The opening section answers the reader's question within a word ceiling, before any background. This is the inverted pyramid from journalism, and "bottom line up front" from US Army writing guidance. |
| One verdict | A verdict is a sentence that tells the reader what to think instead of adding a fact. Recaps, opinion pieces and case studies hold exactly one, in their verdict section. In announcements and FAQ pages it is optional, and left out unless the facts leave the judgement unclear. Every other paragraph ends on information. |
| Stop when done | The type's last section is the last thing in the piece, with no recap after it. |

## Common questions

**Why are there HTML comments in my draft?**
Each section starts with a `<!-- role: NAME -->` line. That is how the check knows which section is which without guessing from headings. `scripts/strip-roles.mjs` removes them for the publish copy.

**Why is there no tutorial or how-to type?**
Instructional documentation is a different job with its own structure. This skill covers articles and pages written to inform or persuade.

**What does it need to run?**
Node 18 or newer, on Windows, macOS or Linux. The scripts use nothing else. If something is missing, they print a `LIMITATION:` line saying what and exit 4.

**The check warns about a sentence that is fine. Is it wrong?**
Possibly. The verdict-like ending warning flags any paragraph whose last sentence has no number, name, link, code or quote. It is a prompt to look, not a failure. Only `FAIL` lines block a pass.

## It's working if

- The first two or three sentences of the piece answer the question it was written for.
- You can point at the single sentence that is the verdict, or the piece has none.
- The piece ends on its last required section, with nothing summarising it afterwards.
- `check-structure.mjs` prints `RESULT: pass`.

## Where it fits

A use-it-anytime standalone for the structure of a piece. It decides the structure and leaves voice, sentence style, and search concerns to whatever else you run on the draft. When you ask for control below the sections, it hands off to [writing-anatomy](./writing-anatomy.md), which budgets what each sentence does.

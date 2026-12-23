## What it does

Plans a piece down to the sentence and turns the plan into a prompt for a writing agent. You pick a form and a length; the skill sets how many sentences and paragraphs there are, how long the sentences run, and a budget for what the sentences do: so many facts, so many claims, so many examples, and how many verdicts. The prompt it prints tells the writer to follow that plan, and to ask you for missing facts, or offer to research them, before it drafts anything.

Its starting numbers are measured, not guessed. Every sentence of ten well-known pieces (a short story, three news reports, a blog post, a white paper, a speech, an essay, a press release and a shareholder letter) was tagged with the one job it does, and each form's preset is those counts.

## When to use it

Type `/writing-anatomy`, or the agent uses it automatically when a task fits. Use it when you want a prompt to hand a writing agent, when a draft judges in every paragraph, or when the mix of sentences feels wrong for the form. For the sections of a piece (what goes first, where the piece stops), use [writing-formula](./writing-formula.md); it calls this skill when you ask for control below the sections.

## The anatomy

An anatomy has five levels, and the script sets each one from the form and the length:

| Level | What gets set |
|---|---|
| Piece | Title, opening length, how many sections, how it ends |
| Section | Words per section, and what its first sentence does |
| Paragraph | Sentences per paragraph, the job that opens it, the job that closes it |
| Sentence | Average length, how much it varies, fragments, "you" and "I" |
| Job budget | How many sentences do each of 21 jobs, from FACT to VERDICT |

Limits move with length. At 1,200 words you get up to 4 sections and 2 verdicts, and at 300 words you get 1 of each. Ask for more and the script uses the limit and says so.

## The verdict count

A verdict is a sentence that judges what was already said and adds no fact. The measured pieces use 0 to 3.7 verdicts per 1,000 words, and only 4% of their paragraphs end on one. An AI-style article written as a control used 61.6, and ended every paragraph on one. Default: one. You can set none.

## Common questions

**Which forms are there?**
`node scripts/anatomy.mjs --list` prints them with their measured numbers: short story, three news presets (BBC 2011, NYT 1969, NYT 1912), blog post, white paper, speech, essay, press release and letter.

**Can I use it without writing-formula?**
Yes. It runs on its own, and writing-formula only calls it when you ask for sentence-level control.

**Why does the prompt stop and ask me questions?**
The anatomy has slots for facts, examples and quotes. The prompt tells the writer to list them, mark the ones it cannot fill from what you gave it, and ask or offer to research instead of making them up.

## It's working if

- The draft comes back with a table of each paragraph's sentence jobs, and the totals match the budget within 20%.
- You can point at every verdict in the piece, and there are no more than you set.
- Missing facts arrive as questions before the draft, not as invented numbers in it.

## Where it fits

A chain step after [writing-formula](./writing-formula.md), or a use-it-anytime standalone when you need a prompt for another agent. [anatomy-review](./anatomy-review.md) runs it in reverse, on a piece that already exists. Run [no-claudisms](./no-claudisms.md) on the draft it produces, because a budget controls what sentences do, not the words in them.

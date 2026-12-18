## What it does

Edits prose sentence by sentence and paragraph by paragraph against the rules in William Strunk Jr.'s 1918 *The Elements of Style*: commas and semicolons, possessives, dangling openers, one topic per paragraph, active voice, positive statements, concrete words, needless words cut, parallel form, related words kept together, emphatic endings, and the book's list of misused words.

It uses only the 1918 text, which is in the public domain. Later revised editions are not used, so rules added after 1918 are not here, and a handful of 1918 rules that modern usage has dropped (*shall* for the future, no split infinitives, *to-day*) stay off unless you ask for strict mode.

## When to use it

Type `/elements-of-style`, or the agent uses it automatically when a task fits. Use it when a draft is wordy or clumsy at the sentence level, or when someone asks to "tighten this" or "fix the commas". It leaves alone the structure of the piece as a whole, and whether it reads as machine-written.

## Prerequisites

Node 18 or newer, on Windows, macOS or Linux, for the checker. It uses only Node built-ins. Where Node is missing or too old, the checker prints a `LIMITATION:` line and exits 4, and the agent falls back to the checklist.

## Script first, then the checklist

The skill splits Strunk's rules by whether a pattern can find them.

| Kind of rule | How it is applied |
|---|---|
| Patterns a script can match (*the fact that*, *different than*, comma before *therefore*, *data is*, runs of loose sentences) | `scripts/check.mjs` flags them with the rule number. `FIX` hits get rewritten; `REVIEW` hits get read and either rewritten or kept with a reason. |
| Rules that need reading (one topic per paragraph, topic sentence first, concrete over general, parallel form, emphasis at the end) | A fixed ten-question checklist, run on every paragraph. |

The leading idea is Strunk's Rule 13: **omit needless words**. Not short sentences, but every word doing work.

## Common questions

**Does it apply the old rules about *shall*, *he*, and split infinitives?**
Not by default. Run the checker with `--strict` or ask for strict 1918 usage to see them. The skill never rewrites a singular *they* that refers to a person.

**Why did it flag a sentence that is fine?**
`REVIEW` hits are prompts, not verdicts. A passive can be right when the receiver of the action is the topic, and a two-item list needs no serial comma. The agent keeps those and says why.

**Does it work on Markdown?**
Yes. Code blocks, inline code, URLs, headings, tables, and front matter are skipped.

## It's working if

- The edit report lists each checker hit as fixed or kept, with a reason for every kept one.
- The checker ends with `SUMMARY: 0 FIX`.
- Rewrites recast whole sentences rather than swapping single words.
- Paragraphs open with their topic and end on it, not on a stray detail.

## Where it fits

A use-it-anytime standalone for sentence and paragraph mechanics. It runs on a draft whose structure is already settled, and leaves the shape of the piece, the author's voice, and search concerns to other passes.

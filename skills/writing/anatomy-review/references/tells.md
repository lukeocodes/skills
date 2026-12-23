# Slop tells

`diff.mjs` grades these rows for every piece, whatever its form. They are set from a study of ten real pieces (the writing-anatomy presets) and eleven publicly known AI-written ones, every sentence tagged with one job. Below 10 body sentences the rows report "too short to judge".

## Two kinds of slop

**Voice slop** is a model writing as a writer: it judges as it goes. It fires when two or more of these hold:

| Tell | Line | Real pieces | Voice slop |
|---|---|---|---|
| Verdicts per 1,000 words | over 3.7 | 0 to 3.7 | 4.5 and 5.1 |
| Paragraphs ending on a verdict | over 10%, at least 2 | 0% to 13% | 12% and 21% |
| Overtures per 1,000 words | over 1, at least 2 | 0 to 0.7 | 1.8 |
| Sentences doing the same job as the one before | under 30% | 30% and up | 18% and 28% |

One voice tell alone is MINOR: the Bezos letter ends 2 of 16 paragraphs on a verdict and is otherwise clean.

**Template slop** is content-farm output: facts poured into a fixed frame. It fires on one tell:

| Tell | Line | Real pieces | Template slop |
|---|---|---|---|
| Length variety (standard deviation of sentence length over the mean) | under 0.33 | 0.33 to 0.71 | 0.18 to 0.31 |

**Word slop** is the vocabulary and phrasing no-claudisms' validator catches ("delve", "embark", "journey", "showcase", stock phrases, em dashes). The review runs that validator on the piece and grades its hit rate, for pieces of 300 words or more:

| Tell | Line | Real pieces | AI pieces |
|---|---|---|---|
| no-claudisms hits per 1,000 words | over 5 | 0.9 to 3.8 | 7.6 to 31.1 |

It catches the two AI pieces the structure tells miss (the finance explainer, 7.6, and the product review, 17.9). Only four of the real pieces were checked for it (the speech, two news reports and the white paper), so this line is the least tested.

## What the tells cannot see

Template slop's famous failures were facts: books that do not exist, a wrong film order, a garbled obituary, a wrong interest figure. Two of the eleven (a finance explainer and a product review) pass every structure tell; the word tell catches them, but their famous failures were still facts. So `diff.mjs` prints a `CHECK` line for every sentence with a number, a name, a quote or a citation, and step 6 of the review checks each one against a source.

## Limits

The lines were set on the same pieces they are checked against, so treat them as a first calibration, not a proven boundary. Each real form is one piece, tagged by one reader. Two real pieces sit on a line: the press release's variety is 0.33, and the blog post's same-job share is 30%. A piece that close deserves a read before anyone calls it slop.

## Sources

Real pieces: the ten listed in writing-anatomy's `## Sources`. AI-written pieces, all public: an OpenAI model's short story posted by Sam Altman (2025); The Guardian's GPT-3 op-ed (2020); Vanderbilt Peabody College's email ending "Paraphrase from OpenAI's ChatGPT" (2023); Rep. Jake Auchincloss's House speech (2023); a Gannett LedeAI sports report (2023); MSN's Brandon Hunter obituary (2023); Gizmodo's "Gizmodo Bot" Star Wars list (2023); the Chicago Sun-Times summer reading list (2025); a Sports Illustrated AdVon review (2022); CNET Money's "What Is Compound Interest?" (2023); and the Mata v. Avianca brief (2023), human prose with invented citations, which measured as real writing.

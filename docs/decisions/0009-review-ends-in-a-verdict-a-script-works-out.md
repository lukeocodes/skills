---
status: accepted
date: 2026-12-24
decision-makers: Luke Oliff
---

# Adversarial review ends in one of seven verdicts, worked out by a script and posted only when the user picks

## Context and Problem Statement

`adversarial-review` ended in PASS, BLOCK or NEEDS-HUMAN, above a report with every piece of evidence, conjecture, dropped finding and attack. [ADR 0006](./0006-free-search-fixed-gates.md) keeps that evidence honest, but the person reading it wants to know what to do with the pull request and what to say on which line. NEEDS-HUMAN did not say what the human was needed for. And nothing in the report could go on GitHub without being rewritten. What should the review hand over, and who decides what is posted?

## Decision Drivers

* A reviewer can read it in under a minute.
* The verdict maps onto what GitHub lets a reviewer do.
* The same findings always give the same verdict.
* A review is public, under the user's name, and cannot be fully taken back.

## Considered Options

* Seven verdicts and a one-line-per-comment list, with a script that works out the verdict and posts the review
* Keep three verdicts and shorten the report
* Let the agent pick the verdict and post the review itself

## Decision Outcome

Chosen option: "Seven verdicts and a one-line-per-comment list".

The verdicts are APPROVE, APPROVE WITH COMMENTS, NEEDS INFO, REJECT: MINOR CHANGES, REJECT: QUESTIONS, REJECT: RETHINK and HOLD. The agent writes each finding as an item with a severity, and `scripts/pr-review.mjs` works the verdict out from the items. Anything that used to give NEEDS-HUMAN becomes a blocking question or a hold, so it can never turn into an approve. The report shows one line per item and only counts the nits. The full evidence goes in a file, shown when asked for.

The user picks which comments to post, by severity or by number. The pick never changes the verdict. The script checks every comment against the diff, moves the ones GitHub would refuse into the review's text, refuses to post if the pull request has moved, and sends nothing without `--send`.

We rejected keeping three verdicts, because a short report that says NEEDS-HUMAN still leaves the reader to work out what to do.

We rejected letting the agent decide and post, because the verdict would vary between runs and a wrong comment would go out under someone's name.

### Consequences

* Good, because the verdict says what to press on GitHub, and the comments are ready to post.
* Good, because reviewing a pull request by number leaves the user's checkout alone.
* Bad, because the short report hides how hard the review looked. The evidence file still has it.
* Bad, because a changed behaviour with no test gives NEEDS INFO even when a bug there would do little harm.

### Confirmation

`test/adversarial-review/pr-review.test.mjs` covers each verdict, the order and filtering of items, which lines a comment can go on, and what is sent for your own or a merged pull request.

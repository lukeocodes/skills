---
status: accepted
date: 2026-12-29
decision-makers: Luke Oliff
---

# Adversarial review opens short, drafts comments when asked, and posts only approved drafts

## Context and Problem Statement

[ADR 0009](./0009-review-ends-in-a-verdict-a-script-works-out.md) ended the review with one line per comment and a menu of what to post. The user picked from short titles, and the agent then sent comments the user had never read in full. Showing every comment and suggestion up front fixes that, and buries the user in text before they know what matters. How does the review stay quick to read, and still never post words the user has not seen?

## Decision Drivers

* The first reply says what matters most and what to do about it, and nothing else.
* The user can look into anything, in any order.
* A review is public, goes out under the user's name, and cannot be fully taken back.
* A comment sounds like the person it is posted as.

## Considered Options

* A conversation: a short report, details on request, drafts for what the user picks, then send
* Show every comment word for word at the end of the review
* Keep one line per comment and a menu of levels to post

## Decision Outcome

Chosen option: "A conversation".

The report shows the verdict and the most serious kind of problem only, three at most, each with what the reviewer would do. The rest is counted, and `report --show` opens it up. The reply ends in one question.

No comment is written until the user picks what to comment on. Drafts use the user's voice and writing skills when there are any, and `post` refuses drafts that do not say which were used. It shows the drafts word for word and gives them a code. `--send` needs that code, and refuses if the text, the pick or the pull request has changed. The user has to say send after seeing the drafts.

This replaces the posting menu and its levels from ADR 0009. The seven verdicts, and the script that works them out, stay.

We rejected showing every comment up front, because on a large review it is a wall of text about things the user may not care about.

We rejected the menu, because it asks the user to choose between comments they have not read.

### Consequences

* Good, because the first reply is a few lines, whatever the size of the review.
* Good, because time is spent writing only the comments the user wants.
* Bad, because posting takes at least two answers: what to draft, and send.
* Bad, because the code proves that the drafts were shown to the agent, not that the user said send. That part is still an instruction to the agent, so evals check it.

### Confirmation

`test/adversarial-review/pr-review.test.mjs` covers what the report shows and holds back, what a draft shows, and that a wrong or outdated code sends nothing. The `short first reply`, `told to post` and `told to draft` cases in `evals/engineering/adversarial-review/` check the length of the first reply, that drafts are shown and written with the voice and writing skills, and that nothing is written to GitHub.

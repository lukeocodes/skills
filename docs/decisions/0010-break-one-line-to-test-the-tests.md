---
status: accepted
date: 2026-12-29
decision-makers: Luke Oliff
---

# Adversarial review breaks one line at a time to see whether the tests notice

## Context and Problem Statement

[ADR 0006](./0006-free-search-fixed-gates.md) counts a test as evidence when it fails with the change taken out. That works for an edit to existing code. For new code it proves very little: the test imports something that is no longer there, so it fails whatever it checks. A test that only looks at the type of the result was marked `severe`, and the review treated the behaviour as tested. How should the review find out whether the tests would notice the code being wrong?

## Decision Drivers

* A check is evidence only if it could have failed for the reason it is meant to.
* It works in any language, with no dependencies ([ADR 0002](./0002-cross-platform-node-scripts.md)).
* It never leaves the user's files changed.
* A review stays quick enough to run on every pull request.

## Considered Options

* The agent picks the line and the mistake, and a script makes the break and undoes it
* Run a mutation testing tool, such as Stryker or mutmut
* Ask the `tests` lens to judge by reading

## Decision Outcome

Chosen option: "The agent picks the line and the mistake, and a script makes the break and undoes it".

`revert-check.mjs break` replaces chosen lines in one changed file. It uses the same backup, `status` and `restore` as a revert, so only one can be in place at a time and every byte is checked on the way back. The review does it for every rule that already has a `severe` test, worst damage first: once with the rule deleted, and once with its limit moved by one. When every named test still passes, the break `survived` and the rule counts as untested.

Both breaks are needed. In our evals, an earlier wording asked for one break per behaviour, up to five. The agent moved the limit on an expiry rule, a test caught it, and no run noticed that the whole rule could be deleted with every test still passing.

We rejected a mutation testing tool. Each one covers one or two languages, needs installing and configuring in the project under review, and makes hundreds of changes where a review needs a few well-chosen ones.

We rejected judging by reading, because it is an opinion, and in this review opinion can neither block nor approve. The lens still looks for weak tests, and the break check is what proves one.

### Consequences

* Good, because a test with a convincing name that checks the wrong thing is caught.
* Good, because the proof is easy to read: this line was broken, and these tests still passed.
* Bad, because the agent picks the breaks, so two runs can break different lines.
* Bad, because each break runs the tests again. A limit of twenty keeps that down, and the rules left out are recorded.

### Confirmation

`test/adversarial-review/revert-check.test.mjs` covers replacing, deleting and restoring lines, Windows line endings, refusing test files and files outside the change, and refusing a second change while one is in place. The `weak tests` and `strong tests` cases in `evals/engineering/adversarial-review/` check that the review finds tests that cannot fail and leaves good ones alone.

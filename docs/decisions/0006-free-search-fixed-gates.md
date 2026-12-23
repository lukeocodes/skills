---
status: accepted
date: 2026-12-23
decision-makers: Luke Oliff
---

# Adversarial review: free reasoning picks where to attack, fixed gates decide what counts

## Context and Problem Statement

`adversarial-review` picked its lenses from file extensions and gave each lens a checklist. That made the search predictable, but it replaced the reviewer's best skill, judging where this particular change is likely to break, with a lookup table. A two-line change to who can see a post got the same attention as a stylesheet rename. Some of its gates were also softer than they looked. Tests counted as evidence whether or not they could fail. When a check already failed on the base, the change was blocked for it. Each PASS showed only findings, so a lens that tried nothing looked the same as one that tried ten attacks. And the agent that ran the review also judged every finding. Which parts of the review should be fixed, and which left to the model's own reasoning?

## Decision Drivers

* Evidence decides the verdict, never reviewer opinion. This holds from the first version.
* A check is evidence only if it could have failed (severe testing).
* The review should aim where the damage would be, not where the file type points.
* Real dissent finds more than a scripted role does.
* The same change should get the same verdict on every run.

## Considered Options

* Free search, fixed gates
* Keep fixed lenses and checklists, and add more of them
* Drop the lenses and let the model review freely

## Decision Outcome

Chosen option: "Free search, fixed gates".

The search is free. A pre-mortem step asks the reviewer to assume the change shipped and failed as badly as it plausibly could, and to write ranked hypotheses about this change. The hypotheses go to the lenses. A new `adversary` lens gets no checklist and none of the hypotheses, so it disagrees on its own grounds. Every lens reports the attacks it tried and how each one held, as well as what it found.

The gates are fixed. `WRONG-IF` results are written with the intent before any attack. `scripts/revert-check.mjs` takes the change out for one check and puts every byte back, so a test can be shown to fail without the change, and a failing check can be shown to have failed before it. A refuter that did not find a finding judges it, writing down what each result would mean before the proof runs. A quoted line settles only a contradiction between two texts; anything about running code needs a proof that runs. Small reviews run their lenses in one subagent. The missing-peers question moves to after the report, so it never stops a review halfway.

We rejected adding more lenses and checklists. Each one widens the search a little but keeps the reviewer ticking categories instead of reasoning about the change.

We rejected a free review with no gates. Without them, the review hands back believable findings nobody has checked, and a PASS that says nothing about how hard it looked.

### Consequences

* Good, because the review spends its effort on the riskiest part of each change.
* Good, because a PASS now lists the attacks that held, and tests that cannot fail count as missing tests.
* Good, because a failure already on the base gives NEEDS-HUMAN, not BLOCK.
* Bad, because the hypotheses differ between runs, so two runs can look in different places. The gates still decide the verdict the same way.
* Bad, because the revert check changes files on disk for the length of one check, and a running dev server or watcher sees it. The script backs up every file first, refuses a second revert while one is pending, and checks every byte on restore.
* Bad, because the refuters add subagents. Small reviews offset some of this by running all lenses in one.

### Confirmation

`test/adversarial-review/revert-check.test.mjs` covers reverting committed, unstaged, untracked and renamed changes, leaving tests in place unless `--all`, refusing a second revert, restoring a file written during the check, and checking every byte on restore. `test/adversarial-review/scope.test.mjs` covers the `adversary` lens and the size rule.

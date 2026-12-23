## What it does

Reviews a change by trying to break it, then keeps only the findings it can prove. It works on any artifact: code, tests, infra, config, prompts, docs or a blog post. It works out what "correct" means from the PR, the issue, the surrounding code and the project's conventions, imagines the worst way the change could fail, sends fresh reviewers to attack it, and ends on a verdict of PASS, BLOCK or NEEDS-HUMAN.

A check counts only if it could have failed. A test that still passes with the change taken out is no evidence for it, and a finding blocks only once a proof that could have gone the other way goes against it.

## When to use it

You invoke this by typing `/adversarial-review`, and the agent won't use it on its own. Use it before you open or merge a pull request, on a branch with uncommitted work, or on a file that is not in a diff at all. To prove why something already broke, use [prove-root-cause](./prove-root-cause.md) instead.

## Prerequisites

- Node 18 or later, and git.
- The GitHub CLI (`gh`), logged in, to read CI results and PR bodies. Without it, CI shows as `n/a` and the verdict cannot pass on CI.
- An agent that can start subagents gives each lens and each refuter a fresh read. Without one, the agent runs the lenses in turn.

## Free search, fixed gates

The review has two halves that follow different rules.

The **search** is the agent's own reasoning. It runs a pre-mortem ("this shipped and broke badly: what happened?") and writes ranked hypotheses about this change. Each lens attacks the hypotheses it is given and whatever else looks weak. The `adversary` lens gets no checklist and no hypotheses, so it disagrees on its own grounds.

The **gates** are fixed. What "wrong" looks like is written down before the attack. A separate refuter judges each finding and says what each result would mean before the proof runs. Scripts do the checks a machine can do: scoping the change, and taking it out for one check to see whether a test can fail. [ADR 0006](../decisions/0006-free-search-fixed-gates.md) records why.

## Conjectures and proof

The skill's leading word is **conjecture**: every finding is one until something proves it. The report keeps them apart.

| Section | Holds | Can block? |
|---|---|---|
| Proven | Findings shown by a proof that ran, or by two texts that contradict each other | Yes |
| Conjectures | Findings nobody could prove or disprove, with the proof still to run | No, but an open blocking one makes the verdict NEEDS-HUMAN |
| Dropped | Findings that were disproved, and what disproved them | No |
| Attacked and held | Attacks that found nothing, and the evidence that ruled each out | No. It shows how hard the review looked. |

## Lenses and peers

Each changed file gets a kind (code, test, infra, config, prompt, prose, data), and each kind gets **lenses**: correctness, spec, standards, tests, design, security, prose and adversary. A lens is sharper when a peer skill is installed. Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling` sharpen the code lenses. This repo's writing skills sharpen prose, and [prove-root-cause](./prove-root-cause.md) helps the refuters.

The skill copies no rules from its peers. After the report, it asks once about any peer that is missing, and remembers whether you installed it or skipped it.

## Common questions

**Why did it say NEEDS-HUMAN when nothing failed?**
Some evidence was missing: CI was still pending, a check could not run here, a changed behaviour had no test or only tests that pass without the change, or a blocking finding stayed unproven. The report names which one.

**A check failed. Why NEEDS-HUMAN and not BLOCK?**
The same check failed on the base too, so the change did not cause it. The report marks it `pre-existing`.

**My files changed for a moment during the review. Is that normal?**
Yes. To see whether a test can fail, the review takes the change out of the working tree for one check and then puts every byte back. A running dev server or watcher will see it. If anything ever looks left behind, `node scripts/revert-check.mjs status` says whether a revert is still in place, and `restore` puts it back.

**It asked me to install skills. Will it keep asking?**
No. Your answer for each skill is saved, and a skipped skill is never offered again. Ask the agent to forget the answer if you change your mind.

**Can it review something that isn't code?**
Yes. Pass the files, and the prose lens runs the writing skills' checkers, tests every link and command in the text, and checks each claim against its sources.

## It's working if

- Every blocking finding in the report has a command or test next to it, with its output quoted.
- Each named test shows `severe`, or the report says it passes without the change.
- A PASS lists the attacks that held, each with the evidence that ruled it out.
- Code changed without a test change shows up as a finding before any reviewer has read the code.
- The working tree is the same after the review as before it.

## Where it fits

A use-it-anytime standalone, usually the last step before a pull request goes up or merges. [watch-pr](./watch-pr.md) takes over once the PR is pushed, and [prove-root-cause](./prove-root-cause.md) is the tool its refuters use to prove each finding.

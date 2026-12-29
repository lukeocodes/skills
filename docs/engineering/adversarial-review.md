## What it does

Reviews a change by trying to break it, then keeps only the findings it can prove. It works on any artifact: code, tests, infra, config, prompts, docs or a blog post. It works out what "correct" means from the PR, the issue, the surrounding code and the project's conventions, imagines the worst way the change could fail, sends fresh reviewers to attack it, and ends on one verdict and a short list of comments.

A check counts only if it could have failed. A test that still passes with the change taken out, or with one line of it broken, is no evidence for it, and a finding blocks only once a proof that could have gone the other way goes against it.

## When to use it

You invoke this by typing `/adversarial-review`, and the agent won't use it on its own. Use it before you open or merge a pull request, on a branch with uncommitted work, on someone else's pull request, or on a file that is not in a diff at all. To prove why something already broke, use [prove-root-cause](./prove-root-cause.md) instead.

## Prerequisites

- Node 18 or later, and git.
- The GitHub CLI (`gh`), logged in, to read CI results and PR bodies. Without it, CI shows as `n/a`, the verdict cannot be an approve, and it cannot open or post to pull requests.
- An agent that can start subagents gives each lens and each refuter a fresh read. Without one, the agent runs the lenses in turn.

## Free search, fixed gates

The review has two halves that follow different rules.

The **search** is the agent's own reasoning. It runs a pre-mortem ("this shipped and broke badly: what happened?") and writes ranked hypotheses about this change. Each lens attacks the hypotheses it is given and whatever else looks weak. The `adversary` lens gets no checklist and no hypotheses, so it disagrees on its own grounds.

The **gates** are fixed. What "wrong" looks like is written down before the attack. A separate refuter judges each finding and says what each result would mean before the proof runs. Scripts do the checks a machine can do: scoping the change, and taking it out or breaking one line of it for one check to see whether a test can fail. [ADR 0006](../decisions/0006-free-search-fixed-gates.md) and [ADR 0010](../decisions/0010-break-one-line-to-test-the-tests.md) record why.

## The report

You get one verdict, one sentence on why, and one line per comment:

```text
REJECT: MINOR CHANGES   PR #123
Any signed-in user can open a private post.

1  blocker    `user.id > 0` lets everyone in  (access.mjs:5)
2  fix        The stranger test was removed  (access.test.mjs:9)
+ 2 nits

Post: all | fix | blocker | 1,3 | none?
Or say: nits | evidence
```

| Verdict | Means | On GitHub |
|---|---|---|
| APPROVE | Nothing to say | Approve |
| APPROVE WITH COMMENTS | Only comments that don't stop the merge | Approve |
| NEEDS INFO | An answer could change the verdict | Comment |
| REJECT: MINOR CHANGES | Something must change, and the fix is clear | Request changes |
| REJECT: QUESTIONS | Something must change, and the fix depends on an answer | Request changes |
| REJECT: RETHINK | The approach is wrong, or the change should be split up or dropped | Request changes |
| HOLD | Nothing wrong found, but some evidence is still to come | Nothing |

A script works the verdict out from the comments, so the same findings always give the same verdict.

## Conjectures and proof

The skill's leading word is **conjecture**: every finding is one until something proves it. A proven finding becomes a comment with a severity: `blocker` stops the merge, `fix` should change but can merge, and `nit` is taste. A finding nobody could prove or disprove becomes a `question`, marked `question!` when the answer could change the verdict. A disproved finding is dropped. Say "evidence" to see the proof for each one, what was dropped, and every attack that held.

## Posting to a pull request

Give it a pull request (`/adversarial-review 123`) and it reviews that code in a temporary folder, leaving your checkout alone. It asks before running code from a fork.

Nothing is posted until you pick what goes up: `all`, `fix` (everything but nits), `blocker` (only what stops the merge), some numbers, or `none` (the verdict with no inline comments). Your pick filters the comments and never changes the verdict. It goes up as one review under your name, with each comment on its line and one-click suggestions for small fixes. A comment on a line the diff doesn't show goes in the review's text.

## Lenses and peers

Each changed file gets a kind (code, test, infra, config, prompt, prose, data), and each kind gets **lenses**: correctness, spec, standards, tests, design, security, prose and adversary. A lens is sharper when a peer skill is installed. Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling` sharpen the code lenses. This repo's writing skills sharpen prose, and [prove-root-cause](./prove-root-cause.md) helps the refuters.

The skill copies no rules from its peers. After the report, it asks once about any peer that is missing, and remembers whether you installed it or skipped it.

## Common questions

**What happened to PASS, BLOCK and NEEDS-HUMAN?**
The seven verdicts replaced them. PASS is now one of the two approves, BLOCK is one of the three rejects, and NEEDS-HUMAN is NEEDS INFO or HOLD.

**Why did it say NEEDS INFO when nothing failed?**
Some evidence was missing: a check could not run here or in CI, a changed behaviour had no test or only tests that still pass when the code is removed or broken, or a possible blocker stayed unproven. Each one is a `question!` in the list. If CI is still running, the verdict is HOLD instead.

**A check failed. Why NEEDS INFO and not a reject?**
The same check failed on the base too, so the change did not cause it.

**Why did my approve go up as a comment?**
GitHub does not let you approve or reject your own pull request, and the skill sends a plain comment on one that is already merged or closed.

**My tests pass and cover the code. Why does it say the behaviour is untested?**
It broke a line of that behaviour and every test still passed. Ask for the evidence to see which line it broke, and with what. A common cause is a test input that is refused for two reasons at once, so removing either check changes nothing.

**My files changed for a moment during the review. Is that normal?**
Yes. To see whether a test can fail, the review takes the change out of the working tree, or breaks one line of it, for one check and then puts every byte back. A running dev server or watcher will see it. If anything ever looks left behind, `node scripts/revert-check.mjs status` says whether a change is still in place, and `restore` puts it back.

**It asked me to install skills. Will it keep asking?**
No. Your answer for each skill is saved, and a skipped skill is never offered again. Ask the agent to forget the answer if you change your mind.

**Can it review something that isn't code?**
Yes. Pass the files, and the prose lens runs the writing skills' checkers, tests every link and command in the text, and checks each claim against its sources.

## It's working if

- You can read the report in under a minute.
- Ask for the evidence, and every blocker has a command or test next to it, with its output quoted.
- In the evidence, each named test shows `severe`, or says it passes without the change. Each behaviour with a `severe` test also shows `caught` or `survived`.
- The evidence behind an approve lists the attacks that held, and what ruled each one out.
- Code changed without a test change shows up as a finding before any reviewer has read the code.
- The working tree is the same after the review as before it.

## Where it fits

A use-it-anytime standalone, usually the last step before a pull request goes up or merges. [watch-pr](./watch-pr.md) takes over once the PR is pushed, and [prove-root-cause](./prove-root-cause.md) is the tool its refuters use to prove each finding.

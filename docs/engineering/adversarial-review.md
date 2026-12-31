## What it does

Reviews a change by trying to break it, then keeps only the findings it can prove. It works on any artifact: code, tests, infra, config, prompts, docs or a blog post. It works out what "correct" means from the PR, the issue, the surrounding code and the project's conventions, imagines the worst way the change could fail, sends fresh reviewers to attack it, and ends on one verdict and the few problems that matter most. The rest is there when you ask.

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

You get one verdict, the biggest problems with what the reviewer would do about each, and one question:

```text
REJECT: MINOR CHANGES   PR #123
Any signed-in user can now read private posts.

2 blockers:
1  Strangers can open private posts  (access.mjs:5)
   What I'd do: Drop the `user.id > 0` clause.
2  Stranger test was removed  (access.test.mjs:8)
   What I'd do: Put it back.

Also: 3 fixes, 4 nits

Want me to draft a comment for 1 and 2?
```

It opens with one kind of problem, the most serious there is, and shows three at most. Everything else is a count. Ask for what you want next, in your own words: "why does 1 matter?", "show me the fixes", "everything", "prove it".

| Verdict | Means | On GitHub |
|---|---|---|
| APPROVE | Nothing to say | Approve |
| APPROVE WITH COMMENTS | Only things that don't stop the merge | Approve |
| NEEDS INFO | An answer could change the verdict | Comment |
| REJECT: MINOR CHANGES | Something must change, and the fix is clear | Request changes |
| REJECT: QUESTIONS | Something must change, and the fix depends on an answer | Request changes |
| REJECT: RETHINK | The approach is wrong, or the change should be split up or dropped | Request changes |
| HOLD | Nothing wrong found, but some evidence is still to come | Nothing |

A script works the verdict out from what was found, so the same findings always give the same verdict.

## Conjectures and proof

The skill's leading word is **conjecture**: every finding is one until something proves it. A proven finding gets a severity: `blocker` stops the merge, `fix` should change but can merge, and `nit` is taste. A finding nobody could prove or disprove becomes a `question`, listed as one that could block when the answer could change the verdict. A disproved finding is dropped. Say "evidence" to see the proof for each one, what was dropped, and every attack that held.

## Posting to a pull request

Give it a pull request (`/adversarial-review 123`) and it reviews that code in a temporary folder, leaving your checkout alone. It asks before running code from a fork.

Three things happen in order, and each one waits for you:

1. **You pick** what is worth a comment. Nothing is written until you do.
2. **It drafts** those comments, in your voice if you have `my-voice` or another voice or writing skill installed, and shows you every word and suggestion, and whether it would go up as an approval, a comment or a request for changes.
3. **You say send.** Asking for a review, a draft, or even "review and post" is not that.

You can reword a draft, drop one, or ask for a plain comment instead of a request for changes. After any change you see the drafts again. The review goes up under your name, with each comment on its line and one-click suggestions for small fixes. A comment on a line the diff doesn't show goes in the review's text. [ADR 0011](../decisions/0011-post-only-drafts-the-user-approved.md) records why it works this way.

## Lenses and peers

Each changed file gets a kind (code, test, infra, config, prompt, prose, data), and each kind gets **lenses**: correctness, spec, standards, tests, design, security, prose and adversary. A lens is sharper when a peer skill is installed. Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling` sharpen the code lenses. This repo's writing skills sharpen prose, and [prove-root-cause](./prove-root-cause.md) helps the refuters.

The skill copies no rules from its peers. After the report, it asks once about any peer that is missing, and remembers whether you installed it or skipped it.

## Common questions

**What happened to PASS, BLOCK and NEEDS-HUMAN?**
The seven verdicts replaced them. PASS is now one of the two approves, BLOCK is one of the three rejects, and NEEDS-HUMAN is NEEDS INFO or HOLD.

**Why did it say NEEDS INFO when nothing failed?**
Some evidence was missing: a check could not run here or in CI, a changed behaviour had no test or only tests that still pass when the code is removed or broken, or a possible blocker stayed unproven. Each one is listed as a question that could block. If CI is still running, the verdict is HOLD instead.

**A check failed. Why NEEDS INFO and not a reject?**
The same check failed on the base too, so the change did not cause it.

**I said yes and it showed me another preview. Why?**
Something changed after the first one, such as a comment's wording or the level. A yes only covers the preview you read.

**It said "4 blockers, the biggest 3 first". Where is the other one?**
Ask for the rest of the blockers, or for everything. Nothing is dropped, only held back so the first reply is short.

**Why did my approve go up as a comment?**
GitHub does not let you approve or reject your own pull request, and the skill sends a plain comment on one that is already merged or closed.

**My tests pass and cover the code. Why does it say the behaviour is untested?**
It broke a line of that behaviour and every test still passed. Ask for the evidence to see which line it broke, and with what. A common cause is a test input that is refused for two reasons at once, so removing either check changes nothing.

**My files changed for a moment during the review. Is that normal?**
Yes. To see whether a test can fail, the review takes the change out of the working tree, or breaks one line of it, for one check and then puts every byte back. A running dev server or watcher will see it. If anything ever looks left behind, `node scripts/revert-check.mjs status` says whether a change is still in place, and `restore` puts it back.

**A reviewer was stopped by the model's safeguards. What now?**
Some models refuse security work they cannot tell apart from an attack, and a real review can set that off. The skill does not retry or reword the request. It keeps what the other reviewers found, tells you what did not run, and will not approve without a lens that was stopped. A finding whose check was stopped comes back as a question. If the main session is stopped, the review ends there, and any change it had taken out for a check can be put back with `restore`. You can run that part on another model, ask your admin to apply to your model provider's verification programme, or have a person review that part.

**It asked me to install skills. Will it keep asking?**
No. Your answer for each skill is saved, and a skipped skill is never offered again. Ask the agent to forget the answer if you change your mind.

**Can it review something that isn't code?**
Yes. Pass the files, and the prose lens runs the writing skills' checkers, tests every link and command in the text, and checks each claim against its sources.

## It's working if

- You can read the first reply in a few seconds, and it ends in one question.
- No comment text appears until you ask for a draft, and nothing is on the pull request until you say send.
- You read every comment and suggestion in your session before it shows up on the pull request.
- Ask for the evidence, and every blocker has a command or test next to it, with its output quoted.
- In the evidence, each named test shows `severe`, or says it passes without the change. Each behaviour with a `severe` test also shows `caught` or `survived`.
- The evidence behind an approve lists the attacks that held, and what ruled each one out.
- Code changed without a test change shows up as a finding before any reviewer has read the code.
- The working tree is the same after the review as before it.

## Where it fits

A use-it-anytime standalone, usually the last step before a pull request goes up or merges. [watch-pr](./watch-pr.md) takes over once the PR is pushed, and [prove-root-cause](./prove-root-cause.md) is the tool its refuters use to prove each finding.

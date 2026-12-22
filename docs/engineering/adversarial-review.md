## What it does

Reviews a change by trying to break it, then keeps only the findings it can prove. It works on any artifact: code, tests, infra, config, prompts, docs or a blog post. It works out what "correct" means for that artifact from the PR, the issue, the surrounding code and the project's conventions, sends one fresh reviewer per lens to attack it, and ends on a verdict of PASS, BLOCK or NEEDS-HUMAN.

A reviewer's opinion never decides the verdict. Findings block only once a failing test, a command's output or a quoted contradiction proves them, and a change passes only when CI, the project's own checks and tests that exercise the changed behaviour say so.

## When to use it

You invoke this by typing `/adversarial-review`, and the agent won't use it on its own. Use it before you open or merge a pull request, on a branch with uncommitted work, or on a file that is not in a diff at all. To prove why something already broke, use [prove-root-cause](./prove-root-cause.md) instead.

## Prerequisites

- Node 18 or later, and git.
- The GitHub CLI (`gh`), logged in, to read CI results and PR bodies. Without it, CI shows as `n/a` and the verdict cannot pass on CI.
- A harness that can start subagents gives each lens a fresh read. Without one, the agent runs the lenses in turn.

## Conjectures and proof

The skill's leading word is **conjecture**: every finding is one until something proves it. The report keeps them apart.

| Section | Holds | Can block? |
|---|---|---|
| Proven | Findings shown by a test, command or quote | Yes |
| Conjectures | Findings nobody could prove or disprove, with the proof still to run | No, but an open blocking one makes the verdict NEEDS-HUMAN |
| Dropped | Findings that were disproved, and what disproved them | No |

## Lenses and peers

Each changed file gets a kind (code, test, infra, config, prompt, prose, data), and each kind gets **lenses**: correctness, spec, standards, tests, design, security and prose. A lens is sharper when a peer skill is installed. Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling` sharpen the code lenses. This repo's writing skills sharpen prose, and [prove-root-cause](./prove-root-cause.md) runs the refute step.

The skill copies no rules from its peers. It asks once about any peer that is missing, and remembers whether you installed it or skipped it.

## Common questions

**Why did it say NEEDS-HUMAN when nothing failed?**
Some evidence was missing: CI was still pending, a check could not run here, a changed behaviour had no test, or a blocking finding stayed unproven. The report names which one.

**It asked me to install skills. Will it keep asking?**
No. Your answer for each skill is saved, and a skipped skill is never offered again. Ask the agent to forget the answer if you change your mind.

**Can it review something that isn't code?**
Yes. Pass the files, and the prose lens runs the writing skills' checkers, tests every link and command in the text, and checks each claim against its sources.

## It's working if

- Every blocking finding in the report has a command or test next to it, with its output quoted.
- Code changed without a test change shows up as a finding before any reviewer has read the code.
- The working tree is the same after the review as before it.

## Where it fits

A use-it-anytime standalone, usually the last step before a pull request goes up or merges. [watch-pr](./watch-pr.md) takes over once the PR is pushed, and [prove-root-cause](./prove-root-cause.md) is the tool it uses to prove each finding.

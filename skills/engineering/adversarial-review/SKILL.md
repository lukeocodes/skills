---
name: adversarial-review
description: Attack a change, or any artifact, until only proven findings are left. Code, infra, config, prompts and prose. Free reasoning picks where to attack; fixed gates decide what counts. Gives a verdict of PASS, BLOCK or NEEDS-HUMAN.
disable-model-invocation: true
---

# Adversarial review

The review's job is to break the change. It has two halves, and they follow different rules.

The search is free. Where to attack comes from your own reasoning about this change: a pre-mortem, ranked hypotheses, and one lens with no checklist. Spend the effort where the damage would be, not where the file type points.

The gates are fixed. What counts as proof, who judges it and how the verdict falls are set below, and scripts do the parts that can be checked by machine.

One rule joins them: **a check counts only if it could have failed.** A test that passes with or without the change is no evidence for it. A finding is a **conjecture** until a proof that could have gone the other way goes against it. Reviewer opinion can neither block nor pass.

This runs on any artifact: code, tests, infra, config, prompts, docs, a blog post.

## Steps

Follow them in order. Each one ends on the line in bold.

### 1. Scope

From the repository root:

```bash
node scripts/scope.mjs                  # the branch plus uncommitted work, against the default branch
node scripts/scope.mjs --base <ref>     # against another base
node scripts/scope.mjs --files <path>…  # files as they stand, no diff (a post, a config)
node scripts/peers.mjs status --lens <every lens from scope.mjs, plus refute>
```

Use what the user named. With nothing named, run scope bare.

| Result | Do |
|---|---|
| Exit 0 or 1 | Keep the `BASE`, `FILE`, `LENSES`, `SIZE` and `SIGNAL` lines, and `git status --short`. A `SIGNAL` is already a finding. |
| `EMPTY` | Stop. Say there is nothing to review against that base. |
| Exit 4 `LIMITATION` | Tell the user the line and stop. |

Use every peer that `peers.mjs` finds, or that is in your own skill list. A peer that is found but missing from your skill list is used by reading the `SKILL.md` in its folder. Do not ask about missing peers yet: that question comes after the report (step 8).

**Done when the base, every file, the size and the peers in hand are pinned.**

### 2. Intent

Work out what the artifact is meant to do, before you attack it. This is the **oracle**. It says what "correct" means for this review, and you fix it now, before the attack, so it cannot move later to fit whatever the attack turns up. Read in this order:

1. What the user said in this session.
2. The PR body and linked issue (`gh pr view --json body,closingIssuesReferences`), and the commit messages since the base.
3. A spec, plan or ADR the change names or that covers the files touched.
4. The surrounding material: callers and consumers of what changed, its tests, types and schemas, the project's `CONTEXT.md`, contributing guide and conventions, and for prose, the sources it cites and the pages that link to it.
5. The artifact's own claims: names, docstrings, headings, its title.

Stop adding sources once the intent is clear.

Write it down in this form:

```text
INTENT:   <one or two sentences>
SOURCE:   stated (<where>) | inferred (<from what>)
WRONG-IF: <one to three results that would show the artifact is wrong>
```

`WRONG-IF` is what a reader, user or caller would see if the artifact failed at its job. An inferred intent goes in the report so the user can correct it.

**Done when INTENT, SOURCE and WRONG-IF are written.**

### 3. Evidence

Gather all of it, then read the results.

1. CI. If the branch has a pull request, run `gh pr checks`. Each check is `pass`, `fail` or `pending`. A pending check is evidence not yet in: say so, never count it as a pass.
2. Local checks. The project's CI configuration (`.github/workflows/`, `.gitlab-ci.yml` and the like) is the source of truth for what passing means. Run the same lint, type, build and test commands locally, from the repository root, without changing them. If a command needs secrets, services or a platform you lack, record it as `n/a` with the reason.
3. Was it already failing? For each check that fails, run the [revert check](#the-revert-check) with `--all` and run the failing check again. If it fails on the base too, it is `pre-existing`, not caused by the change.
4. Can the tests fail? For every changed behaviour in a `code`, `infra` or `config` file, name the test that exercises it, or record that none does. Then run the [revert check](#the-revert-check) and run the named tests. A test that still passes without the change is `not-severe`: it is no evidence, and the behaviour counts as untested. A changed prompt or doc is not a test of code.
5. Prose checks. For `prose` and `prompt` files, run the scripts the prose peers ship (for example `no-claudisms`' validator) and check that every link and every command or code sample in the text works.

Record each piece as one line:

```text
pass|fail|pre-existing|n/a|severe|not-severe  <what>  <command or source>  <quoted output for anything but pass and severe>
```

**Done when every check CI runs has a result or an `n/a` with its reason, every named test has a severe or not-severe result, and `node scripts/revert-check.mjs status` prints `NONE`.**

### 4. Hypothesise

This is where your own reasoning leads. Run a pre-mortem: assume the change shipped and caused the worst failure it plausibly could. What happened, and which line caused it? Then the next worst. Use the INTENT, the WRONG-IF results, the evidence and the diff.

Write three to seven hypotheses, worst damage first:

```text
H<n>  DAMAGE: high|medium|low  WHERE: <file:line or heading>  LENS: <lens>
      WHAT: <what goes wrong, for whom>
      WHY HERE: <what in this change makes it likely>
```

Aim at this change, not at the categories of a checklist. A one-line change to who can see a post outranks a hundred lines of styling. You may add lenses that `scope.mjs` did not pick (security on a doc that explains auth, for example), but never drop one.

**Done when the hypotheses are written, each assigned to a lens.**

### 5. Attack

Every lens attacks from a fresh context window, so it sees the artifact and not your reading of it.

- `SIZE large`: one subagent per lens, all in parallel.
- `SIZE small`: one subagent runs every lens in turn, `adversary` first.
- No way to start subagents: run each lens yourself in turn, reading the artifact fresh for each, `adversary` first.

Each lens gets:

- The `BASE`, the file list and the diff command `git diff <BASE>` (or the paths, for `--files`).
- The INTENT, SOURCE and WRONG-IF block, and the oracle order from step 2.
- Its brief, copied in full from [references/lenses.md](references/lenses.md), with the shared stance at its top.
- The hypotheses assigned to it in step 4. **Except `adversary`, which gets none**: its value is that it disagrees with you on its own grounds, and your hypotheses would steer it.
- For each available peer on its lens: "Call the Skill tool with `<name>`" if there is one, else the path to the peer's `SKILL.md` to read first. Peers apply as written; the brief only says where to aim them.
- The output format below, and the instruction to return findings and attacks only, with no summary.

```text
FINDING: <one sentence: what is wrong>
WHERE:   <file:line, or the heading for prose>
ORACLE:  <which source in the oracle order it contradicts, quoted>
LEVEL:   block | fix | nit

ATTACKED: <H-number or own: what was tried>  ->  <finding | ruled out by: what showed it holds>
```

Use `block` when merging as is would ship something wrong, `fix` when it works but should change, and `nit` for taste. Every assigned hypothesis comes back as an `ATTACKED` line. A lens that returns no `ATTACKED` lines at all is run once more; if it is still empty, the report says so.

**Done when every lens has returned.**

### 6. Refute

Merge duplicates first. Two lenses reporting the same thing is one finding. Then every `block` and `fix` finding goes to a **refuter**: a fresh subagent that did not find it and has no stake in it. Give each refuter one finding, or up to three on the same file, with the INTENT block, the oracle order and the diff command. Call the Skill tool with `prove-root-cause` (and `diagnosing-bugs`, for a bug in code) if available, and tell the refuter to use them.

The refuter tries to disprove the finding first, then to prove it. It returns one of:

```text
DISPROVED  quoted  <the line that shows the finding is wrong>
PROVEN     quoted  <the two lines that contradict each other>
PROOF      <command, or a test file's path and contents plus the command to run it>
           IF-TRUE:  <the result if the finding is real>
           IF-FALSE: <the result if it is not>
```

`quoted` settles only a contradiction between two texts: a spec and the code, a claim and its source, a doc and the command it shows. A finding about what code does when it runs needs a `PROOF`. The refuter writes down both outcomes **before** anything runs, and they must differ, or the proof could not have failed.

You run each `PROOF` yourself, one at a time, so proofs never fight over the working tree, ports or the revert check. Put a proof test in a new file, run it, quote the output, then delete it. Compare the output with the two outcomes the refuter wrote, and sort by this table:

| Output | Verdict | Goes to |
|---|---|---|
| Matches IF-TRUE, or PROVEN quoted | proven | **Proven**, with its grade (`executed` or `quoted`) |
| Matches IF-FALSE, or DISPROVED | disproved | **Dropped**, with what disproved it |
| Matches neither, or could not run | open | **Conjectures**, with the proof and its output |

**Done when every block and fix finding has a verdict, and `git status --short` matches step 1.**

### 7. Verdict and report

| Verdict | When |
|---|---|
| **BLOCK** | A `fail` in the evidence that is not `pre-existing`; or a proven `block` finding; or a `no-test-change` signal and no `severe` test for the changed behaviour. |
| **NEEDS-HUMAN** | No BLOCK, but: a `pre-existing` failure; an `n/a` on a check CI runs; CI pending; a changed behaviour with no test named, or only `not-severe` ones; an open `block` conjecture; a lens that returned nothing twice; or an inferred intent that a finding depends on. |
| **PASS** | Everything else. |

Reply in exactly this form, leaving out any section that is empty:

```text
ADVERSARIAL REVIEW  <base short sha>..<HEAD short sha or "files">  <n> files  <SIZE>
VERDICT: PASS | BLOCK | NEEDS-HUMAN  (<the one reason that decided it>)
INTENT:  <intent>  [stated|inferred]
PEERS:   used <names> | skipped <names> | missing <names>

EVIDENCE
  <one line per check, from step 3>

PROVEN
  [block|fix] <file:line>  <finding>
      proof (<executed|quoted>): <command, test or quote>  ->  <quoted result>

CONJECTURES (cannot block)
  [block|fix] <file:line>  <finding>
      to prove: <the proof to run>  <its output, if it ran>

NITS
  <file:line>  <finding>

DROPPED
  <finding>  disproved by: <what>

ATTACKED AND HELD  <n> attacks
  <H-number or lens>  <what was tried>  held because: <evidence>

NEXT: <the first thing to do>
```

`ATTACKED AND HELD` is what makes a PASS worth trusting: it shows how hard the review looked. List every attack that was ruled out.

**Done when the report is sent, `git status --short` matches step 1, and `node scripts/revert-check.mjs status` prints `NONE`.**

### 8. Missing peers

If `peers.mjs status` printed `ASK <names>`, ask the user **once**, after the report, in one question that lists every name with its `INSTALL` line, whether to install them or skip. Record each answer with `node scripts/peers.mjs record <name> installed|skipped`. Install only what the user says yes to. A skipped peer is never offered again; `node scripts/peers.mjs forget <name>` resets it if the user asks.

**Done when every peer in the ASK line is recorded, or there was no ASK line.**

## The revert check

`scripts/revert-check.mjs` takes the change out of the working tree for the length of one check, then puts every byte back.

```bash
node scripts/revert-check.mjs revert [--base <ref>] [--paths <file>…]   # leave tests, revert the rest
node scripts/revert-check.mjs revert [--base <ref>] --all               # the base, tests included
# run the check here and record its exit code
node scripts/revert-check.mjs restore
```

Always pass the same `--base` that step 1 used. Run exactly one check between `revert` and `restore`, and restore straight after, even when the check could not run. Files change on disk while a revert is in place, so a running dev server or file watcher will see them.

| Output | Do |
|---|---|
| `REVERTED` lines then `NEXT` | Run the check, then `restore`. |
| `NOTHING to revert` | The change has no files outside tests and lockfiles: there is nothing for a test to be severe against. |
| `PENDING` | A revert is still in place. Run `restore` before anything else. |
| `NOTE dependency changes are not reverted` | The check runs against the changed dependencies. Say so next to its result. |
| `RESTORED` | Done. |
| `CHANGED-DURING` | Something wrote a reverted file during the check. The backup still won. Say which. |
| Exit 3 on `restore` | Stop the review. Tell the user the files and the backup folder it printed. |

What each pair of results means:

| With the change | Without it | Result |
|---|---|---|
| pass | fail | `severe`: the check can catch this change being wrong |
| pass | pass | `not-severe`: the check passes either way, so it is no evidence |
| fail | fail (with `--all`) | `pre-existing` |
| fail | pass (with `--all`) | `fail`: the change caused it |

## Needs

- Node 18 or later and git, for the scripts.
- The GitHub CLI (`gh`), logged in, to read CI and PR bodies. Without it, CI is `n/a` and the verdict cannot be PASS on CI.
- The ability to start subagents, so each lens and refuter gets a fresh read. Without one, step 5 says how to run the lenses in turn.

## Scripts

| Script | Does | Exit |
|---|---|---|
| `node scripts/scope.mjs [--base REF \| --files PATH…] [--json]` | Pins the base, lists and classifies changed files, picks lenses, sizes the review, flags code changed with no test change | 0, 1 signals, 2 usage, 3 git error, 4 limitation |
| `node scripts/peers.mjs status [--lens L…] \| record NAME installed\|skipped \| forget [NAME]` | Finds peer skills and remembers the user's install or skip answers | 0, 2 usage, 3 cannot write state, 4 limitation |
| `node scripts/revert-check.mjs revert [--base REF] [--all \| --paths PATH…] \| restore \| status` | Takes the change out of the working tree for one check and puts every byte back | 0, 2 usage, 3 runtime error, 4 limitation |

## Sources

- Karl Popper, *The Logic of Scientific Discovery* (1959): a claim is tested by trying to prove it false.
- Deborah Mayo, *Error and the Growth of Experimental Knowledge* (1996): a check is evidence only if it would probably have failed were the claim false (severe testing). The revert check and the IF-TRUE and IF-FALSE rule come from here.
- P. C. Wason, "On the failure to eliminate hypotheses in a conceptual task", *Quarterly Journal of Experimental Psychology* (1960): people test cases that fit their own guess.
- R. A. DeMillo, R. J. Lipton and F. G. Sayward, "Hints on Test Data Selection: Help for the Practicing Programmer", *IEEE Computer* (1978): mutation testing, a test is worth what it catches when the code is wrong.
- C. Nemeth, K. Brown and J. Rogers, "Devil's advocate versus authentic dissent: stimulating quantity and quality", *European Journal of Social Psychology* (2001): real dissent beats a scripted role. The `adversary` lens comes from here.
- D. J. Mitchell, J. E. Russo and N. Pennington, "Back to the future: Temporal perspective in the explanation of events", *Journal of Behavioral Decision Making* (1989), and Gary Klein, "Performing a Project Premortem", *Harvard Business Review* (2007): imagining a failure has already happened finds more of its causes.
- B. Mellers, R. Hertwig and D. Kahneman, "Do frequency representations eliminate conjunction effects? An exercise in adversarial collaboration", *Psychological Science* (2001): agree what result settles a question before running it.
- Richard Feynman, "Cargo Cult Science" (1974): you must not fool yourself, and you are the easiest person to fool.
- Paul Tillotson's rule that an explanation is a conjecture until instrumentation proves it, as written in the `prove-root-cause` skill in this repo.
- Matt Pocock, [mattpocock/skills](https://github.com/mattpocock/skills) (MIT): the `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling` skills. This skill points at them as peers and copies none of their rules.

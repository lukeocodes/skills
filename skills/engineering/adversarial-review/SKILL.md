---
name: adversarial-review
description: Attack a change, or any artifact, until only proven findings are left. Code, infra, config, prompts and prose. Gives a verdict of PASS, BLOCK or NEEDS-HUMAN.
disable-model-invocation: true
---

# Adversarial review

The review's job is to break the change. A finding is a **conjecture** until something proves it: a failing test, a command's output, a quoted line that contradicts the artifact. Only proven findings can block, and only evidence can pass: green checks, CI and tests that exercise the change. Reviewer opinion on its own can do neither.

This runs on any artifact: code, tests, infra, config, prompts, docs, a blog post. The scope script says what kind each file is, and the kind decides which **lenses** attack it.

## Steps

Follow them in order. Each one ends on the line in bold.

### 1. Scope

From the repository root:

```bash
node scripts/scope.mjs                  # the branch plus uncommitted work, against the default branch
node scripts/scope.mjs --base <ref>     # against another base
node scripts/scope.mjs --files <path>…  # files as they stand, no diff (a post, a config)
```

Use what the user named. With nothing named, run it bare.

| Result | Do |
|---|---|
| Exit 0 or 1 | Keep the `BASE`, `FILE`, `LENSES` and `SIGNAL` lines. A `SIGNAL` is already a finding. |
| `EMPTY` | Stop. Say there is nothing to review against that base. |
| Exit 4 `LIMITATION` | Tell the user the line and stop. |

**Done when the base and every file under review are pinned.**

### 2. Intent

Work out what the artifact is meant to do. This is the **oracle**: what "correct" means for this review. Read, in this order, and stop adding once the intent is clear:

1. What the user said in this session.
2. The PR body and linked issue (`gh pr view --json body,closingIssuesReferences`), and the commit messages since the base.
3. A spec, plan or ADR the change names or that covers the files touched.
4. The surrounding material: callers and consumers of what changed, its tests, types and schemas, the project's `CONTEXT.md`, contributing guide and conventions, and for prose, the sources it cites and the pages that link to it.
5. The artifact's own claims: names, docstrings, headings, its title.

Write it down in this form:

```text
INTENT: <one or two sentences>
SOURCE: stated (<where>) | inferred (<from what>)
```

An inferred intent goes in the report so the user can correct it.

**Done when INTENT and SOURCE are written.**

### 3. Peers

Peer skills sharpen a lens. The review uses the ones that are installed and never asks about the same one twice.

```bash
node scripts/peers.mjs status --lens <every lens from step 1, plus refute>
```

- `ASK none`: carry on.
- `ASK <names>`: ask the user **once**, in one question that lists every name with its `INSTALL` line, whether to install them now or skip. Then record each answer with `node scripts/peers.mjs record <name> installed|skipped`. Install only what the user says yes to. A skipped peer is never offered again; `node scripts/peers.mjs forget <name>` resets it if the user asks.

A peer counts as available when it appears in your own skill list, or `found=` gives its folder. Use a peer that is found but missing from your skill list by reading the `SKILL.md` in that folder.

**Done when every peer for the review's lenses is found, recorded or just answered.**

### 4. Evidence

Evidence comes before opinion. Gather all of it, then read the results.

1. CI. If the branch has a pull request, run `gh pr checks`. Each check is `pass`, `fail` or `pending`. A pending check is evidence not yet in: say so, never count it as a pass.
2. Local checks. The project's CI configuration (`.github/workflows/`, `.gitlab-ci.yml` and the like) is the source of truth for what passing means. Run the same lint, type, build and test commands locally, from the repository root, without changing them. If a command needs secrets, services or a platform you lack, record it as `n/a` with the reason.
3. Tests for the change. For every changed behaviour in a `code`, `infra` or `config` file, name the test that exercises it, or record that none does. A changed prompt or doc is not a test of code. A test that only changed alongside the code is evidence only if it fails without the change: say which you checked and how.
4. Prose checks. For `prose` and `prompt` files, run the scripts that the prose peers ship (for example `no-claudisms`' validator) and check that every link and every command or code sample in the text works.

Record each piece as one line:

```text
pass|fail|n/a  <what>  <command or source>  <quoted output when fail or n/a>
```

**Done when every check CI runs has a local or CI result, or an `n/a` with its reason.**

### 5. Attack

Dispatch one subagent per lens from step 1, all in parallel. Start each one with a fresh context window, so it sees the artifact and not your reading of it. Each subagent gets:

- The `BASE` and the file list, and the diff command `git diff <BASE>` (or the paths, for `--files`).
- The INTENT and SOURCE block.
- The oracle order from step 2, so it judges correctness against the same sources.
- Its lens brief, copied in full from [references/lenses.md](references/lenses.md).
- For each available peer on its lens: "Call the Skill tool with `<name>`" if the harness has one, else the path to the peer's `SKILL.md` to read first. Peers apply as written; the brief only says where to aim them.
- The finding format below, and the instruction to return findings only, with no summary.

```text
FINDING: <one sentence: what is wrong>
WHERE:   <file:line, or the heading for prose>
ORACLE:  <which source in the oracle order it contradicts, quoted>
LEVEL:   block | fix | nit
PROOF:   <the cheapest way to prove it: a test to write, a command to run, a line to quote>
```

Use `block` when merging as is would ship something wrong, `fix` when it works but should change, and `nit` for taste.

**Done when every lens has returned.**

### 6. Refute

Every `block` and `fix` finding is a conjecture. Try to prove each one, and try just as hard to disprove it. Call the Skill tool with `prove-root-cause` if it is available, and use its ledger for each finding. For a bug in code, the proof is a failing test or a reproduction; call the Skill tool with `diagnosing-bugs` for building one if it is available.

Keep the working tree as you found it. Put any proof test in a new file, run it, quote its output, then delete it. When you finish, `git status --short` must match what it showed at step 1.

Sort each finding:

| Verdict | Goes to |
|---|---|
| Proven by a test, a command or a quoted contradiction | **Proven** |
| Disproved | **Dropped**, with what disproved it |
| Could not be proven or disproved | **Conjectures**, with the proof still to run |

Two subagents reporting the same finding is still one finding. Merge them before you sort.

**Done when every block and fix finding has a verdict.**

### 7. Verdict and report

| Verdict | When |
|---|---|
| **BLOCK** | Any `fail` in the evidence, or any proven `block` finding, or a `no-test-change` signal with no test that covers the change. |
| **NEEDS-HUMAN** | No BLOCK, but evidence is missing (`n/a` on a check CI runs, CI pending, changed behaviour with no test named), or a `block` conjecture stays open, or the intent was inferred and a finding depends on it. |
| **PASS** | Everything else. |

Reply in exactly this form, leaving out any section that is empty:

```text
ADVERSARIAL REVIEW  <base short sha>..<HEAD short sha or "files">  <n> files
VERDICT: PASS | BLOCK | NEEDS-HUMAN  (<the one reason that decided it>)
INTENT:  <intent>  [stated|inferred]
PEERS:   used <names> | skipped <names> | missing <names>

EVIDENCE
  <one line per check, from step 4>

PROVEN
  [block|fix] <file:line>  <finding>
      proof: <command or test>  ->  <quoted result>

CONJECTURES (cannot block)
  [block|fix] <file:line>  <finding>
      to prove: <the proof to run>

NITS
  <file:line>  <finding>

DROPPED
  <finding>  disproved by: <what>

NEXT: <the first thing to do>
```

**Done when the report is sent, and `git status --short` matches step 1.**

## Needs

- Node 18 or later and git, for the scripts.
- The GitHub CLI (`gh`), logged in, to read CI and PR bodies. Without it, CI is `n/a` and the verdict cannot be PASS on CI.
- A harness that can start subagents. Without one, run each lens yourself in turn, reading the artifact fresh for each.

## Scripts

| Script | Does | Exit |
|---|---|---|
| `node scripts/scope.mjs [--base REF \| --files PATH…] [--json]` | Pins the base, lists and classifies changed files, picks lenses, flags code changed with no test change | 0, 1 signals, 2 usage, 3 git error, 4 limitation |
| `node scripts/peers.mjs status [--lens L…] \| record NAME installed\|skipped \| forget [NAME]` | Finds peer skills and remembers the user's install or skip answers | 0, 2 usage, 3 cannot write state, 4 limitation |

## Sources

- Paul Tillotson's rule that an explanation is a conjecture until instrumentation proves it, as written in the `prove-root-cause` skill in this repo.
- Matt Pocock, [mattpocock/skills](https://github.com/mattpocock/skills) (MIT): the `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling` skills. This skill points at them as peers and copies none of their rules.

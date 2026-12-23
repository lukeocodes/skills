# Skill evals

Every shipped skill has a promptfoo suite in `evals/<bucket>/<skill>/`. It measures what the skill does to an agent, which the script tests in `test/` cannot see. Those prove the scripts work; these show whether an agent that has the skill loaded actually behaves differently from one that does not. [ADR 0007](../docs/decisions/0007-skill-evals-with-promptfoo-run-locally.md) records why it runs locally and never in CI.

## Run them

Once per checkout, with Node 22.22 or later:

```bash
npm ci --prefix evals
```

Then, from the repo root:

```bash
npm run eval -- --changed                # the skills this branch touched (against origin/main)
npm run eval -- <skill> [<skill>...]     # one or more skills
npm run eval                             # every skill
npm run eval -- <skill> --repeat 3       # before comparing two versions of a skill
npm run eval -- <skill> --filter "draft" # only tests whose description has this text
```

It signs in with `ANTHROPIC_API_KEY` when set, else with your Claude Code login. The default model is `claude-sonnet-5-5`; pass `--model` or set `EVAL_MODEL` for another. Each agent run stops at `EVAL_MAX_BUDGET_USD` (default 2).

| Output | Do |
|---|---|
| `LIMITATION: ...` | Fix what it names and run again. |
| The table | Paste it into the PR. |
| `FAIL <skill>: <test> [<arm>] <metric>: <reason>` | Read it as a finding about the skill, the fixture or the assertion, in that order. Change whichever is wrong. |
| `ERROR <skill>: ...` | The agent run itself failed (sign-in, budget, turns). Fix it before reading any numbers. |
| `NONE this branch changes no skill and no eval` | Nothing to run. |
| `BASELINE <skill>: ...` | How far each rate moved against `evals/baseline.json`. Treat a move as real only after `--repeat 3`. |
| `RESULTS <folder>` | Full promptfoo output per skill. `npx --prefix evals promptfoo view` opens the last run. |

Exit codes: 0 all passed, 1 some assertion failed, 2 usage, 3 a run errored, 4 limitation.

## What the numbers mean

| Column | Counts | Arm |
|---|---|---|
| Routing | `routing` assertions passed: the skill loaded when it should, and not on a near miss | skill |
| Compliance | `compliance` assertions passed: the skill's own steps were followed | skill |
| Outcome with / without | tasks where every `outcome` assertion passed, counting only tasks both arms ran | both |
| Uplift | outcome with, minus outcome without, in percentage points | both |

One run is a smoke test. Before saying a change made a skill better or worse, run both versions with `--repeat 3`.

## The baseline

`evals/baseline.json` holds each skill's rates from one deliberate run on `main`. Runs with the same model print how far each rate moved against it. To refresh it, on an up-to-date `main`:

```bash
npm run eval -- --repeat 3 --save-baseline
```

Commit the file in its own PR. Save only from `main`, so a branch's numbers never become the bar.

## Suites that need more than Node

| Suite | Needs |
|---|---|
| `oss-legal-review` | `gitleaks` or `trufflehog`. Without either, the skill stops on its own `LIMITATION`, and the suite fails. |
| `watch-pr` | A POSIX shell, for the fake `gh` in its fixture. It never contacts GitHub. |

## When to run them

- Before opening a PR that changes a skill's `SKILL.md`, `references/` or `scripts/`, or anything in `evals/`: `npm run eval -- --changed`, and paste the table into the PR. A change to `evals/lib/` or the runner runs every suite.
- Never in a workflow file.

## Write a suite

A suite is `evals/<bucket>/<skill>/promptfooconfig.yaml` plus `fixtures/`. Copy `evals/writing/no-claudisms/` as the template. The rules:

1. Two providers, both `file://../../lib/agent.mjs`: label `skill` with `config: { arm: skill }`, and label `baseline` with `config: { arm: baseline }`.
2. Each test names its arm with `providers: [skill]` or `providers: [baseline]`, and sets `vars.fixture` (a folder under `evals/`, copied fresh for every run) and `vars.task` (the prompt).
3. Every assertion has a `metric`: `routing`, `compliance` or `outcome`.
4. Routing, for a model-invoked skill: at least two tasks that should load it, asserted with `skill-used` and the value `lukeocodes-skills:<skill>`, and one near miss asserted with `not-skill-used`. A user-invoked skill has no routing: its task starts with `/lukeocodes-skills:<skill>`.
5. Compliance: check the steps the `SKILL.md` asks for, with `lib/assert.mjs` (`ranScript`, `ranInOrder`, `checkedAfterLastEdit`, `readFile`, `didNotRun`) or a `regex` on the report format the skill prescribes. Read the skill first: if it says to skip a step for small inputs, size the fixture to need it.
6. Outcome: at least one task runs in both arms with the same `vars` (use a YAML anchor), so uplift can be measured. Prefer `checkerPasses` (the skill's own checker on a file the agent left), `fileText` and `gitUnchanged`. Use `llm-rubric` only when no code can decide it, and say why in a comment next to it.
7. To reuse a block of assertions, wrap it in `type: assert-set`. A YAML anchor cannot splice one list into another.
8. Fixtures are small, made up and safe to publish. Never put real credentials, private profiles or anyone's real text in one. A `setup.mjs` in a fixture runs in the fresh folder (to build git history) and is not copied.
9. New shared assertions go in `lib/assert.mjs` with a case in `test/evals/assert.test.mjs`.
10. Every assertion function, fixture and metric is checked by `npm test` (`test/evals/configs.test.mjs`), which needs no model. Run it before spending a paid run.
11. Shell commands that write a fixture: quote the heredoc (`<<'EOF'`). In zsh, an unquoted `$VAR:r` or `$VAR:c` is a path modifier and silently mangles the text.

---
status: accepted
date: 2026-12-23
decision-makers: Luke Oliff
---

# Evaluate every skill with promptfoo, run by contributors and never by CI

## Context and Problem Statement

Script tests ([ADR 0005](./0005-scripts-have-tests-run-in-ci.md)) prove a skill's scripts work. They say nothing about whether the skill helps an agent: whether the agent loads it when it should, follows its steps once loaded, and ends with a better result than it would have without it. Changes to a `SKILL.md` were judged by reading them. How should the repo measure what a skill does to an agent's behaviour, and who runs that measurement?

## Decision Drivers

* Measure three things per skill: routing (loaded when it should be, not when it shouldn't), compliance (its steps followed) and uplift (a better result than the same agent without it).
* Grade with code wherever possible, so the same run scores the same way twice. The skills' own checker scripts are the first choice of grader.
* Skills ship to more than one agent (Claude Code, opencode, Codex), so the tool should not be tied to one.
* An eval run costs model time and needs credentials. The repo's workflow files reference no AI product.
* Contributors and their agents must be able to run it with one command and paste the result into a PR.

## Considered Options

* promptfoo, with a small wrapper provider and shared assertions, run locally
* Claude Code's `claude plugin eval`
* Our own runner, written directly on the Claude Agent SDK
* Any of these, run in CI

## Decision Outcome

Chosen option: "promptfoo, run locally".

A shipped skill's suite lives at `evals/<bucket>/<skill>/promptfooconfig.yaml` with its fixtures beside it. `evals/lib/agent.mjs` runs Claude Code through promptfoo's `anthropic:claude-agent-sdk` provider in two arms: `skill`, with this repo loaded as a local plugin, and `baseline`, with no plugin. It builds each fixture in a fresh folder, runs an optional `setup.mjs` for git history, and hands the files the agent left behind to the assertions. `evals/lib/assert.mjs` holds the shared assertions over tool calls and files. Each assertion is tagged `routing`, `compliance` or `outcome`. `evals/run.mjs` runs the suites and prints one table: routing and compliance counts, outcome per arm on the tasks both arms ran, the uplift between them, and cost.

promptfoo and the Agent SDK live in `evals/package.json`, apart from the root package, so `npm ci` in CI never installs them. CI runs the unit tests of the runner and assertions (they need no model), never the evals.

We rejected `claude plugin eval`. It has a built-in baseline arm and graders, but it runs Claude Code only, and its report publishes to claude.ai by default. promptfoo also has opencode and Codex providers, so the same suites can grow a second agent later.

We rejected writing our own runner on the Agent SDK, because promptfoo already handles providers, repeats, caching, skill-call detection and a results viewer.

We rejected running evals in CI. A run needs model credentials in the workflow, which the repo's rules keep out, and its cost and its variation between runs make it a poor required check.

### Consequences

* Good, because a change to a skill comes with numbers: did routing, compliance or uplift move.
* Good, because the checker scripts grade the outcome, so the evals test the skills' own rules and add no second copy of them.
* Bad, because grading with a skill's own checker favours the skill arm, which knows to run that checker. Suites add an independent check (facts kept, files left alone) where one exists.
* Bad, because the script-test job now runs `npm ci` first: `test/evals/configs.test.mjs` reads the suites with `yaml`, a package the repo already uses for its frontmatter check. No new dependency, so [ADR 0005](./0005-scripts-have-tests-run-in-ci.md) still holds.
* Bad, because results vary between runs. One run is a smoke test; compare versions with `--repeat 3`.
* Bad, because nothing forces a contributor to run them. `AGENTS.md` asks for the table in the PR of any change to a skill, and `--changed` picks the suites to run. What CI can check for free, it does: every shipped skill has a suite, and every suite's fixtures, assertion functions and metrics resolve.
* Bad, because the agent can still read skills installed in the user's home folder through its shell. The wrapper loads no user settings and points `adversarial-review`'s peer lookup at this repo, which covers the known case.

### Confirmation

`test/evals/run.test.mjs` and `test/evals/assert.test.mjs` cover the runner's counting, `--changed`, the baseline comparison and every shared assertion. `test/evals/configs.test.mjs` fails when a shipped skill has no suite or a suite names a missing fixture or assertion. All three run in CI with the other script tests. `node evals/run.mjs no-claudisms` runs end to end on a machine logged in to Claude Code.

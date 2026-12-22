---
status: accepted
date: 2026-12-22
decision-makers: Luke Oliff
---

# Test skill scripts with node:test on all three systems in CI

## Context and Problem Statement

Skills move mechanical work into scripts so they behave the same every run ([ADR 0002](./0002-cross-platform-node-scripts.md)). Until now no script had tests, so "behaves the same" and "runs on Windows, macOS and Linux" were claims, not evidence. `adversarial-review` blocks changes that alter code without a test that exercises it, and should meet its own bar. How should scripts be tested?

## Decision Drivers

* No new dependencies, in keeping with ADR 0002.
* Tests run on the three systems scripts promise to support.
* One command runs them all.

## Considered Options

* `node:test`, under `test/<skill>/`, run by `npm test` on a CI matrix of Ubuntu, macOS and Windows
* A test framework such as Vitest
* Tests inside each skill folder

## Decision Outcome

Chosen option: "`node:test` under `test/<skill>/`". `npm test` runs `node --test "test/**/*.test.mjs"`, and the `test` job in `check.yml` runs it on every pull request, on all three systems. It does not run on pushes to `main`, which have already passed it. Scripts export what their tests import and run their command-line entry only when invoked directly.

We rejected a framework, because it adds a dependency and the built-in runner covers what these scripts need.

We rejected tests inside skill folders, because skill folders ship to users, and tests are not part of the skill.

### Consequences

* Good, because cross-platform behaviour is checked on every pull request.
* Neutral, because the test glob needs Node 21 or later, while scripts still run on Node 18.
* Bad, because existing scripts have no tests yet. New and changed scripts get them; older ones get them when they are next changed.

### Confirmation

The `test` job in `.github/workflows/check.yml` passes on Ubuntu, macOS and Windows.

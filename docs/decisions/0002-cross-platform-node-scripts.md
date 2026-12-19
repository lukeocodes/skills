---
status: accepted
date: 2026-12-17
decision-makers: Luke Oliff
---

# Write every skill script in Node, with a preflight that names OS limits

## Context and Problem Statement

Skills ship scripts that do their mechanical work, so they behave the same every run. The first scripts were bash with grep, awk and sed. Those do not run on Windows without extra setup, and some failed on macOS's bash 3.2. In sandboxes and scratch instances (no network, no auth, read-only disk, missing tools) they failed with stack traces or half-finished runs. How should scripts be written so they run on Windows, macOS and Linux, and fail clearly where they cannot?

## Decision Drivers

* The same command works on Windows, macOS and Linux.
* No install step beyond one runtime most developers already have.
* An agent can tell "this environment cannot do it" apart from "the check found problems".
* Every check keeps working the same way after the change.

## Considered Options

* Node 18+ ES modules with no dependencies
* POSIX shell, with Git Bash or WSL required on Windows
* Python 3 scripts
* Shell and PowerShell versions of each script

## Decision Outcome

Chosen option: "Node 18+ ES modules with no dependencies", because Node behaves the same on all three systems, needs no package install, and agent harnesses that run JavaScript tooling already have it.

Every script starts with a preflight. If something it needs is missing (Node version, a command on PATH, `gh` auth, network, a writable temp folder, an OS-only tool), it prints `LIMITATION: <what>, on <OS> (<why>). <what to do>` and exits 4 before doing any work.

Exit codes are the same across the repo: 0 ok, 1 findings or action needed, 2 usage, 3 runtime or API error, 4 limitation.

We rejected "POSIX shell", because it needs Git Bash or WSL on Windows, and BSD and GNU tools differ.

We rejected "Python 3", because it is missing from default Windows installs, and its versions vary more between systems.

We rejected "shell and PowerShell versions", because two copies of every script drift apart.

### Consequences

* Good, because one script per job runs everywhere.
* Good, because an agent can see a limitation (exit 4) separately from a finding (exit 1).
* Bad, because Node 18+ is now required for every scripted skill.
* Bad, because some instrumentation exists only on one OS. The scripts name the nearest equivalent instead of hiding the gap.

### Confirmation

* Every file under `skills/*/*/scripts/` ends in `.mjs`. `node --check` passes on each.
* Each `SKILL.md` invokes scripts as `node scripts/<name>.mjs` and lists its needs in a `## Needs` section.

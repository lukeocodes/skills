---
status: accepted
date: 2026-12-17
decision-makers: Luke Oliff
---

# Ship the skills as a plugin from this repo's own marketplace

## Context and Problem Statement

These skills should be installable by anyone, in any agent harness, and stay current without the user copying files by hand. How should the repo be packaged so one source serves Claude Code, Codex, Copilot and everything else?

## Decision Drivers

* One source of truth for which skills ship.
* Managed installs that update themselves wherever a harness supports it.
* A fallback for harnesses with no plugin system.
* Skills not ready to ship (`deprecated/`) must never reach users.

## Considered Options

* Plugin manifest (`.claude-plugin/plugin.json` + `marketplace.json`) with an explicit `skills` array, plus skills.sh as fallback
* skills.sh only
* A flat `skills/` folder auto-discovered by every harness

## Decision Outcome

Chosen option: "Plugin manifest with an explicit `skills` array, plus skills.sh as fallback", because `plugin.json` accepts a list of skill paths, so only promoted buckets ship, and Codex and Copilot read the same `.claude-plugin/` manifests.

We rejected "skills.sh only", because it copies files the user then updates by hand.

We rejected "a flat `skills/` folder", because auto-discovery would ship deprecated skills too.

### Consequences

* Good, because one manifest serves Claude Code, Codex and Copilot.
* Good, because the shipped set is exactly the `skills` array.
* Bad, because every promoted skill needs a manual entry in `plugin.json`.
* Bad, because the plugin `version` must track `package.json`, or users never see an update.

### Confirmation

* `claude plugin validate . --strict` passes after any manifest change.
* `npm run check-plugin-version` passes, and `npm run version` keeps the versions in sync on release.
* `npm run check-frontmatter` passes in CI.

## More Information

The layout and conventions follow [mattpocock/skills](https://github.com/mattpocock/skills). Install wording lives in [`.agents/install-block.md`](../../.agents/install-block.md).

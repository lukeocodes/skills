---
status: accepted
date: 2026-12-22
decision-makers: Luke Oliff
---

# Lean on other people's skills as optional peers, asked about once

## Context and Problem Statement

`adversarial-review` is better with skills it does not own: Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling`, and this repo's own `prove-root-cause` and writing skills. A user who installs only this plugin may have none of them. Claude Code also ships a built-in `code-review`, so a name alone does not say which skill is installed. How should a skill depend on skills it cannot ship?

## Decision Drivers

* No rule is copied from another skill. Each rule has one owner, and copies drift.
* The review still runs, with less, when a peer is missing.
* The user is asked about a missing peer once, not every run.
* A different skill with the same name is not mistaken for the peer.

## Considered Options

* Optional peers, found by fingerprint, with the user's install or skip answer recorded
* Copy the rules this skill needs into its own `references/`
* Require the peers, and refuse to run without them

## Decision Outcome

Chosen option: "Optional peers, found by fingerprint, with the answer recorded". `scripts/peers.mjs` holds the one list of peers. It looks for each in the usual harness skill folders and confirms it by a fingerprint (a phrase in its `SKILL.md`, or a file it ships). For a peer that is missing with no recorded answer, the review asks once, in one question for all of them, and `peers.mjs record` saves `installed` or `skipped` in the user's config folder. A skipped peer is never offered again until the user runs `peers.mjs forget`.

We rejected copying the rules, because two copies of a rule drift, and the repo's convention is that each rule has one owner.

We rejected requiring the peers, because a review that will not run is worse than one that runs with fewer lenses sharpened.

### Consequences

* Good, because peers update on their own schedule and the review picks the changes up.
* Good, because the review works anywhere, and says which peers it used.
* Bad, because a fingerprint can break when a peer is rewritten. The peer then reads as missing, and the review asks about it once.
* Bad, because the review's state lives outside the repo, in the user's config folder.

### Confirmation

`test/adversarial-review/peers.test.mjs` covers fingerprint matching, nested plugin folders, the ask-once rule and a corrupt state file.

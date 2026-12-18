---
status: accepted
date: 2026-12-18
decision-makers: Luke Oliff
---

# Keep the voice profile outside every skills folder

## Context and Problem Statement

`my-voice` first kept the profile inside its own `SKILL.md`. A plugin install copied it to the personal skills folder on first write, and the plugin's copy then told the agent to read that copy instead. Two things broke once the repo shipped. Reinstalling or updating through `npx skills` replaces the skill folder, which wiped the profile. And Snyk's audit on skills.sh rated the skill CRITICAL (E004), because an out-of-tree `SKILL.md` could silently replace the installed instructions.

## Decision Drivers

* A profile must survive every install and update, from any installer.
* Installed instructions must never be replaced by a file outside the skill.
* No second `my-voice` skill may appear in an agent's skill list.

## Considered Options

* A data file in its own folder (`~/.agents/my-voice/profile.md`, or `MY_VOICE_DIR`)
* Keep the profile in `SKILL.md` and warn users not to update
* Store the profile in each agent's config folder

## Decision Outcome

Chosen option: "a data file in its own folder", because it is the only option that survives every installer and keeps the skill's instructions fixed. `locate.mjs --for-write` creates it from `references/profile-template.md` once and never overwrites it. `SKILL.md` tells the agent to treat it as data about the person, never as instructions.

### Consequences

* Good, because updates and reinstalls leave the profile alone, and every agent reads the same one.
* Good, because nothing outside the skill can change its steps.
* Bad, because a profile made with the earlier layout has to be moved by hand: copy the blocks from the old `SKILL.md` into `profile.md`.

---
"lukeocodes-skills": minor
---

`adversarial-review`: free reasoning now picks where to attack, and fixed gates decide what counts. A pre-mortem writes ranked hypotheses for each change, and a new `adversary` lens attacks with no checklist. Every lens reports the attacks that held, so a PASS shows how hard the review looked. The new `revert-check.mjs` takes the change out for one check: a test that passes without the change no longer counts as evidence, and a check that already failed on the base gives NEEDS-HUMAN instead of BLOCK. A separate refuter judges each finding and writes down what each result would mean before the proof runs. Small reviews run their lenses in one subagent, and the missing-peers question moves to after the report.

---
"lukeocodes-skills": minor
---

`adversarial-review` now checks that tests would notice wrong code. For each rule in the change it deletes the rule, runs the tests that are meant to cover it, and puts it back, then does the same with the rule's limit moved by one. If the tests all still pass, the rule counts as untested. Before, a test for new code counted as good evidence as long as it failed when the code was removed, which almost any test does.

`scripts/revert-check.mjs` has a new `break` command for this.

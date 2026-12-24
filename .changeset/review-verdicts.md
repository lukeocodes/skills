---
"lukeocodes-skills": minor
---

`adversarial-review` has a short report and can review a GitHub pull request. It ends in one of seven verdicts (approve, approve with comments, needs info, three kinds of reject, or hold) in place of PASS, BLOCK and NEEDS-HUMAN, then one line per comment with a severity. Nits are only counted, and the full evidence is shown when asked for.

`scripts/pr-review.mjs` checks a pull request out in a temporary worktree, works out the verdict, and posts one review with inline comments and suggestions. You pick what goes up: everything, no nits, only blockers, chosen numbers, or just the verdict. Nothing is posted until you do.

The skill's scripts also accept the real path of the temp folder on macOS, which they used to refuse.

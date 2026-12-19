---
"lukeocodes-skills": minor
---

Scripts now only read and write files inside the current folder, the home folder or a temp folder (the system one, or `/tmp`). A path anywhere else exits 2 with `path outside the current, home or temp folder`. This closes Snyk Code's path traversal findings.

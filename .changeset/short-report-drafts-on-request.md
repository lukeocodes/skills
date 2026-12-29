---
"lukeocodes-skills": minor
---

`adversarial-review` now opens with a few lines: the verdict, the biggest problems with what it would do about each, and one question. Everything else is a count until you ask to see it.

It writes a pull request comment only when you ask for one, in your voice if you have `my-voice` or another voice or writing skill. It shows you the draft and any suggestion word for word, and posts only after you have seen it and said to send it.

In `scripts/pr-review.mjs`, `report` takes `--show`, `post` works on drafted items only, and `--send` needs the code printed with the drafts. The `--level` option is gone.

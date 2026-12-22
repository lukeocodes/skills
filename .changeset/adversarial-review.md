---
"lukeocodes-skills": minor
---

New skill: `adversarial-review` (user-invoked). It tries to break a change, or any artifact (code, infra, config, prompts, prose), and keeps only findings it can prove with a test, a command or a quoted contradiction. CI, local checks and tests for the changed behaviour decide the verdict: PASS, BLOCK or NEEDS-HUMAN. It leans on peer skills when they are installed (`prove-root-cause`, Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling`, and the writing skills) and asks about missing ones once.

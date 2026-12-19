---
"lukeocodes-skills": minor
---

`my-voice` keeps the profile in `profile.md` in its own folder (`~/.agents/my-voice`, or `MY_VOICE_DIR`), outside every skills folder, so installs and updates no longer wipe it. The skill treats the profile as data and no longer defers to a copied `SKILL.md`. To move a profile made with 0.1.0, copy its blocks into `profile.md`.

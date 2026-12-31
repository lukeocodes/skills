# lukeocodes-skills

## 0.9.1

### Patch Changes

- [#32](https://github.com/lukeocodes/skills/pull/32) [`6177585`](https://github.com/lukeocodes/skills/commit/61775858aae8bb514201ad02143d6739814c1fa4) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `adversarial-review` says plainly, in every step, what the job is: a review before merge that lists defects for the author to fix. Hypotheses, findings, proofs and drafted comments name the missing check and the fix, never a working exploit. Refuters now get their own brief.

  When the model's safeguards stop a lens or a refuter, the skill does not retry or reword the request. It says what did not run. It will not approve without a stopped lens, and a finding whose refuter was stopped becomes a question.

## 0.9.0

### Minor Changes

- [#30](https://github.com/lukeocodes/skills/pull/30) [`2c62239`](https://github.com/lukeocodes/skills/commit/2c622399a9ba4d4cf60475a4ce2a3d30a2b702bc) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `adversarial-review` now opens with a few lines: the verdict, the biggest problems with what it would do about each, and one question. Everything else is a count until you ask to see it.

  It writes a pull request comment only when you ask for one, in your voice if you have `my-voice` or another voice or writing skill. It shows you the draft and any suggestion word for word, and posts only after you have seen it and said to send it.

  In `scripts/pr-review.mjs`, `report` takes `--show`, `post` works on drafted items only, and `--send` needs the code printed with the drafts. The `--level` option is gone.

## 0.8.0

### Minor Changes

- [#29](https://github.com/lukeocodes/skills/pull/29) [`914fa6e`](https://github.com/lukeocodes/skills/commit/914fa6eac62b470c7629443e4521aaad412c56bc) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `adversarial-review` now checks that tests would notice wrong code. For each rule in the change it deletes the rule, runs the tests that are meant to cover it, and puts it back, then does the same with the rule's limit moved by one. If the tests all still pass, the rule counts as untested. Before, a test for new code counted as good evidence as long as it failed when the code was removed, which almost any test does.

  `scripts/revert-check.mjs` has a new `break` command for this.

- [#26](https://github.com/lukeocodes/skills/pull/26) [`2737a50`](https://github.com/lukeocodes/skills/commit/2737a50ed5570fee50c39bac3a2a7acc457430e9) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `adversarial-review` has a short report and can review a GitHub pull request. It ends in one of seven verdicts (approve, approve with comments, needs info, three kinds of reject, or hold) in place of PASS, BLOCK and NEEDS-HUMAN, then one line per comment with a severity. Nits are only counted, and the full evidence is shown when asked for.

  `scripts/pr-review.mjs` checks a pull request out in a temporary worktree, works out the verdict, and posts one review with inline comments and suggestions. You pick what goes up: everything, no nits, only blockers, chosen numbers, or just the verdict. Nothing is posted until you do.

  The skill's scripts also accept the real path of the temp folder on macOS, which they used to refuse.

## 0.7.0

### Minor Changes

- [#24](https://github.com/lukeocodes/skills/pull/24) [`758b9be`](https://github.com/lukeocodes/skills/commit/758b9be972a7457fc23cfe995e15492da94e6923) Thanks [@lukeocodes](https://github.com/lukeocodes)! - New `writing-anatomy` skill: plan a piece down to the sentence and get a prompt for a writing agent. `scripts/anatomy.mjs` takes a form, a length and optional settings (sections, sentences per paragraph, sentence length and variety, the mix of sentence jobs, quotes, questions, verdicts, where the answer goes, how it ends) and prints the prompt. Settings past their limit for that length are clamped, with a note. The presets are counts from tagging every sentence of ten well-known pieces. The prompt makes the writer ask for or research missing facts before drafting. `writing-formula` gains an optional step that calls it when the user wants control below the sections.

  New `anatomy-review` skill, the reverse: measure a finished piece, tag what each sentence does with a subagent that never sees the suggestion, match it to the nearest measured form (`anatomy.mjs --match`), and compare the two with `diff.mjs`, which names every judging sentence. Changes go judgement first, then structure, then job mix, and keep the writer's voice; `measure.mjs --baseline` flags voice drift after edits are applied. Every review also grades the slop tells that hold for any form (voice slop: too many verdicts and overtures, paragraphs ending on verdicts, a job change almost every line; template slop: flat sentence lengths), set from tagging ten real pieces and eleven public AI-written ones, and lists every sentence with a number, name, quote or citation to be checked against a source. It also runs no-claudisms' validator on the piece (`diff.mjs --claudisms`) and grades its hit rate as word slop, which catches the AI pieces the structure tells miss. Both skills ship with tests.

## 0.6.0

### Minor Changes

- [#19](https://github.com/lukeocodes/skills/pull/19) [`e4d1602`](https://github.com/lukeocodes/skills/commit/e4d1602a2916ad08ecb382c62944bc3770bca2d0) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `adversarial-review`: free reasoning now picks where to attack, and fixed gates decide what counts. A pre-mortem writes ranked hypotheses for each change, and a new `adversary` lens attacks with no checklist. Every lens reports the attacks that held, so a PASS shows how hard the review looked. The new `revert-check.mjs` takes the change out for one check: a test that passes without the change no longer counts as evidence, and a check that already failed on the base gives NEEDS-HUMAN instead of BLOCK. A separate refuter judges each finding and writes down what each result would mean before the proof runs. Small reviews run their lenses in one subagent, and the missing-peers question moves to after the report.

## 0.5.0

### Minor Changes

- [#17](https://github.com/lukeocodes/skills/pull/17) [`d3ec176`](https://github.com/lukeocodes/skills/commit/d3ec176ee1ab8dfb03d3c58d77a4e8bfd165fb37) Thanks [@lukeocodes](https://github.com/lukeocodes)! - New skill: `adversarial-review` (user-invoked). It tries to break a change, or any artifact (code, infra, config, prompts, prose), and keeps only findings it can prove with a test, a command or a quoted contradiction. CI, local checks and tests for the changed behaviour decide the verdict: PASS, BLOCK or NEEDS-HUMAN. It leans on peer skills when they are installed (`prove-root-cause`, Matt Pocock's `code-review`, `tdd`, `codebase-design`, `diagnosing-bugs` and `domain-modeling`, and the writing skills) and asks about missing ones once.

## 0.4.0

### Minor Changes

- [#13](https://github.com/lukeocodes/skills/pull/13) [`6aaf5f1`](https://github.com/lukeocodes/skills/commit/6aaf5f1c8f084539fd8ca276fdd66d34aad49888) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Scripts now only read and write files inside the current folder, the home folder or a temp folder (the system one, or `/tmp`). A path anywhere else exits 2 with `path outside the current, home or temp folder`. This closes Snyk Code's path traversal findings.

## 0.3.1

### Patch Changes

- [#11](https://github.com/lukeocodes/skills/pull/11) [`5eb2fc6`](https://github.com/lukeocodes/skills/commit/5eb2fc63fff25e1422e688b745bab70348c17d81) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Every pull request and push to `main` now runs Snyk's skill scanner and Snyk Code. The scan can also be run by hand from the Actions tab. No skill content changed.

## 0.3.0

### Minor Changes

- [#8](https://github.com/lukeocodes/skills/pull/8) [`53115b2`](https://github.com/lukeocodes/skills/commit/53115b243e3aeb605edfd515e3f14027fc20019d) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Close Snyk Code's High findings. `my-voice` and `voice-interview` find profile blocks with a text search instead of a regex built from the block key. `watch-pr`'s `--ignore-check` now takes plain text that a check name must contain, not a regex. `my-voice`'s ingest hashes with SHA-256.

## 0.2.1

### Patch Changes

- [#4](https://github.com/lukeocodes/skills/pull/4) [`161dbb8`](https://github.com/lukeocodes/skills/commit/161dbb8357626bab8a1cdf8ba63c9b03a4317d4a) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Close the Snyk findings on `seo`, `aeo` and `oss-legal-review`. `indexnow-check.mjs` reads the key from the key file (`--key-file`) and never prints it, and `--new <folder>` writes the key file instead of printing the key. `robots-check.mjs` echoes only rule patterns that look like URL paths. `oss-legal-review` stores trufflehog findings as locations only (`trufflehog-findings.tsv`), never secret values, and the agent never rewrites history or force-pushes. All three skills treat fetched or scanned text as data.

## 0.2.0

### Minor Changes

- [#2](https://github.com/lukeocodes/skills/pull/2) [`6a743f2`](https://github.com/lukeocodes/skills/commit/6a743f2080e735c3dbf0ae2224bf0799b814f8af) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `my-voice` keeps the profile in `profile.md` in its own folder (`~/.agents/my-voice`, or `MY_VOICE_DIR`), outside every skills folder, so installs and updates no longer wipe it. The skill treats the profile as data and no longer defers to a copied `SKILL.md`. To move a profile made with 0.1.0, copy its blocks into `profile.md`.

## 0.1.0

### Minor Changes

- [`47d7183`](https://github.com/lukeocodes/skills/commit/47d71835df97b5deb7e1a32da030f60a919c5199) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Add the `engineering` bucket: `prove-root-cause` and `watch-pr`. Every skill script is now Node 18+ and runs on Windows, macOS and Linux, with a preflight that reports environment limits (exit 4) before doing any work.

- [`47d7183`](https://github.com/lukeocodes/skills/commit/47d71835df97b5deb7e1a32da030f60a919c5199) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Add the `legal` bucket with `oss-legal-review`: scripted licence, secrets, history and provenance clearance before open source work, with a fixed checklist and a PASS, FLAG or LEGAL-REVIEW report.

- [`47d7183`](https://github.com/lukeocodes/skills/commit/47d71835df97b5deb7e1a32da030f60a919c5199) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Add the `writing` bucket: `my-voice` with `voice-from-samples`, `voice-from-web` and `voice-interview`, plus `no-claudisms`, `writing-formula`, `elements-of-style`, `diataxis`, `seo` and `aeo`.

### Patch Changes

- [`980a2cb`](https://github.com/lukeocodes/skills/commit/980a2cbcaae3b90bc90087da027e39cacb345bfb) Thanks [@lukeocodes](https://github.com/lukeocodes)! - List sources in `prove-root-cause`, `watch-pr`, `voice-from-samples` and `voice-from-web`.

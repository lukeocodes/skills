# lukeocodes-skills

## 0.4.0

### Minor Changes

- [#13](https://github.com/lukeocodes/skills/pull/13) [`6abf95e`](https://github.com/lukeocodes/skills/commit/6abf95e159edbadf16c9c85b92e1d51386fa44ca) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Scripts now only read and write files inside the current folder, the home folder or a temp folder (the system one, or `/tmp`). A path anywhere else exits 2 with `path outside the current, home or temp folder`. This closes Snyk Code's path traversal findings.

## 0.3.1

### Patch Changes

- [#11](https://github.com/lukeocodes/skills/pull/11) [`65b8c76`](https://github.com/lukeocodes/skills/commit/65b8c76f781387538f351e6c7dbee427a9f00fd4) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Every pull request and push to `main` now runs Snyk's skill scanner and Snyk Code. The scan can also be run by hand from the Actions tab. No skill content changed.

## 0.3.0

### Minor Changes

- [#8](https://github.com/lukeocodes/skills/pull/8) [`26f9e1b`](https://github.com/lukeocodes/skills/commit/26f9e1b44e49084fcebdfeb2430ff5b7bd938b06) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Close Snyk Code's High findings. `my-voice` and `voice-interview` find profile blocks with a text search instead of a regex built from the block key. `watch-pr`'s `--ignore-check` now takes plain text that a check name must contain, not a regex. `my-voice`'s ingest hashes with SHA-256.

## 0.2.1

### Patch Changes

- [#4](https://github.com/lukeocodes/skills/pull/4) [`df32db8`](https://github.com/lukeocodes/skills/commit/df32db890353768d58174f3db433b4202f670317) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Close the Snyk findings on `seo`, `aeo` and `oss-legal-review`. `indexnow-check.mjs` reads the key from the key file (`--key-file`) and never prints it, and `--new <folder>` writes the key file instead of printing the key. `robots-check.mjs` echoes only rule patterns that look like URL paths. `oss-legal-review` stores trufflehog findings as locations only (`trufflehog-findings.tsv`), never secret values, and the agent never rewrites history or force-pushes. All three skills treat fetched or scanned text as data.

## 0.2.0

### Minor Changes

- [#2](https://github.com/lukeocodes/skills/pull/2) [`b7b567d`](https://github.com/lukeocodes/skills/commit/b7b567d163353ac7ffb63fa273d45b3bf62fd848) Thanks [@lukeocodes](https://github.com/lukeocodes)! - `my-voice` keeps the profile in `profile.md` in its own folder (`~/.agents/my-voice`, or `MY_VOICE_DIR`), outside every skills folder, so installs and updates no longer wipe it. The skill treats the profile as data and no longer defers to a copied `SKILL.md`. To move a profile made with 0.1.0, copy its blocks into `profile.md`.

## 0.1.0

### Minor Changes

- [`7be141f`](https://github.com/lukeocodes/skills/commit/7be141fb129cf1220d1db6f2cf9759eca752f848) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Add the `engineering` bucket: `prove-root-cause` and `watch-pr`. Every skill script is now Node 18+ and runs on Windows, macOS and Linux, with a preflight that reports environment limits (exit 4) before doing any work.

- [`7be141f`](https://github.com/lukeocodes/skills/commit/7be141fb129cf1220d1db6f2cf9759eca752f848) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Add the `legal` bucket with `oss-legal-review`: scripted licence, secrets, history and provenance clearance before open source work, with a fixed checklist and a PASS, FLAG or LEGAL-REVIEW report.

- [`7be141f`](https://github.com/lukeocodes/skills/commit/7be141fb129cf1220d1db6f2cf9759eca752f848) Thanks [@lukeocodes](https://github.com/lukeocodes)! - Add the `writing` bucket: `my-voice` with `voice-from-samples`, `voice-from-web` and `voice-interview`, plus `no-claudisms`, `writing-formula`, `elements-of-style`, `diataxis`, `seo` and `aeo`.

### Patch Changes

- [`b08eec3`](https://github.com/lukeocodes/skills/commit/b08eec3785fc6c20efc708ac5613147cc6b1894f) Thanks [@lukeocodes](https://github.com/lukeocodes)! - List sources in `prove-root-cause`, `watch-pr`, `voice-from-samples` and `voice-from-web`.

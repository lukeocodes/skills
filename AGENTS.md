Skills are organized into bucket folders under `skills/`:

- `writing/` (promoted): writing as a specific person, and writing well. Each skill owns one concern, and no skill restates or names another's rules. The exception: `voice-*` skills write into `my-voice`, through `my-voice`'s own scripts.
- `engineering/` (promoted): daily code work. Each skill does one job and ships the script that does it.
- `legal/` (promoted): evidence-gathering before code, data or models go public. Not legal advice; what a script cannot clear goes to a person.
- `deprecated/`: no longer used. Not shipped. Create it when the first skill retires.

When a bucket is added, list it here, say whether it is **promoted** (shipped) or not, and give it a `README.md`.

Every skill in a promoted bucket must have a reference in the top-level `README.md` and an entry in `.claude-plugin/plugin.json`'s `skills` array (the plugin ships exactly the promoted set). Skills in non-promoted buckets must not appear in either.

Install commands are copied verbatim from [.agents/install-block.md](./.agents/install-block.md). `.claude-plugin/marketplace.json` is the repo's own marketplace, and every agent with a plugin system installs from it. Run `claude plugin validate . --strict` after touching either manifest. [ADR 0001](./docs/decisions/0001-ship-as-a-plugin.md) records why.

Each skill entry in the top-level `README.md` must link the skill name to its `SKILL.md`.

Each bucket folder has a `README.md` that lists every skill in the bucket with a one-line description, with the skill name linked to its `SKILL.md`. Promoted bucket `README.md`s and the top-level `README.md` group entries into **User-invoked** and **Model-invoked**; non-promoted bucket `README.md`s use a flat list.

Skills in promoted buckets also have a human-facing docs page at `docs/<bucket>/<skill-name>.md` (the docs tree mirrors the promoted bucket folders under `skills/`). When you add, rename, or change the behaviour of a promoted skill, create or re-sync its docs page following [.agents/writing-docs.md](./.agents/writing-docs.md). A finished page carries four sections: **What it does**, **When to use it**, **Common questions**, and **It's working if**. Skills in non-promoted buckets get **no** docs page. The one exception is a promoted skill removed outright: its page stays, marked archived (see `writing-docs.md`).

Every `SKILL.md` is either user-invoked (`disable-model-invocation: true` plus `policy.allow_implicit_invocation: false` in `agents/openai.yaml`, reachable only by the human) or model-invoked (model- or user-reachable). See [.agents/invocation.md](./.agents/invocation.md).

To (re)link every shipped skill into the local harness skill directories, run `node scripts/link-skills.mjs` (on Windows it needs Developer Mode or an administrator shell to create links). Each entry is a symlink into this repo, so a `git pull` keeps installed skills current; re-run the script after adding, removing, or renaming a skill.

Decisions are recorded as [MADR](https://adr.github.io/madr/) files in `docs/decisions/`, numbered `NNNN-title-with-dashes.md`. Start each from `docs/decisions/adr-template.md`. Record a decision when it is hard to reverse, surprising without context, or settles a choice between real alternatives.

No em-dashes anywhere in this repo's prose (`SKILL.md` files, docs, `README.md`, `CHANGELOG.md`, ADRs, changesets, code comments). Where a sentence reaches for one, rewrite it instead with a comma, colon, period, parentheses, or a conjunction, whichever the sentence actually wants; never do a blind character substitution.

Every skill that dispatches a subagent says to start it with a fresh context window. Some harnesses fork the parent conversation by default, and a fork inherits the parent's context, which is what the subagent was meant to escape.

Every change to a shipped skill ships with a changeset (`npx changeset`).

A skill is a folder: `SKILL.md`, `agents/openai.yaml`, and optionally `scripts/` and `references/`. Scripts are Node 18+ `.mjs` files with no dependencies, invoked as `node scripts/<name>.mjs`, and must run on Windows, macOS and Linux. Each starts with a preflight that prints `LIMITATION: ...` and exits 4 when the environment cannot run it (missing tool, auth, network, writable folder, or an OS-only feature). Exit codes: 0 ok, 1 findings, 2 usage, 3 runtime error, 4 limitation. [ADR 0002](./docs/decisions/0002-cross-platform-node-scripts.md) records why. New and changed scripts ship with `node:test` tests in `test/<skill-name>/`, run by `npm test` and by CI on every pull request, on Ubuntu, macOS and Windows ([ADR 0005](./docs/decisions/0005-scripts-have-tests-run-in-ci.md)). Prefer a script over an instruction wherever the work can be checked or done mechanically, so a skill behaves the same every run. `SKILL.md` says exactly when to run each script and what to do with each kind of result. Judgement that cannot be scripted is an ordered checklist with a fixed output format.

Skills are evaluated with promptfoo in `evals/`: does the agent load the skill when it should, follow its steps, and end better off than without it. Run them locally, never in CI ([ADR 0007](./docs/decisions/0007-skill-evals-with-promptfoo-run-locally.md)). Every shipped skill has a suite in `evals/<bucket>/<skill>/` (`test/evals/configs.test.mjs` fails without one). A PR that changes a skill's `SKILL.md`, `references/` or `scripts/`, or anything in `evals/`, runs `npm run eval -- --changed` and pastes the table it prints into the PR. How to run, read and write suites: [.agents/evals.md](./.agents/evals.md).

A skill that adapts public material, or relies on a documented method, file format or API, lists each source in a `## Sources` section in its `SKILL.md`. A skill built only from its own design (a template or a question list) needs none. A skill folder whose sources require a different licence carries its own `LICENSE.md`.

## Agent skills

### Triage labels

Canonical names, unchanged. See `docs/agents/triage-labels.md`. Issues are judged against [`SCOPE.md`](./SCOPE.md).

CI runs Snyk's skill scanner on every pull request and push to `main` (the `skill-scan` job in `.github/workflows/check.yml`), pinned to `snyk-agent-scan@0.7.4`. It reports risks by name (`prompt_injection_skill_instructions`, `insecure_credential_handling`, ...) where skills.sh shows the older codes (E004, W007, ...); [the risk list](https://github.com/snyk/agent-scan/blob/main/docs/risks.md) maps them. Fix every finding before merging. One risk is skipped on purpose: `third_party_content_exposure`, because `aeo`, `voice-from-web` and `oss-legal-review` exist to read content other people wrote. Each must keep telling the agent to treat that content as data, and a local run without the flag still shows the risk. The free tier has a daily limit; hitting it warns rather than fails. To scan again without a pull request, run the Check workflow from the Actions tab. To run it locally: `SNYK_TOKEN=<token> uvx snyk-agent-scan@0.7.4 scan skills/*/`. It sends each skill's content to Snyk's API.

CI also runs Snyk Code on the scripts (the `code-scan` job, pinned to `snyk@1.1309.0`) and fails on any finding, whatever its severity. Both Snyk jobs are required checks on `main`, so a finding blocks the merge. Fix it in code; never ignore a finding in Snyk or skip a check to get a PR through. A finding you believe is a false positive goes to Luke. The version pull request's Check run waits for approval because GITHUB_TOKEN opened it; the Release workflow approves it. If that step warns, approve it with `gh api -X POST repos/lukeocodes/skills/actions/runs/<run id>/approve`. Never build a `RegExp` from a command-line argument or file content; search with `indexOf` or `includes` instead. Every path a script takes from its arguments goes through `safePath()` (in `scripts/lib/`) before it is read or written: it resolves the path and refuses anything outside the current folder, the home folder or a temp folder. To run it locally: `SNYK_TOKEN=<token> npx snyk@1.1309.0 code test`.

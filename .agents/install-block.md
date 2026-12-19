# The canonical install block

One install story, one wording. `README.md`, `.changeset/*`, and every page under `docs/` must say **this** and nothing else. Change it here first, then propagate.

## Managed installs first

Lead with installs that update themselves. Fall back to skills.sh, labelled "manual updates", only for agents that have no such install. Call a route managed only if it updates without the user running a command. Put any one-time opt-in beside its install command. Never promise "instant".

Every managed route installs from this repo's own marketplace, `.claude-plugin/marketplace.json` and `plugin.json`. Those routes reinstall only when the `version` in `plugin.json` changes. The Release workflow runs `npm run version`, which copies that field from `package.json`, so users get a release when the "chore: version skills" PR merges.

| Agent         | Route                            | Updates itself?                                                  |
| ------------- | -------------------------------- | ---------------------------------------------------------------- |
| Claude Code   | `@lukeocodes` marketplace        | Untested. Verify before claiming it                              |
| Codex         | `@lukeocodes` marketplace        | Untested. Verify before claiming it                              |
| Copilot CLI   | `@lukeocodes` marketplace        | Untested. Needs a one-time `autoUpdate: true`                    |
| VS Code       | Chat: Install Plugin From Source | Untested                                                         |
| Gemini CLI    | `gemini skills install` (copies) | No                                                               |
| Everyone else | skills.sh                        | No. Run `npx skills update`, and re-run `add` for new skills     |

Every row is untested until someone runs it against this repo and records the date and version here.

## Claude Code

<canonical-block name="claude-code">

```bash
claude plugin marketplace add lukeocodes/skills
claude plugin install lukeocodes-skills@lukeocodes
```

</canonical-block>

## Codex

<canonical-block name="codex">

```bash
codex plugin marketplace add lukeocodes/skills
codex plugin add lukeocodes-skills@lukeocodes
```

</canonical-block>

## GitHub Copilot (CLI and VS Code)

Use the marketplace, not `copilot plugin install lukeocodes/skills`. Copilot has deprecated direct repo installs, and they can't auto-update.

<canonical-block name="copilot">

```bash
copilot plugin marketplace add lukeocodes/skills
copilot plugin install lukeocodes-skills@lukeocodes
```

Then, once, add to `~/.copilot/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "lukeocodes": { "source": { "source": "github", "repo": "lukeocodes/skills" }, "autoUpdate": true }
  }
}
```

In VS Code, run **Chat: Install Plugin From Source** and enter `https://github.com/lukeocodes/skills`.

</canonical-block>

## Gemini CLI

Gemini doesn't read `.claude-plugin`, and `--path` takes one bucket. One install per promoted bucket gives exactly the promoted set.

<canonical-block name="gemini">

```bash
gemini skills install https://github.com/lukeocodes/skills.git --path skills/<bucket>
```

Re-run to update.

</canonical-block>

## Every other agent, or editable files (skills.sh)

`-a` preselects the agent. Prefer skills.sh to an agent's own repo installer, because those also pull in non-promoted buckets. `npx skills update` skips skills added upstream since `add`, so the block tells users to re-run `add`.

<canonical-block name="other-agents">

```bash
npx skills@latest add lukeocodes/skills -a <agent>  # cursor, opencode, windsurf, amp; omit -a to choose
```

To update, run `npx skills@latest update`, and re-run `add` to pick up new skills.

</canonical-block>

Use the single-skill form wherever one skill is named on its own.

<canonical-block name="skills-sh-one-skill">

```bash
npx skills@latest add lukeocodes/skills --skill=<name>
```

```bash
npx skills@latest update <name>
```

</canonical-block>

`skills@latest` is the pinned spelling everywhere.

## The two routes are exclusive

The plugin is a managed, read-only bundle you subscribe to. skills.sh writes files you own and edit. Installing both leaves the user with every skill twice: always say "pick one".

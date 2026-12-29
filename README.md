# Skills

My agent skills. Small, composable, and they work with any harness.

## Installation

A plugin updates itself. [skills.sh](https://skills.sh) copies editable files into your project, and you update them by hand. Pick one per agent, because installing both gives you every skill twice.

<details>
<summary><strong>Claude Code</strong></summary>

```bash
claude plugin marketplace add lukeocodes/skills
claude plugin install lukeocodes-skills@lukeocodes
```

</details>

<details>
<summary><strong>Codex</strong></summary>

```bash
codex plugin marketplace add lukeocodes/skills
codex plugin add lukeocodes-skills@lukeocodes
```

</details>

<details>
<summary><strong>GitHub Copilot</strong> (CLI and VS Code)</summary>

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

</details>

<details>
<summary><strong>Any other agent, or editable files</strong> (manual updates)</summary>

```bash
npx skills@latest add lukeocodes/skills -a <agent>  # cursor, opencode, windsurf, amp; omit -a to choose
```

To update, run `npx skills@latest update`, and re-run `add` to pick up new skills.

</details>

## Skills

### Writing

User-invoked:

- **[voice-from-samples](./skills/writing/voice-from-samples/SKILL.md)**: Update your voice profile from your own writing.
- **[voice-from-web](./skills/writing/voice-from-web/SKILL.md)**: Update your voice profile from your public footprint, with sources.
- **[voice-interview](./skills/writing/voice-interview/SKILL.md)**: Fill gaps in your voice profile by answering questions.

Model-invoked:

- **[my-voice](./skills/writing/my-voice/SKILL.md)**: How you write in DMs, public channels, private channels, publications and formal correspondence.
- **[no-claudisms](./skills/writing/no-claudisms/SKILL.md)**: Strip the tells that mark text as machine-written.
- **[writing-formula](./skills/writing/writing-formula/SKILL.md)**: Shape a whole article around one reader and one point.
- **[writing-anatomy](./skills/writing/writing-anatomy/SKILL.md)**: Plan a piece down to the sentence and get a prompt for a writing agent.
- **[anatomy-review](./skills/writing/anatomy-review/SKILL.md)**: Review a draft's anatomy against its form and suggest edits that keep the voice.
- **[elements-of-style](./skills/writing/elements-of-style/SKILL.md)**: Strunk's 1918 sentence and paragraph rules.
- **[diataxis](./skills/writing/diataxis/SKILL.md)**: Tutorials, how-to guides, reference and explanation, kept apart.
- **[seo](./skills/writing/seo/SKILL.md)**: Get found in web search.
- **[aeo](./skills/writing/aeo/SKILL.md)**: Get quoted by answer engines.

### Engineering

User-invoked:

- **[adversarial-review](./skills/engineering/adversarial-review/SKILL.md)**: Try to break a change and keep only proven findings, then get one verdict, the problems that matter most, and pull request comments drafted when you ask.

Model-invoked:

- **[prove-root-cause](./skills/engineering/prove-root-cause/SKILL.md)**: Prove why something happens before saying so or fixing it.
- **[watch-pr](./skills/engineering/watch-pr/SKILL.md)**: Watch GitHub PRs until they merge or need action.

### Legal

Model-invoked:

- **[oss-legal-review](./skills/legal/oss-legal-review/SKILL.md)**: Clear licences, secrets and history before open source work. Not legal advice.

## Credit

The repo layout and conventions are borrowed from [Matt Pocock's skills](https://github.com/mattpocock/skills).

## License

[MIT](./LICENSE), except [`skills/writing/diataxis/`](./skills/writing/diataxis/LICENSE.md), which is [CC BY-SA 4.0](./skills/writing/diataxis/LICENSE.md) because it is adapted from [Diátaxis](https://diataxis.fr) by Daniele Procida.

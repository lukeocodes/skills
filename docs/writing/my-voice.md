## What it does

Holds one person's writing profile and writes as them. The profile is the skill file itself: who the person is, rules that apply everywhere, and a section per register (DMs, public channels, private channels, publications, formal correspondence) with style notes, banned phrases, examples and measured numbers. It ships empty. Nothing in it is a general writing rule, so a draft sounds like the person rather than like good writing in general.

## When to use it

Type `/my-voice`, or the agent uses it automatically when text will go out under your name: a Slack reply, a PR comment, an email, a post.

| You want | Do |
|---|---|
| Something written as you | Ask for it. The agent picks the register and checks the draft |
| To fill the profile from your own writing | Run [`/voice-from-samples`](./voice-from-samples.md) |
| To fill it from what is public about you | Run [`/voice-from-web`](./voice-from-web.md) |
| To fill it by answering questions | Run [`/voice-interview`](./voice-interview.md) |

## Registers

The same person writes differently in a DM and in a letter to a bank. The profile keeps those apart, and a draft is only checked against the register it is written in.

## Common questions

**I installed the plugin. Where do my edits go?**
A plugin install is replaced on every update. The first time a capture skill writes to the profile, it copies it into your personal skills folder and edits that copy. The plugin's copy then defers to yours.

**What does it need to run?**
Node 18 or later, on Windows, macOS or Linux. Nothing else. If the profile sits in a plugin cache and the agent cannot tell where your personal skills folder is, it says so with a `LIMITATION:` line; set `MY_VOICE_DIR` to a folder of your own.

**Does it work with an empty profile?**
Yes, but it says so once and writes plainly. The checks that need numbers wait until a register has 20 samples.

## It's working if

- The draft check comes back clean before you see the draft.
- A DM and a formal email written in the same session sound different, and both sound like you.

## Where it fits

The centre of the voice set. The three capture skills only exist to fill it.

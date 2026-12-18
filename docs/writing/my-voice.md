## What it does

Holds one person's writing profile and writes as them. The profile is a file of its own, `profile.md`: who the person is, rules that apply everywhere, and a section per register (DMs, public channels, private channels, publications, formal correspondence) with style notes, banned phrases, examples and measured numbers. It ships empty. Nothing in it is a general writing rule, so a draft sounds like the person rather than like good writing in general.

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

**Where does my profile live?**
In `~/.agents/my-voice/profile.md`, or in the folder `MY_VOICE_DIR` points to. It sits outside every skills folder, so installing or updating the skills never touches it, and every agent on the machine reads the same profile. The first capture skill you run creates it.

**What does it need to run?**
Node 18 or later, on Windows, macOS or Linux. Nothing else. Without a home folder it says so with a `LIMITATION:` line; set `MY_VOICE_DIR` to a folder of your own.

**Does it work with an empty profile?**
Yes, but it says so once and writes plainly. The checks that need numbers wait until a register has 20 samples.

## It's working if

- The draft check comes back clean before you see the draft.
- A DM and a formal email written in the same session sound different, and both sound like you.

## Where it fits

The centre of the voice set. The three capture skills only exist to fill it.

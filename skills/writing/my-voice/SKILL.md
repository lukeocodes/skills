---
name: my-voice
description: "The writing profile of the person you write on behalf of: who they are, and how they write in DMs, public channels, private channels, publications and formal correspondence. Use whenever text will be sent, posted or published as the user, including when they say \"in my voice\", \"as me\", \"reply for me\", \"draft a message\", \"write my post\", \"answer this email\", or ask for a PR comment, Slack message, email, blog post or letter they will send under their own name."
---

# My voice

This file is the profile. The sections below the line are filled in over time, by hand or by the voice capture skills. Nothing in this file is a generic writing rule: every line describes one person.

## Before writing

1. Run `node scripts/locate.mjs` from this skill's folder. If it prints a folder other than this one, stop reading this file and read `SKILL.md` in the printed folder instead. That copy is the user's edited profile.
2. Pick the register from the table. If two fit, take the more formal one.

   | Register | Use for |
   |---|---|
   | `dm` | One-to-one or small group direct messages |
   | `public-channel` | Open chat channels, public issue and PR comments, forum replies, social posts |
   | `private-channel` | Team or invite-only channels, internal threads |
   | `publication` | Blog posts, articles, docs, newsletters, talks written out |
   | `formal` | Email and letters to people outside the user's circle, applications, legal or HR correspondence |

3. Read `Person`, `Rules`, and the chosen register's section. Ignore the other registers.
4. If the chosen register's section is empty, tell the user once that the profile has no data for it and suggest they run `/voice-interview` or `/voice-from-samples`. Then write plainly and neutrally.

## Writing

- Follow `Rules` first, then the register's `Style` and `Never`.
- Match the numbers in the register's `Measured` block: message length, sentence length, greeting and sign-off habit, emoji, bullet use, capitalisation.
- Use the register's `Examples` as the model for rhythm and phrasing. Do not copy them.
- Never invent facts about the person. Only `Person` and what the user tells you in this session are true.

## After writing

Run the check and fix every hit before showing the draft:

```bash
node scripts/check.mjs <draft file> <register>
```

| Hit | Fix |
|---|---|
| `never` | Rewrite the sentence without the phrase |
| `sentence-length` | Split or join sentences until the mean is in range |
| `length` | Cut until under the limit |
| `em-dash`, `emoji`, `bullets` | Remove them |
| `sign-off`, `greeting` | Remove the line |
| `capitalisation` | Capitalise the first letter |

`NOTE` lines are not failures. Read them and decide.

## Scripts

| Script | Does |
|---|---|
| `scripts/locate.mjs [--for-write]` | Prints the profile folder to use. With `--for-write`, copies the profile out of a plugin cache into the personal skills folder first |
| `scripts/check.mjs <draft> <register> [dir]` | Checks a draft against the profile |
| `scripts/ingest.mjs <dir> [samples.jsonl ...]` | Stores writing samples (from the files, else stdin) and rewrites every `Measured` block |
| `scripts/write-block.mjs <SKILL.md> <key> [--append] [--text "<text>" \| --file <path>]` | Replaces or appends to one marked block, with the content from `--text`, `--file` or stdin |
| `scripts/measure.mjs [samples.jsonl ...]` | Prints measurements without storing anything |

Run every script with `node`. Exit codes: 0 done or clean, 1 hits, 2 usage error, 3 runtime error, 4 a `LIMITATION:` line saying this environment cannot run it. On 4, show the user that line and stop.

Blocks are marked `<!-- begin:<key> -->` and `<!-- end:<key> -->`. Edit the profile only through `write-block.mjs` or `ingest.mjs`, so the markers stay intact. In a `Never` block, any text in `backticks` is checked literally by `check.mjs`.

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools.
- `locate.mjs --for-write` needs a home folder (`HOME`, or `USERPROFILE` on Windows) and a writable personal skills folder when the profile sits in a plugin cache. Without one it prints a `LIMITATION:` line; set `MY_VOICE_DIR` instead.
- Pass content to `write-block.mjs` with `--text` or `--file` rather than a pipe on Windows PowerShell 5.1, which re-encodes piped text as ASCII.

---

## Person

### Name
<!-- begin:person.name -->
<!-- end:person.name -->

### About
Who they are, what they do, who they write for. One fact per line, each with its source.
<!-- begin:person.about -->
<!-- end:person.about -->

### Sources
<!-- begin:person.sources -->
<!-- end:person.sources -->

## Rules

Apply in every register.

### Always
<!-- begin:rules.always -->
<!-- end:rules.always -->

### Never
<!-- begin:rules.never -->
<!-- end:rules.never -->

## Registers

### dm

#### Style
<!-- begin:dm.style -->
<!-- end:dm.style -->

#### Never
<!-- begin:dm.never -->
<!-- end:dm.never -->

#### Examples
<!-- begin:dm.examples -->
<!-- end:dm.examples -->

#### Measured
<!-- begin:dm.measured -->
<!-- end:dm.measured -->

### public-channel

#### Style
<!-- begin:public-channel.style -->
<!-- end:public-channel.style -->

#### Never
<!-- begin:public-channel.never -->
<!-- end:public-channel.never -->

#### Examples
<!-- begin:public-channel.examples -->
<!-- end:public-channel.examples -->

#### Measured
<!-- begin:public-channel.measured -->
<!-- end:public-channel.measured -->

### private-channel

#### Style
<!-- begin:private-channel.style -->
<!-- end:private-channel.style -->

#### Never
<!-- begin:private-channel.never -->
<!-- end:private-channel.never -->

#### Examples
<!-- begin:private-channel.examples -->
<!-- end:private-channel.examples -->

#### Measured
<!-- begin:private-channel.measured -->
<!-- end:private-channel.measured -->

### publication

#### Style
<!-- begin:publication.style -->
<!-- end:publication.style -->

#### Never
<!-- begin:publication.never -->
<!-- end:publication.never -->

#### Examples
<!-- begin:publication.examples -->
<!-- end:publication.examples -->

#### Measured
<!-- begin:publication.measured -->
<!-- end:publication.measured -->

### formal

#### Style
<!-- begin:formal.style -->
<!-- end:formal.style -->

#### Never
<!-- begin:formal.never -->
<!-- end:formal.never -->

#### Examples
<!-- begin:formal.examples -->
<!-- end:formal.examples -->

#### Measured
<!-- begin:formal.measured -->
<!-- end:formal.measured -->

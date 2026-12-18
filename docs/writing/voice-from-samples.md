## What it does

Reads writing you wrote yourself and turns it into profile entries: measured numbers per register, habits seen in at least five samples, phrases you never use, and a few short examples. Scripts do the extracting, redacting and measuring; the agent only describes what the numbers and samples show, and you approve every line.

## When to use it

You invoke this by typing `/voice-from-samples`, and the agent won't use it on its own. Use it when you have a pile of your own writing: files, a Slack export, an email `.mbox`, or a GitHub account.

## Prerequisites

- Node 18 or later, on Windows, macOS or Linux.
- An authenticated `gh` CLI and network access, for the GitHub source only. Without them that source stops with a `LIMITATION:` line and the others still work.

## Common questions

**Does my private writing leave the machine?**
No. Samples are stored in the profile's `samples/` folder and nowhere else. Other people's email addresses, phone numbers and mentions are redacted on the way in.

**Why does a register say it needs more samples?**
It describes a register only after 20 samples. Fewer than that and the habits it finds are noise.

## It's working if

- Every line it adds is one you recognise as yours.
- The measured block for a register changes when you add more samples.

## Where it fits

One of three ways to fill [my-voice](./my-voice.md). Use it first if you have the writing to hand.

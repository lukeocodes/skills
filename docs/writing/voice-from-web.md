## What it does

Looks up what is public about you, in a fixed order (GitHub, your site, talks, interviews, profiles you name), and records facts in the profile with a source URL on each. Your published writing goes in as samples. It never records anything private or guessed, and it only keeps results that link back to a handle you gave it or that you confirm.

## When to use it

You invoke this by typing `/voice-from-web`, and the agent won't use it on its own. Use it when you want the agent to know who you are before it writes as you.

## Prerequisites

- Node 18 or later, on Windows, macOS or Linux.
- Network access. Without it the scripts stop with a `LIMITATION:` line.
- An authenticated `gh` CLI, for the GitHub step.
- An agent with web search, for the talks and interviews steps.

## Common questions

**Can I run it on someone else?**
Only with their agreement. It asks before starting.

**What does it skip?**
Addresses, phone numbers, family, health, religion, politics and finances, and anything behind a login.

## It's working if

- Every fact in the profile's `About` has a URL beside it.
- Nothing in the profile surprises you.

## Where it fits

One of three ways to fill [my-voice](./my-voice.md). It covers the background the other two can't.

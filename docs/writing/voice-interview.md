## What it does

Asks you one question at a time about how you write, in a fixed order, and writes your answers into the empty parts of the profile. A script picks the next question from whatever is still empty, so running it again carries on where it stopped.

## When to use it

You invoke this by typing `/voice-interview`, and the agent won't use it on its own. Use it when you have no samples to hand, or to fill the rules samples can't show, like words you would never use.

## Common questions

**What does it need to run?**
Node 18 or later, on Windows, macOS or Linux, and the [my-voice](./my-voice.md) skill. Nothing else.

**Can I skip a question?**
Say `skip` and it won't ask again. Say `stop` to end the session.

## It's working if

- It never asks you something you already answered.
- The read-back at the end matches what you meant.

## Where it fits

One of three ways to fill [my-voice](./my-voice.md). It is the only one that captures what you would never write.

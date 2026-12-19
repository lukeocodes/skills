---
name: voice-interview
description: Fill the gaps in the my-voice profile by answering questions, one at a time, in a fixed order.
disable-model-invocation: true
---

# Voice interview

Asks the user about how they write and records their answers in the `my-voice` profile. The questions and their order live in `references/questions.tsv`. It never writes style rules of its own.

## Steps

Paths starting `scripts/` are in this skill's folder. `MV` means the `my-voice` folder beside this one: `<this skill's folder>/../my-voice`. Run every script with `node`; the commands are the same in any shell on Windows, macOS and Linux. A script that exits 4 prints a `LIMITATION:` line: show it to the user and stop.

1. **Find the profile to edit.**

   ```bash
   node MV/scripts/locate.mjs --for-write
   ```

   It prints a folder. Call it `DIR` below.

2. **Get the next question.**

   ```bash
   node scripts/next-question.mjs <DIR>/profile.md
   ```

   It prints `<key><TAB><question>`, or `DONE`. On `DONE`, tell the user the profile has no empty blocks and stop.

3. **Ask the question** exactly as printed, one per message. The user may answer, say `skip`, or say `stop`.
   - `skip`: write `- (skipped)` to the block so it is not asked again.
   - `stop`: end the interview.

4. **Write the answer** to the block named by `key`, in the format for that kind of block. Use the user's own words; only trim filler.

   | Key ends in | Format |
   |---|---|
   | `.name` | The name, one line |
   | `.about`, `.always`, `.style` | One point per line, starting `- ` |
   | `.never` | One per line, starting `- `, the literal phrase in backticks |
   | `.examples` | One example per line, starting `> ` |

   ```bash
   node MV/scripts/write-block.mjs <DIR>/profile.md <key> --append --text "<formatted answer>"
   ```

   For an answer of several lines, write it to a UTF-8 file in the system temp folder and pass `--file <path>` instead of `--text`.

5. **Repeat from step 2** until `DONE` or `stop`.

6. **Read back** every block written in this session, and ask the user to confirm or correct it. Rewrite corrected blocks with `write-block.mjs` (without `--append`, passing the corrected block with `--text` or `--file`).

## Needs

- Node 18 or newer, on Windows, macOS or Linux. No other tools.
- The `my-voice` skill beside this one.

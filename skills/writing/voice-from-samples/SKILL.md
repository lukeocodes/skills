---
name: voice-from-samples
description: Update the my-voice profile from your own writing (pasted text, files, Slack exports, email mbox files, GitHub comments).
disable-model-invocation: true
---

# Voice from samples

Reads writing the user wrote themselves, measures it per register, and writes what it finds into the `my-voice` profile. It never writes style rules of its own.

## Steps

Follow them in order. Paths starting `scripts/` are in this skill's folder. `MV` means the `my-voice` folder beside this one: `<this skill's folder>/../my-voice`. Run every script with `node`; the commands are the same in any shell on Windows, macOS and Linux. A script that exits 4 prints a `LIMITATION:` line: show it to the user and skip that source (or stop, if it was step 1).

1. **Find the profile to edit.**

   ```bash
   node MV/scripts/locate.mjs --for-write
   ```

   It prints a folder. Call it `DIR` below. If it fails, show the user the error and stop.

2. **Ask what to read.** Ask the user which sources they have, from this list. Confirm every source is their own writing, or writing they have the right to use.

   | Source | Command | Register |
   |---|---|---|
   | Text or markdown files, or a folder of them | `node scripts/extract.mjs text <path> --register <register>` | the one the user names |
   | Pasted text | Save it to a file in the system temp folder, then use `text` | the one the user names |
   | Slack export folder | `node scripts/extract.mjs slack <dir> --author <their name or id>` | from the channel type |
   | Email `.mbox` file | `node scripts/extract.mjs mbox <file> --author <their address> [--register <register>]` | `formal` unless told otherwise |
   | GitHub | `node scripts/extract.mjs gh <login>` | `public-channel` |

3. **Ingest.** For each source, write the samples to a file in the system temp folder, then ingest it:

   ```bash
   node scripts/extract.mjs ... --out <temp folder>/samples.jsonl
   node MV/scripts/ingest.mjs <DIR> <temp folder>/samples.jsonl
   ```

   `--out` writes UTF-8 on every shell; a pipe (`extract.mjs ... | ingest.mjs <DIR>`) also works outside Windows PowerShell 5.1, which re-encodes piped text. Report the per-register counts `ingest.mjs` prints, then delete the temp file.

4. **Describe each register that has 20 or more samples.** Read up to 40 samples from `<DIR>/samples/<register>.jsonl`, spread across the file. Then write each block below with `node MV/scripts/write-block.mjs <DIR>/profile.md <key> --append --file <lines file>`, where the lines file is a UTF-8 file you wrote in the system temp folder (`--text "<lines>"` also works for one line):

   | Block | Write | Format |
   |---|---|---|
   | `<register>.style` | Habits you saw in at least 5 samples: openings, how they agree or push back, how they ask for things, formatting, punctuation, words they reach for | One habit per line, starting `- `, with a short quoted example |
   | `<register>.never` | Things common in writing generally that appear in zero samples | One per line, starting `- `, the literal phrase in backticks |
   | `<register>.examples` | 3 to 5 samples under 80 words that show the habits best, with no names of other people | One per line, starting `> ` |

   Do not describe registers with fewer than 20 samples. Tell the user which ones need more.

5. **Show the user the diff** of `<DIR>/profile.md` (every line you added) and ask them to confirm or strike lines. Remove struck lines with `write-block.mjs` (without `--append`, passing the corrected block with `--file`).

## Privacy

- Samples are stored only in `<DIR>/samples/` on this machine. Tell the user that once.
- Never paste samples into any web tool or send them anywhere.
- If a sample still holds a name, address or detail about someone else after redaction, do not use it as an example.

## Needs

- Node 18 or newer, on Windows, macOS or Linux.
- The `gh` source only: network access, and the GitHub CLI (`gh`) on PATH and logged in (`gh auth login`). Install it with `brew install gh` on macOS, `winget install GitHub.cli` on Windows, or your package manager on Linux. Without it, `extract.mjs gh` prints a `LIMITATION:` line and exits 4; the other sources still work.
- The `my-voice` skill beside this one.

## Sources

File formats and APIs the extractor reads; no text is reproduced.

- Slack Help Center, [How to read Slack data exports](https://slack.com/help/articles/220556107-How-to-read-Slack-data-exports): the folder layout, `users.json`, `channels.json`, `groups.json`, `dms.json` and `mpims.json`.
- IETF, [RFC 4155](https://www.rfc-editor.org/rfc/rfc4155), the `application/mbox` media type: messages split on `From ` lines.
- IETF, [RFC 2045](https://www.rfc-editor.org/rfc/rfc2045), MIME part one: multipart boundaries and quoted-printable decoding.
- GitHub Docs, [GraphQL objects](https://docs.github.com/en/graphql/reference/objects) and [REST API: search](https://docs.github.com/en/rest/search/search): a user's issue comments and authored issues. CC BY 4.0.

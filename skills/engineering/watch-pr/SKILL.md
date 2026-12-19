---
name: watch-pr
description: "Watch one or more GitHub pull requests until they merge, drop out of the merge queue, fail CI, hit a conflict or close, and react when they do. Works in any repo or org, for a single PR, a stack, a PR in the merge queue, or a PR waiting on CI. Use whenever the user says \"watch it\", \"tell me if it doesn't merge\", \"let me know when CI finishes\", \"keep an eye on the queue\", or right after you queue, push, or mark a PR ready. Use it instead of writing a polling loop."
---

# Watch PR

One tested script, `scripts/watch-pr.mjs`, does the watching. Hand-written poll loops fail silently: a wrong `gh` field, stderr thrown away, or a retry that swallows every error all look like "still waiting". Do not write one.

## Needs

- Node 18 or later. No npm packages.
- `gh` on `PATH`, authenticated for the repo (`gh auth status`).
- Network access to `api.github.com`.

| OS | Notes |
|---|---|
| macOS | `brew install gh` |
| Linux | gh from your distro or the GitHub CLI package repo |
| Windows | `winget install GitHub.cli`. `gh` must resolve to `gh.exe`; a `.cmd` or `.bat` shim cannot run without a shell, so the script stops with a `LIMITATION` line |

The script checks all of this before it starts. If anything is missing it prints one `LIMITATION: ...` line per problem and exits 4. Tell the user what the line says; the watch did not start.

## Start the watch

Run the script from this skill's folder, in the background, in a way that reports each new stdout line to you as it arrives:

| Harness can | Do |
|---|---|
| Stream a background command's output as notifications (for example a Monitor tool) | Run it that way, with a timeout of 30 minutes |
| Only run background commands | Run it in the background and read its output every few minutes |
| Neither | Run it in the foreground with `--until ci` or on one PR only, so it ends soon |

```
node scripts/watch-pr.mjs <PR> [<PR>...]
```

`PR` is a number (in the current repo), a URL, or `owner/repo#N`. For a stack, pass every open PR in it.

| Option | Does |
|---|---|
| `--until ci` | Stop when head CI finishes instead of at merge |
| `-i SECONDS` | Poll interval, default 30 |
| `--ignore-check TEXT` | Failed checks whose names contain this text never count as a CI failure. Use only for a check you know is red and not required |

## What it prints, and what to do

| Line | Exit | Do |
|---|---|---|
| `[repo#N] state=... queue=... ci=...` | | A state change. Mention it only if it changes what the user should do |
| `MERGED [repo#N]`, then `DONE` | 0 | Tell the user it merged, with the PR link |
| `CI_PASSED [repo#N]` (with `--until ci`) | 0 | Tell the user, with the PR link |
| `ACTION ... dropped out of the merge queue (queue checks failed: X)` | 1 | Read the run log for check X, tell the user why, and fix it if the cause is in the PR |
| `ACTION ... CI failed on <sha>: X` | 1 | Read the failing job's log, tell the user, then fix it or ask |
| `ACTION ... merge conflict with <base>` | 1 | Tell the user |
| `ACTION ... closed without merging` | 1 | Tell the user |
| `ERROR ...` | 3 | The watch is broken. Say so at once. Never assume it is still watching |
| `ERROR ...` (bad option or no PR) | 2 | Fix the command and start it again |
| `ERROR watcher died unexpectedly` | 3, or 128+signal if killed | Same: report it and start the watch again |
| `LIMITATION: ...` | 4 | This environment cannot run the watch. Tell the user what is missing |

A harness timeout is not an outcome. If the watch times out with no line from the table, start the same command again until one arrives. Every final message about the watch links the PR.

## Rules

- `gh pr view --json` has no merge-queue fields. Queue state comes from GraphQL (`isInMergeQueue`, `mergeQueueEntry`), which the script uses.
- Every line starts with the UTC time (`HH:MM:SSZ`) and goes to stdout as it happens.
- Merge-queue CI runs on a temporary `gh-readonly-queue/...` commit, not the PR head. The script reads both and reports the queue's CI as `queueci`.
- Never wrap a watch in `2>/dev/null` or `|| continue`. Errors must reach stdout, or silence looks like "still waiting".
- If you change the script, re-test every case: merged, failing CI, queue drop, conflict, transient error, persistent error, stack. Point `WATCH_PR_GH` at a fake `gh` (a `.mjs` path runs under Node) that returns GraphQL JSON for states you cannot produce live.

## Sources

Facts about GitHub's behaviour; no text is reproduced. GitHub Docs are CC BY 4.0; the GitHub CLI manual is MIT.

- GitHub Docs, [Managing a merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) and [Merging a pull request with a merge queue](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/merging-a-pull-request-with-a-merge-queue): queue checks run on a temporary merge commit, and a PR leaves the queue when they fail.
- GitHub Docs, [GraphQL objects](https://docs.github.com/en/graphql/reference/objects#pullrequest): the `PullRequest` fields the watcher reads, including `mergeQueueEntry` and the status check rollup.
- GitHub CLI manual, [gh api](https://cli.github.com/manual/gh_api) and [gh pr view](https://cli.github.com/manual/gh_pr_view).

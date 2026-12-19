## What it does

Watches one or more GitHub pull requests until each one merges, or until something needs you: it drops out of the merge queue, fails CI, hits a merge conflict or closes. One PR, a whole stack, a PR in the merge queue and a PR waiting on CI all go through the same watcher, in any repo or org.

The agent never writes its own polling loop. A hand-rolled loop fails silently: a wrong field, a swallowed error or a retry that hides every failure all look exactly like "still waiting". The skill runs one tested script instead, and every error it meets is printed where the agent sees it.

## When to use it

Type `/watch-pr`, or the agent uses it automatically when a task fits. Use it when you say "watch it", "tell me if it doesn't merge", "let me know when CI finishes" or "keep an eye on the queue", and right after the agent queues, pushes or marks a PR ready.

## Prerequisites

- Node 18 or later.
- The GitHub CLI (`gh`) on `PATH`, logged in with access to the repo.
- Network access to `api.github.com`.

The watcher checks these before it starts. If one is missing it prints a `LIMITATION` line saying what to fix and does not start. On Windows, `gh` has to resolve to `gh.exe`, not a `.cmd` shim.

## The outcome line

The skill's leading idea is the **outcome line**: the watch ends only on a line that says what happened, never on silence.

| Line | Means |
|---|---|
| `MERGED`, then `DONE` | Every PR merged |
| `CI_PASSED` | Head CI went green (when watching until CI only) |
| `ACTION ... dropped out of the merge queue` | The queue rejected it, with the failing queue checks named |
| `ACTION ... CI failed` | Head CI failed, with the failing checks named |
| `ACTION ... merge conflict` | The PR conflicts with its base branch |
| `ACTION ... closed without merging` | Someone closed it |
| `ERROR ...` | The watch itself broke; it is not watching any more |

Merge-queue CI runs on a temporary commit, not the PR's head, so the watcher reads both and reports the queue's checks separately. A PR that leaves the queue counts as dropped only after two polls in a row, because a PR that is merging briefly looks out of the queue.

## Common questions

**What if the watch times out before anything happens?**
A harness timeout is not an outcome. The agent starts the same watch again and keeps going until one of the lines above arrives.

**One check is always red but not required. Will it keep flagging CI?**
Yes, unless you ask the agent to ignore that check by name. Ignored checks still show in the state lines but never count as a CI failure.

## It's working if

- Every report about the watch ends with an outcome line and a link to the PR.
- A broken watch is reported as broken straight away, never as "still waiting".
- A PR that drops out of the merge queue is reported with the queue checks that failed.

## Where it fits

A use-it-anytime standalone, usually the last step after a PR is pushed, marked ready or queued. When it reports failed CI on a PR that should ship, [prove-root-cause](./prove-root-cause.md) is the next step for working out why before fixing it.

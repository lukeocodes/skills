---
name: prove-root-cause
description: "Treat every explanation of why a system behaves the way it does as a conjecture, and prove or disprove it with instrumentation before stating it as fact or acting on it. Use whenever you are about to write \"because\", \"due to\", \"caused by\", \"the root cause is\", \"this happens when\", \"probably\", \"likely\", \"must be\" or \"I suspect\" about a bug, crash, flaky or failing test, slow or hanging code, memory, CPU or GPU use, a race, a timeout, a retry storm, caching, config, environment or build behaviour; whenever the user asks \"why is X happening\", \"what's causing\", \"debug this\", \"find the root cause\" or \"it worked before\"; and before applying any fix that rests on an untested theory."
---

# Prove root cause

> That's a conjecture. What instrumentation would demonstrate this claim? Add that instrumentation.
>
> Paul Tillotson (Deepgram, AWS)

A plausible explanation is not evidence. Code read in isolation says what *could* run; only the running system says what *did*. Until the system has produced evidence, a causal claim is a conjecture, and a fix built on it is a guess.

This applies to any claim that depends on runtime state: interactions across modules, data shape, cache state, configuration, environment, timing, concurrency, I/O, resource pressure, or a code path you have not seen execute.

## Steps

Follow them in order, every time.

1. Write the conjecture down. One sentence, in the ledger below. Say "My conjecture is ..." to the user, never "because".
2. Write the prediction. What would you observe if the conjecture is true, and what if it is false? If both outcomes look the same, the probe is useless: pick another.
3. Pick the smallest probe that separates the two. Use the table. Run `node scripts/tools.mjs <kind>` to see which tools this machine has.

   | Claim is about | Probe | `tools.mjs` kind |
   |---|---|---|
   | Which branch or path runs, what values flow through | A log line at the boundary: inputs, outputs, branch taken, config, ids | none needed |
   | Large data (arrays, tensors, payloads, model state) | Dump to a file in the OS temp folder with a stable name: shape, type, min/max, hash, a small sample | none needed |
   | Whether code runs at all | Coverage on the failing case | `coverage` |
   | Why something is slow | A profiler on the slow case, before any optimisation | `profile` |
   | Memory, CPU, GPU, disk pressure | Resource readings during the run | `resources` |
   | Files, processes, blocking, polling, odd I/O | A syscall or file-activity trace | `syscalls` |
   | Requests, connections, latency | Request timing or a socket view | `network` |

4. Tag every temporary probe line with a comment containing `PROVE-IT`, so it can be found and removed.
5. Run the failing case with the probe in place. If you cannot run it (no access, no repro), stop here: give the user the ledger with `RESULT: not run` and the exact probe to run. Do not state a cause.
6. Read the result against the prediction. Record it in the ledger, quoting the output.
   - Supported: the cause is now established. Say "The logs show ..." and act.
   - Refuted: say so plainly, write the next conjecture, and go back to step 2.
   - Narrowed: write the narrower conjecture and go back to step 2.
7. **Remove the probes**, unless the user wants them kept:

   ```bash
   node scripts/probes.mjs check <project dir>
   ```

   It exits 1 and lists every remaining `PROVE-IT` line. Remove them and run it again until it prints `PROBES: 0`.

## Ledger

Keep this in your reply, one block per conjecture, in this exact form:

```text
CONJECTURE: <one sentence>
PREDICTION: true -> <what you will see> | false -> <what you will see>
PROBE:      <what was added or run, with file:line or command>
RESULT:     <quoted output> | not run (<why>)
VERDICT:    supported | refuted | narrowed | open
```

Only a `supported` verdict lets you write "because" about the system, or apply a fix for that cause.

## Good probes

| Quality | Means |
|---|---|
| At the boundary | It observes the suspected interaction directly, not a proxy for it |
| Comparative | Expected next to actual, or before next to after |
| Repeatable | The user or a later agent can run it again and get the same answer |
| Quiet | It logs enough to decide, not everything |
| Removable | Tagged `PROVE-IT`, and gone when the work is done |

## Needs

- Node 18 or later, for the two scripts.
- Profilers, tracers and coverage tools are optional and differ by OS. `tools.mjs` lists what is installed and, for a kind with nothing installed, what to install on the current OS. Some kinds have OS-only tools: `strace` and `perf` are Linux only, `fs_usage` and `xctrace` are macOS only, `wpr` and Process Monitor are Windows only.

## Scripts

| Script | Does | Exit |
|---|---|---|
| `node scripts/tools.mjs [kind]` | Lists installed instrumentation tools by kind | 0, 2 usage, 4 limitation |
| `node scripts/probes.mjs <list\|check> [dir]` | Finds lines tagged `PROVE-IT` | 0 none, 1 some remain (check), 2 usage, 4 limitation |

## Sources

- Paul Tillotson, the opening question, from working together at Deepgram. Quoted with his attribution.
- Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy (eds.), *Site Reliability Engineering*, O'Reilly 2016, chapter 12, [Effective Troubleshooting](https://sre.google/sre-book/effective-troubleshooting/): form a hypothesis, test it against the running system, and treat only what the test supports. Cited, not copied (CC BY-NC-ND 4.0).

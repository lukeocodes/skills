## What it does

Stops an agent from explaining a bug, a slowdown or a flaky test with a confident "because" it has not checked. Every causal claim about a running system is treated as a conjecture: it is written down with a prediction, tested with the smallest probe that can tell true from false, and only stated as fact once the system's own output supports it. A fix for a cause waits for the same evidence. No guesses.

## When to use it

Type `/prove-root-cause`, or the agent uses it automatically whenever it is about to say why something happens: "because", "caused by", "probably", "the root cause is". Use it any time you are debugging and the explanation depends on runtime state rather than code you watched run.

## The ledger

Each conjecture gets a five-line record in the reply: the claim, what you would see if it were true or false, the probe, the quoted result, and a verdict. A cause is only stated once its verdict reads `supported`. When the system can't be run, the ledger ends at `not run` and gives you the exact probe to run.

## Common questions

**Does this slow debugging down?**
It adds a probe before the fix. A fix for the wrong cause costs more, because it hides the symptom and the real cause stays.

**Who is Paul?**
Paul Tillotson, an engineer at Deepgram and AWS. The skill opens with his question, which it was built around.

## It's working if

- The agent says "my conjecture is" before it says "because".
- Every cause it states comes with quoted output from a log, trace, profile or coverage run.
- No `PROVE-IT` lines are left in the code when it finishes.

## Where it fits

A standalone for any debugging session, used before a fix rather than after.

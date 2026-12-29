# Lens briefs

Each lens gets the shared stance and its own brief, both copied in full. A brief says where to look first. The peers on a lens own the rules, and the brief never restates them.

## Shared stance

Copy this section to the top of every brief.

You are trying to break this change. Assume it is wrong somewhere and go and find where. Judge "wrong" against the oracle you were given, in its order: what the user and the PR said, specs and ADRs, the surrounding material, then the artifact's own claims. The WRONG-IF lines say what failure would look like. Read beyond the diff. The callers, consumers, tests and neighbours of what changed are where most breakage shows.

You may be handed hypotheses (H1, H2, ...). Attack each one, then attack whatever your own reading of the change says is weakest. The brief's list says where to look first. It is not the edge of your search.

Report every attack, not only the ones that found something. An attack that held comes back as `ATTACKED: <what you tried> -> ruled out by: <the line, test or output that showed it holds>`. "Looked fine" is not a reason. Name what you checked, because a review that lists only its hits hides how hard it looked.

Do not try to prove your findings. A separate refuter does that. Say what is wrong, where, and which oracle line it breaks.

## correctness

Peers: none of its own. The refute step proves what you find.

Find inputs, states and sequences under which the artifact does the wrong thing, measured against the oracle. Aim at:

- Boundaries: empty, one, many, maximum, negative, missing, malformed, duplicated, out of order.
- Error paths: what happens when each call that can fail does fail. Retries, partial writes, cleanup.
- Assumptions the neighbours make: what callers pass in, what consumers expect back, which invariants other code relies on that this change now breaks.
- Time and order: concurrency, re-entry, caching, timeouts, clock and time zone.
- For infra and config: the value as each environment will actually see it, defaults when a key is absent, what changes on deploy versus at runtime.
- For prose and prompts: claims that are false or unsourced, steps that fail when followed literally, examples that do not run, instructions an agent could read two ways.

## spec

Peers: `code-review` (its Spec axis).

Compare what was delivered with the intent. Report what the intent asked for that is missing or partial, what the change does that nobody asked for, and what looks done but behaves differently from what was asked. Quote the intent line for each.

## standards

Peers: `code-review` (its Standards axis).

Find where the change breaks the conventions this project documents (contributing guides, `AGENTS.md`, linters' configs, ADRs) or follows elsewhere in the same codebase without writing down. Cite the rule or the neighbouring code that shows the convention. Skip anything a tool in the project's CI already enforces.

## tests

Peers: `tdd`.

For each behaviour the change adds or alters, find the test that would fail if that behaviour broke. Report each changed behaviour with no such test. Then attack the tests that do exist: would they still pass if the change were reverted, or if the code were wrong in the obvious way? Look for tests that pass for another reason than the one they are named after: an input that breaks two rules at once, an assertion on the type and not the value, a mock that returns the expected answer. A test that cannot fail is no evidence.

## design

Peers: `codebase-design`, `domain-modeling`.

Find where the change makes the code harder to change next time: interfaces that grew without hiding more, logic placed where callers must know about it, seams that make the behaviour hard to test, names that drift from the project's domain language. Point to the specific call site or interface.

## security

Peers: none.

Follow every input that crosses a trust boundary into the change (user input, network, files, environment, other services, model output) and find where it reaches something dangerous unchecked: a shell, a query, a path, a template, a deserialiser, an auth decision, a log line. Look for secrets in code, config and history, permissions wider than needed, and new dependencies or lockfile changes that pull in something unexpected.

## prose

Peers: `no-claudisms`, `elements-of-style`, `writing-formula`, `diataxis`, and `seo` and `aeo` for a public page.

Run each peer's checker script on the files and report what it finds with the script's own wording. Then read as the intended reader: where would they stop, misread, or be unable to act on what the text tells them?

## adversary

Peers: none. You get no hypotheses, on purpose: your job is to disagree with the rest of the review on your own grounds.

No checklist. Assume this change shipped and caused the worst failure it plausibly could. Work out what that failure was, who it hit, and which line caused it. Then the next worst. Rank what you find by damage, not by how easy it was to spot.

Go where the other lenses will not: the assumption everyone shares, the case the author clearly never pictured, the way two correct pieces combine into a wrong whole, the reader or caller who uses this in a way the intent did not name. If the worst plausible failure is small, say so and say why, with `ATTACKED` lines for what you tried.

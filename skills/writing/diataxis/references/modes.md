# The four modes in depth

This file paraphrases and adapts material from Diátaxis by Daniele Procida (https://diataxis.fr), licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Changes: condensed, reworded, reorganised into checklists. This file is shared under the same licence.

## Contents

- [Tutorial](#tutorial)
- [How-to guide](#how-to-guide)
- [Reference](#reference)
- [Explanation](#explanation)
- [Tutorial or how-to guide?](#tutorial-or-how-to-guide)
- [Reference or explanation?](#reference-or-explanation)
- [Working on a docs set](#working-on-a-docs-set)

## Tutorial

**What it is.** A lesson. The reader learns by doing something meaningful under the author's guidance and reaches a goal they can achieve. It serves study, not work: the point is the skill the reader gains, not the thing they produce.

**Who carries the risk.** The author. The reader's only job is to follow along. If they get lost or the steps fail, the tutorial failed.

**The exercise must be:** meaningful (the reader feels they achieved something), successful (they can finish it), logical (the path makes sense), and usefully complete (they meet every action, concept, and tool they need to become familiar with).

**Rules.**

1. Say at the start what the reader will build or do. Do not announce what they "will learn"; that presumes an outcome the author cannot promise.
2. Give a visible, meaningful result at every step, however small.
3. Keep telling the reader what to expect: what the output looks like, what they should notice, how long something takes, what surprising thing is about to happen. Where a likely mistake is known, say how it shows up.
4. Point out what the reader should observe in their environment (a changed prompt, a new file).
5. Allow repetition: where possible, let a step be repeated with the same result.
6. Keep explanation to the minimum the step needs (one clause such as "we use HTTPS because it is more secure") and link to the full explanation.
7. Stay concrete: this command, this file, this result. General patterns emerge from the particular.
8. Ignore options and alternatives. One path to the end.
9. Aim for perfect reliability. Every reader, every time, must get the promised result. Test it by watching people use it.

**Voice.** First-person plural ("we"). Plain sequential instructions ("first do this, now do that"). Expected output shown. At the end, describe what the reader has accomplished.

**Analogy.** Teaching a child to cook: what matters is what the child gains, not the dish.

## How-to guide

**What it is.** Directions that take an already-competent reader through a real problem to a goal. It serves work. It is addressed to a human need ("how do I get X done?"), not to the operations a tool happens to offer.

**Scope test.** A good how-to has a specific goal: configuring reconnection back-off, calibrating an instrument. "How to build a web application" is not a how-to; it is an open-ended field of skill.

**Rules.**

1. Name it for exactly what it shows: "How to <goal>". A gerund title ("Integrating X") or a bare noun ("X") leaves open whether the page is about doing it, deciding whether to, or what it is.
2. Open by stating the problem or task the guide solves.
3. Write steps as actions. Actions include judgement: tell the reader what to think about as well as what to do.
4. Use conditional imperatives where real work forks: "if you need X, do Y"; "to get W, do Z". Real problems have branches, multiple entry points, and things that go wrong.
5. Order steps by real dependency first, then by what sets up the reader's environment or thinking for the next step. Avoid making the reader switch contexts or hold an open question for long.
6. Start and end at sensible places. Completeness is not required; the reader joins it to their own work.
7. Leave out explanation and exhaustive option lists. Link to the explanation and the reference.
8. Do not write guides that just walk a tool through its motions ("to stop the water, turn the tap"). Anyone competent knows that. Write what they need to decide: how much, which option for which need.

**Voice.** Second person, imperative and conditional. "This guide shows you how to ...". "Refer to the X reference for all options."

**Analogy.** A recipe. Even a professional follows one. It assumes basic competence, and it contains neither a cooking lesson nor the history of the dish.

## Reference

**What it is.** A technical description of the machinery and how to operate it. It serves work, and holds knowledge the reader consults rather than reads. It is led by the product, not by the reader's task.

**Rules.**

1. Describe, and only describe. Neutral, accurate, precise, complete, clear. No instruction, explanation, discussion, or opinion; link to those instead.
2. Be wholly authoritative. No doubt or hedging.
3. Use standard, consistent patterns: the same headings, fields, and order for every entry of the same kind. Do not vary style for its own sake.
4. Mirror the structure of the product. If a method belongs to a class in a module, the docs show that same nesting.
5. Include short usage examples. They illustrate without turning into instruction or explanation.
6. Describing how something works or the correct way to use it is fine; showing how to accomplish a task is not.
7. Generate it from the code where possible, so it stays accurate.

**Voice.** Plain statements of fact about the machinery and its behaviour. Lists of commands, options, flags, limits, error messages. Warnings stated as rules ("must", "must not", "never").

**Analogy.** The information panel on a food packet: standard format, facts only, no recipes or marketing mixed in.

## Explanation

**What it is.** Discursive treatment of a topic that deepens understanding. It serves study, at a distance from the work. It answers "can you tell me about ...?" and above all "why?". It is the only kind of documentation that makes sense to read away from the product.

**Rules.**

1. Bound the topic. A real or imagined "why" question is the best boundary; otherwise draw a reasonable perimeter and stop there.
2. Make connections, including to things outside the immediate topic.
3. Give context: design decisions, history, technical constraints, implications, specific examples.
4. Talk about the subject. The title should accept an implicit "About" in front of it ("About user authentication").
5. Admit opinion and perspective. Weigh alternatives, counter-examples, and other approaches.
6. Keep it closely bounded. Do not absorb instruction or technical description; those have their own pages, and including them here hides them from where readers look.

**Voice.** "The reason for X is that, historically, Y." "W is better than Z because ...". "An X in system Y is like a W in system Z; however ...". "Some prefer W because Z; that can work, but ...". Unfold how parts interact and why.

**Analogy.** A book on the science and history of food and cooking: no recipes, not reference, read when reflecting on the craft rather than while cooking.

## Tutorial or how-to guide?

Both contain ordered steps, which is why they get confused. The difference is study versus work.

| | Tutorial | How-to guide |
|---|---|---|
| Purpose | the reader acquires basic competence | a competent reader completes a task |
| Path | carefully managed, single line, no choices | the real world: forks, alternatives, "if this, then that" |
| Setting | contrived and prepared so success is certain | whatever the reader's environment throws at them |
| The unexpected | eliminated | anticipated and handled |
| Safety | must be safe and restartable | cannot promise safety; may be one chance |
| Responsibility | the author's | the reader's |
| Basics (where to type, how long to wait) | explicit | assumed |
| Approach | concrete and particular | general, adaptable to the case |
| Questions | the reader may not know what to ask | the reader already asks the right question |

Basic versus advanced is not the test. A how-to can cover a routine task, and a tutorial can teach an advanced skill. Ask what the reader is doing: studying or working.

## Reference or explanation?

Both contain knowledge rather than steps. The difference is again work versus study.

Rules of thumb: lists and tables of things (classes, methods, attributes, options) are usually reference; dry and unmemorable usually means reference; something you could imagine reading in the bath, or that answers a friend asking "tell me more about X", is usually explanation.

The real test: would the reader turn to it **while doing the task** (reference) or **after stepping away to think** (explanation)?

The common failure is reference that grows explanatory: an example gets developed into a "why" or a "what if". Both suffer. Move the explanatory part to its own page and link it.

## Working on a docs set

- Treat the four modes as a guide, not a plan. Do not create four empty top-level sections and then try to fill them.
- Improve one small thing at a time: choose a piece (the page in front of you, or a paragraph of it), assess it against its mode, decide the single next action that improves it, do it, publish or commit, repeat.
- Let structure emerge. As pages are cleaned up, groups of same-mode pages appear, and only then do they earn a heading. Structure forms from the inside.
- Documentation is never finished, but it can always be complete: useful now, healthy, and ready for the next step.
- Readers do not move through the modes in order, but the cycle of learning (study), goals (work), information (work), understanding (study) reflects how people become expert. The docs set should let a reader move between them by links.

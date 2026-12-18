## What it does

Makes a page easy for AI assistants and answer engines (ChatGPT search, Claude, Perplexity, Microsoft Copilot, Google AI Overviews, DuckDuckGo's AI answers) to retrieve, quote and cite. It starts with where each assistant documents getting its results (its own crawler, Bing, Brave, Google), checks that those crawlers can reach the page, then shapes the page so any passage still makes sense when lifted out alone.

The engines disagree about whether any of this is a separate discipline. Google says optimising for its AI features is ordinary search work and calls "AEO/GEO hacks" unnecessary. Bing names generative engine optimisation as its own practice and asks for self-contained passages, and one academic study found AI search cites a different mix of sources from Google. The skill lays these views side by side, never picks a winner, says where evidence is thin, and never promises a citation.

## When to use it

Type `/aeo`, or the agent uses it automatically when a task fits. Use it when a page should be cited by an AI assistant, when you ask which bots to allow or block (GPTBot, OAI-SearchBot, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended), or when someone asks for an llms.txt. It does not cover search titles, meta descriptions or slugs.

## Passages that stand alone

The leading idea is the **standalone passage**: a paragraph that still answers correctly when an assistant quotes it with nothing around it. It is the one practice Bing and Microsoft ask for directly; Google says no special shaping is needed, and the skill treats it as good for readers either way.

| Where | What the skill makes it do |
|---|---|
| Crawlers | Search crawlers allowed; training and user-fetch tokens reported separately |
| Opening | Answer the main question in 80 words or fewer, subject named first |
| Question headings | Only where a reader arrives with that question; answer first, then expand |
| Every passage | No "as mentioned above", no opening pronoun, entities named consistently, key answers in visible text |
| Claims | Figures, dates, versions and names, each with a source |
| Comparisons | A table when the items share attributes |
| FAQ | Three to six real follow-up questions, each answered in 40 to 80 words |
| Structured data | Only for what the page shows |

Four scripts do the mechanical part:

- `scripts/robots-check.mjs` reports 16 crawlers grouped as search, training and user fetch, including Brave and Applebot's documented fallbacks to `Googlebot` rules.
- `scripts/indexnow-check.mjs` checks the IndexNow key file that Bing-backed assistants learn about changes through.
- `scripts/aeo-check.mjs` measures the opening, question sections, FAQ answers, back-references, hidden content, tables, figures, dates, Google and Bing snippet controls, and structured data.
- `scripts/llms-txt-check.mjs` checks an llms.txt against the llmstxt.org proposal.

## Common questions

**Will this get my page cited by ChatGPT or Claude?**
Nobody can promise that. OpenAI requires `OAI-SearchBot` access to appear in ChatGPT search answers; Anthropic says blocking `Claude-SearchBot` may reduce visibility in Claude's results. Neither publishes how passages are chosen. The skill makes the page reachable and quotable and stops there.

**Which search index does each assistant use?**
Only what vendors document: OpenAI names Bing among ChatGPT search's providers, Anthropic lists Brave Search among Claude's web search subprocessors, Copilot runs on Bing, Google's AI answers on Google's index. Anything not documented by the vendor is left out.

**Should I block GPTBot or ClaudeBot?**
That is a choice about model training, separate from search. Each vendor keeps its training, search and user-fetch tokens independent. The robots check reports each one in its own group.

**What does it need to run?**
Node 18 or later, on Windows, macOS or Linux. The robots.txt, IndexNow and llms.txt checks also need network access when given a URL; without it they stop with a `LIMITATION:` line, and the robots.txt and llms.txt checks can read a saved file instead.

**Do I need an llms.txt?**
No engine requires one. It is a proposal, aimed mostly at agents reading documentation; Google Search ignores it and no other engine documents using it. The skill writes and checks one only when asked.

## It's working if

- The reply ends with an `AEO` block listing search and training crawler status separately.
- The first paragraph of the page answers its question on its own.
- When engines disagree, the reply presents each view without choosing one.
- `aeo-check.mjs` finishes with no `HIT`, or each remaining one is listed with a reason.
- The agent never tells you a change "will get you cited".

## Where it fits

A use-it-anytime standalone, run on a page whose content is settled, plus a one-off crawler check per site. It decides what makes a page reachable and quotable by AI assistants, and leaves search listing details and writing quality to other passes.

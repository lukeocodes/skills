# What each source says

Paraphrased from the sources listed in SKILL.md, checked December 2026. Engines change their crawlers and policies; re-read the source before giving a user a firm answer. Each section reports one source's view; where they conflict, the conflict is left standing.

## 1. Which index each assistant uses

Only statements from the vendor's own pages are listed.

- **OpenAI, ChatGPT search.** The help page says ChatGPT search "sometimes partners with other search providers", sending them rewritten queries, and links Microsoft's privacy statement among the providers. The Enterprise and Edu page says ChatGPT "may share disassociated search queries with the Bing search engine". To be eligible, a site must let `OAI-SearchBot` crawl it; placement is not guaranteed.
- **Anthropic, Claude.** Anthropic's subprocessor list names Brave Search (all products), TurboPuffer and Parallel Web Systems (all products except Claude for Government), each for "Web Search". It does not say how results are combined. `Claude-SearchBot` crawls to improve search relevance.
- **Microsoft, Copilot.** Bing's guidelines cover Bing search, Copilot and grounding API results, and say Copilot relies on the same crawling, indexing and ranking foundation as Bing search.
- **Google.** AI Overviews and AI Mode ground answers in the Google Search index.
- **Perplexity.** `PerplexityBot` surfaces and links sites in Perplexity results. Its docs do not describe the index further.
- **DuckDuckGo.** `DuckAssistBot` crawls pages in real time for AI-assisted answers, which cite their sources. Traditional links come largely from Bing, alongside DuckDuckGo's own crawler and indexes.
- **Brave.** The Brave Search API serves results only from Brave's own index, with an endpoint returning ranked passages for model grounding. Its page shows logos of AI companies such as Mistral AI and Cohere; it does not describe those relationships.

Not verified, so not used: any claim that a given assistant uses Google's index, or what share of queries goes to each provider.

## 2. Crawlers

| Crawler | Owner | Purpose | robots.txt |
|---|---|---|---|
| `Googlebot` | Google | Search crawling; Search feeds AI Overviews and AI Mode | Obeyed |
| `Google-Extended` | Google | Control token only, no separate crawler; training and grounding of some Google AI products outside Search | Obeyed; not a Search ranking signal |
| `bingbot` | Microsoft | Bing index, which feeds Copilot and grounding API results | Obeyed; controls crawling, not indexing |
| none | Brave | Brave index and API; no distinct user agent | Does not crawl what `Googlebot` may not |
| `OAI-SearchBot` | OpenAI | ChatGPT search; blocked sites are not shown in ChatGPT search answers (they may still appear as navigational links) | Obeyed; changes take about 24 hours |
| `GPTBot` | OpenAI | Content that may train OpenAI models | Obeyed; independent of `OAI-SearchBot` |
| `ChatGPT-User` | OpenAI | Pages a ChatGPT user asks for; not automatic crawling | May not apply |
| `Claude-SearchBot` | Anthropic | Improves relevance of Claude's search results; blocking may reduce visibility in them | Obeyed |
| `ClaudeBot` | Anthropic | Training data; blocking excludes future content from training | Obeyed; supports `Crawl-delay` |
| `Claude-User` | Anthropic | Pages a Claude user asks for; blocking may reduce visibility in user-directed search | Obeyed |
| `PerplexityBot` | Perplexity | Perplexity results; not used for training | Obeyed; Perplexity recommends allowing it |
| `Perplexity-User` | Perplexity | Pages a Perplexity user asks for | Generally ignored |
| `DuckAssistBot` | DuckDuckGo | AI-assisted answers; not used for training; opting out does not affect organic results | Obeyed; takes about 72 hours |
| `DuckDuckBot` | DuckDuckGo | DuckDuckGo search | Obeyed |
| `Applebot` | Apple | Spotlight, Siri and Safari search; data may also train Apple models | Obeyed; follows `Googlebot` rules when no group names it |
| `Applebot-Extended` | Apple | Control token for Apple model training; does not crawl; blocking it keeps pages in Apple search | Obeyed |

Each vendor keeps search, training and user-fetch tokens independent, so a site can allow search and block training. Example that admits the documented AI search crawlers and blocks the training ones:

```
User-agent: OAI-SearchBot
User-agent: Claude-SearchBot
User-agent: PerplexityBot
User-agent: DuckAssistBot
Allow: /

User-agent: GPTBot
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: Applebot-Extended
Disallow: /
```

robots.txt matching (RFC 9309): a crawler uses every group naming its token, combined; if none, the `*` group. The longest matching rule wins and `Allow` wins a tie. `*` matches any run of characters, `$` ends the path. A robots.txt returning 4xx allows everything; 5xx means crawlers assume everything is blocked.

## 3. What each engine says about being cited

### Google (AI Overviews, AI Mode)

- They are built on Google Search ranking. Google retrieves pages from its index to ground answers (retrieval-augmented generation) and runs related "fan-out" queries to gather more pages, then links the pages that support the answer.
- To be eligible, a page must be indexed and eligible to show with a snippet, and the site must not have opted out of Search generative AI features in Search Console. Eligibility guarantees nothing.
- Google's stated view: optimising for its AI features is the same work as optimising for its Search, and it advises against "AEO/GEO hacks". It lists as unnecessary for its AI features: llms.txt or other AI-specific files and markup, breaking content into small chunks, rewriting content for AI, seeking inauthentic mentions, and structured data aimed at AI. Structured data stays useful for rich results.
- What Google does recommend: original, non-commodity content with a first-hand point of view; accurate, current information; clear paragraphs, sections and headings; good images and video; crawlable pages; semantic HTML where practical; low duplication. For attribution, key information should be in text, with clear sourcing and author or site background.
- Making a separate page for every query variation or fan-out query, mainly to influence rankings or AI answers, breaks the scaled content abuse policy.

**Google controls.**

| Control | Effect on Google AI features |
|---|---|
| `noindex` | Page is out of Search, including AI features |
| `nosnippet` | No snippet; page is not used as a direct input to AI Overviews and AI Mode |
| `max-snippet:<n>` | Caps quoted text; Google says it can also stop the page being used as a direct input to AI Overviews and AI Mode |
| `data-nosnippet` on an element | That text is kept out of snippets, including those in AI features |
| Search Console generative AI setting | Opts the site out of grounding and display in AI Overviews, AI Mode and Discover; not training |
| `Google-Extended` in robots.txt | Limits training and grounding of some Google generative AI products; Google says it is not a Search ranking signal and does not change Search inclusion |

Measure with the Generative AI performance report and Insights report in Search Console.

### Bing (Bing Webmaster Guidelines) and Microsoft

- Bing's stated view: search fundamentals still apply to grounding and AI answers, and it names Generative Engine Optimization (GEO) as a practice focused on eligibility for grounding and citation. Bing says neither search optimisation nor GEO guarantees ranking or citation.
- URLs are more likely to be selected for grounding and citation when content stands on its own: explicit facts and definitions, key statements that do not rely on implied context, important information visible on the page itself.
- Name people, organisations, products and places clearly and consistently.
- Keep each URL focused on one topic, with title, headings and content aligned.
- Put essential information near the top; avoid long introductions.
- Keep content accurate; tell Bing through IndexNow when pages are added, updated or removed, which Bing says reduces outdated references in Copilot answers. Use accurate sitemap `lastmod` values.
- Duplicates reduce Bing's confidence in choosing a URL for citation; consolidate them.
- Images and video should support the text, not be the only place information lives.
- Abuse includes "artificially engineered language" written to trigger citations, automatically generated content at scale, and prompt injection or other attempts to manipulate the language models behind Bing and Copilot.
- Clicks may fall while visibility holds, because content can appear as a citation without a click. Bing Webmaster Tools reports AI citations and the grounding queries behind them.

**Bing controls.**

| Control | Effect |
|---|---|
| `noindex` | Out of Bing search, Copilot and grounding API results |
| `nosnippet`, `data-nosnippet` | No caption in Bing; may limit Copilot citation quality |
| `noarchive` | Content not used in Copilot responses and grounding results |
| `nocache` | Copilot limited to URL, title and snippet |

Microsoft's advertising blog (October 2025) adds: assistants parse pages into smaller passages, which are ranked and assembled into answers. It recommends descriptive H2 and H3 headings, direct question-and-answer pairs, lists and tables for steps and comparisons, one or two sentence answers that make sense alone, specific measurable claims instead of vague praise, and one claim per sentence. It warns that answers hidden in tabs or expandable menus may be skipped, that core information in PDFs or images is harder to use, and that there is "no secret sauce" guaranteeing selection.

### OpenAI, Anthropic, Perplexity, DuckDuckGo

Their pages cover crawler access only (section 2). None publishes content or formatting guidance for being cited.

## 4. Research


### Aggarwal et al., GEO (KDD 2024)

Aggarwal, Murahari, Rajpurohit, Kalyan, Narasimhan and Deshpande, "GEO: Generative Engine Optimization", KDD 2024 (arXiv 2311.09735).

- They rewrote source pages in several ways and measured how much of each source a generative engine used in its answer.
- On their benchmark, the best methods beat the unmodified page by about 30 to 40% on word-count visibility: adding quotations (about +40%), adding statistics (about +33%), fluency edits (about +29%), citing sources (about +28%).
- Keyword stuffing scored below the unmodified page.
- On Perplexity itself, quotation addition was best on word-count visibility (about +22%) and statistics addition reached about +37% on a subjective impression measure. Keyword stuffing was about 10% worse on word-count visibility.
- Results varied by subject domain.

Limits to tell the user: one study, a lab benchmark plus one engine at one point in time, measured share of the answer rather than clicks. It supports "use real figures, quotes and sources"; it does not measure answer-first openings, question headings or FAQ sections.

### Chen, Wang, Chen and Koudas (2025)

"Generative Engine Optimization: How to Dominate AI Search", arXiv 2509.08919. Large controlled comparisons of AI search services (including ChatGPT, Perplexity and Gemini) against Google across verticals, languages and query rewordings.

- AI search showed a systematic, strong bias towards earned media (independent third-party sources) over brand-owned and social content; Google's mix was more balanced.
- AI search services differed markedly from each other in domain diversity, freshness, stability across languages and sensitivity to how a query is phrased.
- The authors recommend content that machines can scan and justify, building presence in earned media, and tailoring work per engine and language.

Limits: a preprint at the time of checking, measured at one point in time; engines change often.

## 5. llms.txt

A proposal by Jeremy Howard, first published September 2024, now at v2.1 and open for comment. Not a standard. Google Search ignores it; Bing's guidelines and the OpenAI, Anthropic and Perplexity crawler pages do not mention it. It is aimed at agents using a site (documentation especially), not at search ranking.

Format, in order:

1. Optional byte-order mark.
2. `# Name` of the project or site. The only required part.
3. `> ` blockquote with a short summary needed to understand the rest.
4. Optional `Base URL: https://example.com/docs/` line, used to resolve relative links.
5. Optional detail: paragraphs, lists, code, H3 or deeper headings. H1 and H2 are reserved.
6. Zero or more `## Section` blocks, each with an optional short summary, then a list of `- [name](url): optional notes`.

Placement: `/llms.txt` at the site root, or under a path such as `/docs/llms.txt` to cover only that path. The proposal also suggests a clean Markdown copy of each useful page at the same URL with `.md`, linked with `rel="alternate" type="text/markdown"`, and a `rel="describedby"` link to the covering llms.txt. Keep the file small enough to fit in a model's context; put detail behind the links.

```
# Example Tea

> Brewing guides and product notes for green and black tea.

Base URL: https://example.com/

## Guides

- [Brew green tea](guides/green-tea.md): temperatures and steep times
- [Store tea](guides/storage.md)
```

## 6. Schema.org types

Schema.org vocabulary is CC BY-SA 3.0.

- `FAQPage`: a `WebPage` presenting one or more frequently asked questions. Questions go in `mainEntity` as `Question` items, each with an `acceptedAnswer` of type `Answer`.
- `HowTo`: instructions to achieve a result through a sequence of steps. Key properties: `name`, `step` (`HowToStep` or `HowToSection`), `totalTime` (ISO 8601 duration such as `PT30M`), `supply` (consumed items), `tool` (reusable items).
- `Article`: subtypes include `NewsArticle`, `TechArticle`, `Report`, `ScholarlyArticle`. Useful properties: `headline`, `author`, `datePublished`, `dateModified`, `abstract`, `image`.

Engine positions: Google stopped showing FAQ rich results in May 2026 and How-to rich results in 2023, and says its AI features need no special schema. Bing says structured data may support clearer grounding without guaranteeing it, and ignores misleading markup. Microsoft's October 2025 post says schema helps machines interpret content. OpenAI, Anthropic and Perplexity crawler documentation does not mention structured data. No published study measures its effect on citations.

```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Can I reuse green tea leaves?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes, green tea leaves can be steeped two or three times. Add 30 seconds to each later steep."
      }
    }
  ]
}
```

The `name` and `text` must match the question and answer shown on the page.

## What it does

Makes one web page easy for search engines to crawl, index and understand, and easy for a searcher to pick from the results. It works from the engines' own published guidance (Google Search Central, Bing Webmaster Guidelines, Brave Search's crawler documentation, plus DuckDuckGo and Apple on their crawlers) and covers crawler access, indexing and IndexNow, the query the page serves, title, meta description, headings, links, images, slug and structured data.

Every page serves one primary query, pinned before anything is written, and scripts report the result the same way every time instead of leaving "is this optimised?" to the agent's judgement. Where the engines disagree, the skill gives each engine's practice side by side and you choose.

## When to use it

Type `/seo`, or the agent uses it automatically when a task fits. Use it when writing or reviewing a blog post, article, landing page or docs page that should get search traffic, when a page is missing from Google, Bing or Brave, or when you ask about titles, meta descriptions, slugs, sitemaps, IndexNow or "will this rank". It does not judge whether the writing is good, and it does not cover how AI assistants choose passages to quote.

## The primary query, across engines

The skill's leading word is the **primary query**: the words a searcher types to find this page. The page parts hang off it; the engines decide how they are read.

| Index | Crawler the skill checks | What else draws on it |
|---|---|---|
| Google | `Googlebot` | Google's AI answers |
| Bing | `bingbot` | Copilot; DuckDuckGo's traditional links |
| Brave | none of its own; follows `Googlebot` access | Brave's search API |
| DuckDuckGo | `DuckDuckBot` | DuckDuckGo results |
| Apple | `Applebot` | Spotlight, Siri, Safari |

Where they differ, for example Google taking sitemaps but not IndexNow while Bing asks for both, the skill lays out each practice and lets you choose.

Four scripts do the mechanical part:

- `scripts/seo-check.mjs` checks the page: title, description, headings, keyword placement and repetition, images, links, slug, `noindex`, JSON-LD.
- `scripts/slug.mjs` turns a title into a slug.
- `scripts/robots-check.mjs --only web` shows which search crawlers robots.txt lets through for a path.
- `scripts/indexnow-check.mjs` checks an IndexNow key and key file and prints the submission URL. It never submits.

## Common questions

**Why does it flag a short or long title when no engine sets a length?**
Google sets no limit but cuts long titles to fit the screen; Bing says overly short titles and descriptions may hurt indexing. The 50, 60 and 160 character `NOTE`s are prompts based on those statements, not engine rules, and length alone never fails the check.

**Do I need IndexNow if Google doesn't use it?**
Only if Bing and the other participating engines matter to you. Bing asks for it; Google is not a participant. A sitemap with accurate `lastmod` serves both, so the skill checks IndexNow only when the site uses it or you ask.

**What does it need to run?**
Node 18 or later, on Windows, macOS or Linux. The robots.txt and IndexNow checks also need network access; without it they stop with a `LIMITATION:` line, and the robots.txt check can read a saved file instead.

**Does it chase keyword density or word count?**
No. No engine publishes either. It only flags heavy repetition of the primary query, which both Google and Bing treat as keyword stuffing.

## It's working if

- The reply ends with an `SEO` block naming one primary query and the crawler status for each engine checked.
- `seo-check.mjs` finishes with no `HIT`, or each remaining one is listed with a reason.
- Where engines disagree, the reply gives you both practices instead of silently following one.
- No anchor text reads "click here" or "read more".

## Where it fits

A use-it-anytime standalone, usually run once a draft's content is settled and again when a published page is revised or goes missing from an engine. It decides what a page needs in order to be crawled, indexed and chosen in web search, and leaves the quality and style of the writing to other passes.

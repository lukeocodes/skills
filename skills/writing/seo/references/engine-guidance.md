# Search engine guidance, paraphrased

Read the section SKILL.md points to. Everything here paraphrases the engines' own documentation: Google Search Central (CC BY 4.0), Bing Webmaster Guidelines, Brave Search, DuckDuckGo, Apple and indexnow.org. Each statement names its engine. Checked December 2026; engines change these pages, so re-read the source when a rule matters.

## 1. People-first checklist

Answer each for the page. Record any "no" under `Open` in the output, or fix it.

1. **Original value.** Does the page give original information, reporting, research or analysis, rather than restating what other pages say?
2. **Complete.** Does it cover the topic well enough that the reader can reach their goal without searching again?
3. **Beyond the obvious.** Does it add insight a reader would not find in the first few results?
4. **Sourced.** If it draws on other sources, does it add to them and cite them, instead of copying or lightly rewriting?
5. **Honest headline.** Do the title and H1 describe the content, without exaggeration or shock?
6. **Trustworthy.** Is it clear who wrote it (byline linking to the author's background) and why they know the subject? Are facts easy to verify and free of obvious errors?
7. **Experience shown.** Does the page show first-hand use, a visit, a test, a measurement, where the topic calls for it?
8. **Readable.** Is it easy to read: organised into sections, free of spelling and grammar errors, not hastily produced?
9. **Current.** Is outdated information updated or removed? Is the visible date changed only when the content changed substantially?
10. **Purpose.** Would this page exist if search engines did not? A page made mainly to attract search visits, chasing a trend outside the site's subject, or produced at scale with little care, fails this.
11. **Disclosure.** If automation or AI helped produce the page and a reader would reasonably wonder, does the page say how?
12. **Clean experience.** Do ads or interstitials stay out of the way of the main content?

Bing's guidelines ask for the same in shorter form: content that fully satisfies the searcher's intent, is original and authoritative, and is easy to understand without outside context. Bing warns that thin, ad-heavy or affiliate-only pages may lose ranking and grounding eligibility, and that images and video should support the text, never carry information the text lacks.

Google weighs trust most among experience, expertise, authoritativeness and trustworthiness, and weighs all of them more for topics affecting health, money, safety or wellbeing. None is a single ranking factor.

## 2. Titles and snippets

**Where Google gets title links.** The `<title>` element, the main visible title, `<h1>` and other headings, `og:title`, other large prominent text, anchor text on and pointing to the page, and `WebSite` structured data. Google may show other text from that list when the `<title>` is missing, vague, stuffed or boilerplate.

**Length.** Google sets no limit for titles or meta descriptions; both are truncated to fit the device. Bing says missing, duplicate or overly short titles and descriptions may reduce indexing reliability and ranking. Neither publishes a character count, so the script's 50, 60 and 160 character notes are this skill's guides, not engine rules. Bing also asks that title, headings and content intent align.

**Snippets.** Google builds the snippet mostly from page text, tailored to the query, so one page can show different snippets for different searches. It uses the meta description when that describes the page better. Large sites may generate descriptions from page data, as long as each is readable and specific to its page.

**Snippet controls.** `nosnippet` (no snippet), `max-snippet:<n>` (character cap) and `data-nosnippet` on an element (keep that text out). Use them only when the user asks.

**Indexing.** In Google, Bing and Brave, `noindex` keeps a page out of results. robots.txt controls crawling, not indexing: Google and Bing both say a URL blocked in robots.txt can still be indexed, and Brave says robots.txt is not used to keep a page out of its index.

## 3. Crawl, index and change notification

**Crawlers and robots.txt tokens.**

| Engine | Token | Notes |
|---|---|---|
| Google | `Googlebot` | |
| Bing | `bingbot` | Other Microsoft crawlers: `AdIdxBot` (ads), `BingPreview` and `MicrosoftPreview` (page snapshots), `BingVideoPreview` |
| Brave | none | No distinct user agent, so sites that only admit Google are not singled out. Does not crawl what `Googlebot` may not. Its index is partly fed by users of its opt-in Web Discovery Project |
| DuckDuckGo | `DuckDuckBot` | Obeys robots.txt. Traditional results come largely from Bing |
| Apple | `Applebot` | Obeys robots.txt; follows `Googlebot` rules when no group names `Applebot` |

robots.txt matching (RFC 9309): a crawler uses every group naming its token, combined, else the `*` group. The longest matching rule wins; `Allow` wins a tie. `*` matches any run of characters and `$` ends the path. A 4xx robots.txt allows everything; a 5xx makes crawlers assume the whole site is blocked.

**Sitemaps** (Bing; Google accepts them too). List only canonical URLs, keep them in step with the site, drop deleted and redirected URLs quickly, and give accurate `lastmod` values. Bing also reads HTTP validators such as ETags to detect changes. A sitemap does not guarantee visibility.

**IndexNow** (Bing and the other participants). Tell engines the moment a URL is added, updated or deleted, one URL at a time as changes happen rather than in large batches. Participants listed by indexnow.org in December 2026: Bing, Yandex, Seznam, Naver, Yep, Internet Archive, Amazonbot. Google is not listed. A URL sent to one participant is shared with all of them.

- Key: 8 to 128 characters of `a-z`, `A-Z`, `0-9`, `-`.
- Key file: UTF-8 text containing only the key, at `https://<host>/<key>.txt`. A key file elsewhere on the host is passed as `keyLocation` and covers only URLs under its folder.
- Submit one URL: `GET https://api.indexnow.org/indexnow?url=<encoded url>&key=<key>`. Up to 10,000 URLs per JSON `POST` to the same endpoint with `host`, `key`, `keyLocation` (optional) and `urlList`.
- Responses: 200 received; 202 received, key check pending; 400 bad request; 403 key not valid; 422 URLs not on the host or key mismatch; 429 too many requests. A 200 does not mean the URL will be indexed.

**Brave.** Request a recrawl or report a removed page at search.brave.com/submit-url.

**Moves and removals** (Bing). 301 for permanent moves; 302 only for changes under two days; use redirects, not canonical tags, when content moves. Return 404 for removed pages and tell IndexNow. Avoid needless URL changes.

**Crawl waste** (Bing). Duplicate and low-value URLs use up crawl capacity and can delay indexing of important pages. Remove them, canonicalise consistently, and block crawl paths that serve no one.

## 4. Structured data

- Google recommends JSON-LD. Microdata and RDFa also work.
- Bing says structured data may support clearer grounding but does not guarantee visibility, and that markup must reflect visible content; misleading markup may be ignored.
- Markup must describe content visible on the same page. Never mark up hidden or absent content.
- Valid markup makes a page eligible for a rich result. Eligibility is not a guarantee.
- Fill required properties; add recommended ones only when you can fill them accurately. Fewer correct properties beat many wrong ones.
- Test with the Rich Results Test before publishing, and URL Inspection in Search Console after.

**Article** (`Article`, `NewsArticle`, `BlogPosting`): no required properties. Recommended: `headline`, `image` (several aspect ratios: 16x9, 4x3, 1x1), `datePublished` and `dateModified` (ISO 8601 with timezone), `author` (`@type` Person or Organization, `name`, `url` to a page identifying the author).

```json
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": "How to brew green tea without bitterness",
  "image": ["https://example.com/img/16x9/tea.jpg", "https://example.com/img/4x3/tea.jpg", "https://example.com/img/1x1/tea.jpg"],
  "datePublished": "2026-11-01T09:00:00+00:00",
  "dateModified": "2026-11-30T14:00:00+00:00",
  "author": [{ "@type": "Person", "name": "A. Writer", "url": "https://example.com/authors/a-writer" }]
}
```

**Status of types often suggested for articles:**

| Type | Google rich result |
|---|---|
| `Article` and subtypes | Supported |
| `FAQPage` | Removed: no longer shown in Google Search from May 2026 |
| `HowTo` | Removed: no longer shown since 2023 |

A type without a Google rich result is still valid schema.org vocabulary. Keep it only if the content truly is that type and the markup matches what is visible.

## 5. Spam rules to stay clear of

Google's spam policies:

| Policy | What it covers |
|---|---|
| Keyword stuffing | Repeating words or numbers unnaturally to rank |
| Scaled content abuse | Many low-value pages made to rank, by any means including AI or rewording |
| Hidden text and links | Text or links readers cannot see; show/hide elements such as accordions and tooltips are fine |
| Doorway pages | Near-duplicate pages for similar queries that funnel to one destination |
| Cloaking | Showing search engines different content from what people see |
| Link spam | Buying, selling or trading links to rank; paid links without `sponsored` or `nofollow` |
| Thin affiliation | Affiliate pages copying merchant text with nothing added |
| Site reputation abuse | Third-party pages hosted to borrow a site's standing |
| Expired domain abuse | Buying an old domain to rank low-value content on its past |

Bing's list of things to avoid overlaps and adds two: content generated automatically at scale without editorial review, and **prompt injection and AI manipulation**, meaning content written to manipulate the language models behind Bing or Copilot. Bing also names keyword stuffing together with "artificially engineered language", including text written to trigger citations. Penalties range from reduced ranking to removal from the index.

## 6. Links, images, URLs

**Crawlable links.** Google reliably follows `<a href="...">` with a real URL, including links JavaScript inserts as ordinary markup. It may not follow `<span>` or `onclick`-only links, `routerLink`-style attributes, or `javascript:` URLs.

**Anchor text.** Short, descriptive, relevant to both pages; readable out of context. Image links use the image's alt text as anchor text. Leave words between adjacent links so readers can tell them apart. No fixed number of links per page; Google treats excessive linking as a warning sign.

**Internal links.** Every page you want found should be linked from at least one other page on the site. Link where a reader would want the related page, inside the text, not only in navigation.

**Images.** Google indexes images referenced by `<img src>` (including inside `<picture>`), not CSS backgrounds. Formats indexed: BMP, GIF, JPEG, PNG, WebP, SVG, AVIF. Use descriptive file names and translate them for localised pages. Captions and nearby text help Google understand the image.

**URLs.** Readable words, hyphens between words, consistent lower case (Google treats case as significant), as few parameters as possible, no fragments to change content, words in the audience's language with non-ASCII characters percent-encoded when served. Keywords in a domain or URL have little to no ranking effect beyond appearing in breadcrumbs.

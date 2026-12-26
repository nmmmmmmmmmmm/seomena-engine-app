# SEO MENA Engine v2.2 — محرك فحص المواقع (formerly Bayyen Engine)

Our own website audit engine + technical SEO and GEO toolbox. The audit crawls a site like Google does and checks **technical SEO, on-page, content, local & trust signals, AI-search readiness, clear and honest content (GEO) and mobile speed** (93 rules), takes the points of every finding off 100 and writes a bilingual (Arabic / English) report with a "fix these first" list. The toolbox has single-purpose tools like technicalseo.com's, plus a GEO page checker and an AI visibility (share-of-voice) tracker.

## Install (Windows / Mac / Linux)
1. Install Node.js 18+ (nodejs.org).
2. In this folder: `npm install`  ·  run all tests: `npm test`
3. Optional for the `render` tool: `npm i playwright && npx playwright install chromium`

## Audit
`node cli.mjs audit arsiaeng.com --psi-key YOUR_KEY [--max 40] [--no-psi] [--whatsapp 9627XXXXXXXX] [--out reports]`
→ `reports/<site>-<date>-report.html` (full), `-mini.html` (1-page check for prospects), `.json` (raw data).

New in v2.2 (Dec 2026) — rules follow their sources (`../research/RULES-EVIDENCE.md`, read on 23 Dec 2026):
- Every rule has a level that a source supports. 27 of 93 rules are now information only and take no points (word count, number of pages, a blog, title and description length, more than one H1, click depth, robots.txt, WhatsApp and map links, statistics and quotes, …). The **content** part has only such rules, so it is shown without a score.
- Fewer false alarms: refusals (403, 429, 503) and time-outs are "could not check", not errors; a server error is asked a second time; an error on HEAD is confirmed with GET; Arabic addresses are one address in every spelling, and `/about`, `/about.html` and `/about/index.php` are one page; empty `alt` is right for decoration; text that visitors see or can open is not hidden text; phone numbers are compared without their country code; author, date and sources are asked of articles only, and "Article" markup on every page does not make every page an article.
- Reads websites as they are: addresses with a `?`, `<base href>`, pages that forward to another page, packed sitemaps, canonical and robots rules in HTTP headers, older Arabic encodings.
- A website with more pages than the limit is read in turns (`src/turns.js`): every language on its own, main pages most often, then folders like /services/, then articles and products, lists of articles last. `crawl.turns` in the result says so.
- A website that cannot be read gets no score: a refusal, a check for robots, an error or an empty home page stops the audit with the reason; pages that are empty until JavaScript runs are named (`js_only`), and when most pages are like that nothing is called missing.
- `src/scoring.js`: the score is 100 minus the points of all findings, a critical finding holds it at 40 or less; the rule set (`SCORING`) and the points of each part are saved with every result, and `comparable()` leaves a part that was not measured (speed) out of both sides. Scores of two rule sets are never compared.
- New rules: `robots_error`, `robots_blocks_pages`, `host_certificate`, `js_only`, `canonical_other` (a page names another page with other content as the original), `canonical_redirect`, `address_twice`, `geo_hidden_links`, `hacked` (links or pages a hacker placed) and `pages_unchecked` (information).
- Checks for problems that five reviewers found by hand and the engine had missed (`src/facts.js`): `no_arabic`, `untranslated` (pages under /ar/ in English), `home_no_city`, `map_point`, `title_language`, `copied_pages`, `script_figures`, `few_call_links`, `empty_pages`; and `leftovers`, `self_rating`, `broken_files`.
- Report: numbers with their total ("17 of 38"), a place to look at for every finding, dates as people in Jordan write them; the short report shows the five repairs without the parts of the score.

GEO checks (`src/geo.js`), first added in v2.0 (12 Nov 2026):
- **GEO-16 score per page** (Kumar & Palkhouski 2025, arXiv 2509.10762): 16 pillars, band 0–3 each, hit = band ≥ 2, G = Σbands / 48; the bar is **G ≥ 0.70 and ≥ 12 pillars**. The paper names 14 pillars and does not publish sub-signals, weights or cut-offs: pillars 15–16 (Canonical & Crawlability, Topic Focus) and all weights are ours. It is our checklist, not a forecast: the study looked at English software pages only, and nothing shows that the score predicts AI citations for local businesses. It takes no points.
- **GEO methods** (Aggarwal et al., KDD 2024, arXiv 2311.09735): counts quotations, statistics, cited sources and sentence/paragraph length and detects keyword stuffing (a spam practice in Google's rules). The gains reported in 2024 were not repeated in later tests (C-SEO Bench 2025, SAGEO Arena 2026), so the reports quote no percentages. Arabic-aware (Arabic-Indic digits, article prefixes, Arabic stop words).
- **AutoGEO rules** (Wu et al. 2025, arXiv 2510.11438): conclusion first, source citation, specific evidence, logical structure, one idea per paragraph, how/why, actionable steps, neutral tone, balanced view, up to date, topic focus, clear language, concise, accessible.
- **Manipulation scan** (Kumar & Lakkaraju 2024, arXiv 2404.07981): prompt injection aimed at AI tools (visible, hidden, comments, meta, alt, JSON-LD), hidden lists of search phrases, hidden links to other websites, invisible Unicode (tag characters, bidi overrides, zero-width clusters) and random-symbol runs like "strategic text sequences". Accordions, responsive classes, sr-only labels and FAQ wording are not flagged.
- 15 rules (`geo_*`) and a **geo** part of the score (from the findings only) and a "Content checklist (16 points)" section in the full report.

v1.1: click depth (pages > 3 clicks from home), orphan pages (in the sitemap but not linked), and robots.txt blocking the CSS/JS/images Google needs.

## Toolbox
| Command | What it does | technicalseo.com equivalent |
|---|---|---|
| `robots <url> [--ua googlebot]` | Is the URL allowed, which rule decides, which page files are blocked for Google | robots.txt Tester |
| `aibots <url>` | robots.txt + what GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Bingbot, Googlebot actually receive (status, words) | AI Bot Access Tester |
| `serp "<title>" "<desc>"` or `serp --url <url>` | Pixel width of title (600 px) and description (920 px desktop, 680 px mobile), truncated preview | SERP Simulator |
| `schema <Type> data.json` | JSON-LD for LocalBusiness types, Organization, Service, Person, Article, FAQPage, BreadcrumbList + missing fields | Schema Generator |
| `review-link <placeId>` or `--query "name city" --key KEY` | Google review link (finds the Place ID with the Places API if you have a key) | Review Link Generator |
| `sitemap urls.csv [--out sitemap.xml]` | XML sitemap from CSV, with hreflang alternates (`url,lastmod,ar=…|en=…|x-default=…`) | Sitemap Generator (Google no longer accepts sitemap pings — submit in Search Console) |
| `hreflang <url>` | Codes, self-reference, x-default, duplicates, return links, status + canonical of each alternate | hreflang Tags Tester |
| `compare <url>` | Fetches as Chrome desktop/mobile, Googlebot smartphone/desktop, GPTBot, Arabic and English browsers; lists differences | Pre-rendering Tester · Mobile-First Index Tool · Locale-Adaptive Tester |
| `render <url> [--shot page.png]` | Raw HTML vs JavaScript-rendered text and links (+ screenshot) — shows content AI crawlers miss | Fetch & Render |
| `rss <feed-url>` | Items, links and dates from RSS/Atom | RSS Feed Parser |
| `kg "<query>" --key KEY` | Google Knowledge Graph entities, IDs and scores | Knowledge Graph Search |
| `algo` | Where to follow Google algorithm updates | Algo Update Tracker |
| `geo <url \| page.html> [--json]` | our 16-point checklist (after GEO-16), GEO method counts, AutoGEO rule checks, manipulation risks and the top fixes for one page | — (ours) |
| `visibility <config.json> [--out dir]` | **Share of AI voice:** asks ChatGPT (web search), Gemini (Google Search grounding), Perplexity (Sonar) and Claude (web search) your customers' questions, each several times, and reports mention rate with a 95% interval, rank vs competitors, whether your site is cited, top cited domains and the "gap" sources cited when you are not named. HTML + JSON report | — (ours) |
Not rebuilt: .htaccess tester (test on staging; online testers send your rules to a third party), AMP validator (rarely needed), Mobile-Friendly Test (Google retired it — use the audit viewport check + PageSpeed mobile), Local Search Tool (needs a SERP data API — planned with DataForSEO Google Maps).

## Keys (all free to start; keep them private, never in chat or code)
- PageSpeed Insights API key — needed in practice (keyless calls hit a shared quota).
- Places API key — only for `review-link --query`.
- Knowledge Graph Search API key — only for `kg`.
- AI visibility: `OPENAI_API_KEY`, `GEMINI_API_KEY`, `PERPLEXITY_API_KEY`, `ANTHROPIC_API_KEY` (engines without a key are skipped). Models are set in the config (`"models": {"openai": "…"}`) because model names change. Cost is roughly 20 questions × 4 engines × 3 runs = 240 calls a month per client.

### visibility config example
```json
{ "brand": { "name": "Back On Track", "aliases": ["باك أون تراك", "Back On Track Physical Therapy"], "domain": "trackjo.com" },
  "competitors": [{ "name": "Target Physiotherapy", "aliases": ["مركز نحو الهدف"] }, { "name": "Amman PT Center" }],
  "prompts": ["best physiotherapy clinic in Marj Al Hamam", "أفضل مركز علاج طبيعي في عمان", "علاج الديسك بدون جراحة في عمان"],
  "engines": ["openai", "gemini", "perplexity", "claude"], "runs": 3 }
```

## In the browser / through Claude
- DevTools or bookmark: `npm run build` → paste `dist/seomena-browser.js` on any site, run `SeoMenaRun()` (or bookmark `dist/bookmarklet.txt`). `SeoMenaGeo()` checks the open page only.
- Claude workflow: `dist/seomena-core.min.js` → `SeoMenaStart({maxPages:30})` → `JSON.stringify(SeoMenaExport())` → `node report-from-export.mjs export.json --psi psi.json --name client` (see the bayyen-engine-audit skill). The old `bayyen-*` file and function names still work.

## Files
`src/engine.js` audit core and rules · `src/scoring.js` points, comparable scores · `src/decode.js` page encodings · `src/phone.js` phone numbers of the region · `src/facts.js` city, map point, counters, file names as alt text · `src/geo.js` content checklist and manipulation scan · `src/visibility.js` AI visibility tracker · `src/report.js` bilingual reports · `src/tools.js` toolbox · `src/browser-runner.js` / `src/core-runner.js` in-page runners · `cli.mjs` · `build.mjs` · `report-from-export.mjs` · `test/run-test.mjs` (audit) · `test/rules-test.mjs` and `test/site-test.mjs` (every corrected rule: when it fires and when not) · `test/visibility-test.mjs` (names and sources in AI answers) · `test/accuracy-test.mjs` (encodings, robots.txt, comparable scores, browser build) · `test/tools-test.mjs` (toolbox) · `test/geo-test.mjs` (GEO module + visibility tracker with mocked APIs)

## Test results (12 Nov 2026)
GEO tests: a well-built English page passes (G 0.98, 16/16) and follows every AutoGEO rule; a stuffed page with hidden instructions fails (G 0.10) with all five risk types caught; an Arabic page is read correctly (answer first, Arabic-Indic digits, quote, sources, freshness); accordions, responsive classes, sr-only labels, citations, prices and FAQ wording raise no false alarms; the visibility tracker parses all four APIs (mocked) and computes mention rate, Wilson interval, rank and share of voice. In-browser bundles tested in Chromium (audit, GEO check, compact export → report). Real run: seo-mena.com build 86/100 locally, GEO-16 average 0.91, 24/24 pages above the bar.

### 10 Nov 2026
Audit test site: all expected findings found (incl. orphan page, blocked JS, broken + redirected links). Toolbox: robots rule matching, blocked resources, AI bot verdicts (robots block, server 403, OK), SERP truncation, schema, review link, sitemap with hreflang, hreflang return-link errors, UA/language differences, RSS, JavaScript-only content detection — all passed.
Real runs: trackjo.com 97/100 (8 Nov); Arsia site build 87/100 locally (technical 100 except HTTPS before hosting).

# Plan: M6, one-button client strategy

Branch `feature/m6-strategy`, from `main` (7fefbb9).

Goal: one Run button that turns a client intake into a strategy we can execute: keyword research with a quality score, pillars and clusters (topical map), content gap against competitors, zero-day topics, an off-site plan (third-party places, citations, expert signals) and a content plan with briefs. It may take long; it must be automatic, cancellable and honest about its data.

## Decisions (from Abdelrahman, 9 Dec 2026)
- Data: free sources only. No search volumes, no difficulty from a paid index, no competitor rankings. Every number says where it comes from.
- AI: the Anthropic key from Settings. New setting "Strategy model", default `claude-sonnet-5-5` (current Sonnet; `claude-sonnet-4-5` is retired on the Claude API).
- "Zero-day content" = first to publish on new topics: the run lists trending topics for the client's countries.

## Free sources (checked from the laptop's network on 9 Dec 2026)
| Source | What it gives | Terms |
| --- | --- | --- |
| Google autocomplete `suggestqueries.google.com/complete/search?client=firefox` (web, `ds=yt` for YouTube) | Up to 10 real queries per prefix, by country and language | No robots.txt on that host. Gentle rate, cached. |
| Bing suggestions `api.bing.com/osjson.aspx` | Up to 10 queries per prefix | No robots.txt. Gentle rate, cached. |
| Google Trends trending RSS `trends.google.com/trending/rss?geo=JO` | Trending searches per country with approximate traffic (for example "200+") | Not disallowed (robots.txt blocks only /explore). |
| Client and competitor sitemaps and pages | Pages and topics each site covers | We read robots.txt and follow it. |
| Search Console Queries export (CSV, optional) | Real impressions, clicks and position for the client's own site | The client's own data. |
| Latest AI visibility run for the same brand (optional) | Sites that answer engines cite (gap sources) | Our own data. |

Not used: Google News RSS (its terms allow personal feed readers only), Google Trends explore (disallowed in robots.txt), scraping Google results pages.

## Pipeline (one job, progress and cancel like Audit and AI visibility)
1. Intake check: required fields present.
2. Seeds: services and products, customer problems, customer words, locations (Arabic and English).
3. Expansion: autocomplete (Google web, YouTube, Bing) for each seed with question words and letter suffixes (Arabic and Latin). Depth: Quick, Standard, Deep. Disk cache 7 days. Backoff on 429.
4. Sites: client and up to 5 competitors: robots.txt, sitemaps, then up to N pages each (title, H1, description).
5. Trends: trending RSS for the selected countries.
6. AI step 1, topical map: central entity, source context, pillars (core money pages first), clusters (one page per intent), expert plan.
7. AI step 2, keyword assignment (batches): cluster, intent, relevance 0 to 5, notes (jobs, other countries, competitor brands are excluded).
8. Score (deterministic): `(0.30 Value + 0.25 Demand + 0.25 Winnability + 0.10 Click safety + 0.10 Relevance) / 5 x 100`; GO >= 70, MAYBE 50 to 69, NO < 50. Demand from autocomplete signals (sources, hits, position, how little was typed) or from Search Console impressions when imported. Winnability from word count, competitor coverage and the client's existing page. Labelled as estimates.
9. Gaps: clusters competitors cover and the client does not; open topics no one covers; client pages that already match (improve, do not duplicate).
10. Internal links: cluster page to pillar, pillar to clusters, siblings, no orphans.
11. Zero-day: trending items that match the client's topics, plus seasonal hooks from the intake.
12. AI step 3, off-site and briefs: third-party places (curated list by industry + current listings + AI visibility gap sources), expert signals, and briefs for the top pages (answer-first block, questions, quotes, statistics, sources, schema, links).
13. Outputs in the reports folder: `<client>-strategy-<date>.html` (report) and `.json`, `<client>-keywords-<date>.csv` and `<client>-content-plan-<date>.csv` (Excel-ready, Arabic intact).

## Files
- `app/backend/strategy/normalize.mjs`: Arabic and English normalisation, tokens, stopwords.
- `app/backend/strategy/suggest.mjs`: autocomplete sources, expansion, cache, rate limit.
- `app/backend/strategy/trends.mjs`: trending RSS parser.
- `app/backend/strategy/sites.mjs`: robots-aware sitemap and page sampler.
- `app/backend/strategy/llm.mjs`: Anthropic Messages client, tool-forced JSON, retries, cost count, key scrubbing.
- `app/backend/strategy/score.mjs`: intent rules, quality score, coverage, gaps, links, calendar.
- `app/backend/strategy/offsite.mjs`: curated third-party places by industry.
- `app/backend/strategy/intake.mjs`: intake schema, validation, saved clients in `reports/clients/`.
- `app/backend/strategy/pipeline.mjs`: the job.
- `app/backend/strategy/report.mjs`: HTML report and CSV files.
- Toolbox: two new tabs, Keyword ideas (autocomplete expansion with intent and demand signals, CSV export) and Trending now.
- `app/renderer/strategy.js` + screen in `index.html`; Settings: strategy model.

## IPC
`strategy:clients`, `strategy:loadClient`, `strategy:saveClient`, `strategy:deleteClient`, `strategy:importGsc` (open dialog, CSV), `strategy:estimate`, `strategy:start`, `strategy:cancel`; `tools:keywordIdeas`, `tools:trending`, `files:saveText` kind `csv`.

## Tests
- Unit: normalisation; autocomplete parsing, expansion and cache with a fake fetch; trends RSS parsing; sitemap sampler against a local fixture site; LLM client with a fake API (tool JSON, retry, key never in errors); score and gaps on a fixed keyword set; intake validation; full pipeline with all network mocked (files written, no key in files, cancel).
- E2E: intake form, save and load client, run with network mocked in the main process, results tabs, report opens, Toolbox keyword ideas and trending.

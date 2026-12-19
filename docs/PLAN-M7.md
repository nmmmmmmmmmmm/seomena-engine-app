# M7: Content editor, GEO Lab and keyword data (app 0.4.0, engine 2.1.0)

Goal (19 Dec 2026): a Surfer-style content editor with a live score, plus the free parts of Semrush-style keyword research, plus
something Surfer and Semrush do not have: a GEO Lab that measures how much an AI answer cites your page, and a query fan-out check.
Free data only (decided 9 Dec: no DataForSEO, no Semrush API). Research notes and sources: [`RESEARCH-2026-12.md`](RESEARCH-2026-12.md).

## What was built

| Screen | What it does | Engine module |
| --- | --- | --- |
| Content editor | Guidelines from the pages that rank (terms with count ranges, structure ranges, headings, questions, facts), a live Content Score while you write, competitor scores, query fan-out coverage, AI answer facts | `text.js`, `page.js`, `terms.js`, `score.js`, `fanout.js` |
| GEO Lab | Simulated AI answer engine over your page and the competitor pages, several runs with the source order moved around; citation rate, share of the answer, a paired A/B test of an edited draft | `geolab.js` |
| Toolbox, Keyword data | Top 10 check per keyword (difficulty estimate, intent, SERP features, what ranks, weak spots, clusters), Wikipedia interest, most read in Jordan, domain strength | `serp.js`, `app/backend/strategy/wiki.mjs` |

New keys in Settings (both optional, entered by the user, stored encrypted like the others):
- **Serper** (google.serper.dev, 2,500 free searches, no card): "Get Google top 10" in the Content editor and the Top 10 check.
- **Open PageRank** (Keywords Everywhere, free, 30,000 domains a month): domain strength and the difficulty estimate.

Without them everything still works from pasted URLs; the difficulty column then says it needs the key.

## Content editor

1. **Guidelines.** Paste 3 to 20 competitor URLs (or let Serper fill the Google top 10 and People also ask). Each page is fetched
   with robots.txt followed, the main content is read (navigation, footer and boilerplate removed), and pages under 80 words are left out with the reason.
2. **Terms** (`terms.js`). Candidates are 1 to 3 word phrases inside one clause (never across a comma or sentence), on Arabic light
   stems (Light10-style prefixes and suffixes, alef/yaa/taa marbuta unified, tanween alef removed). A phrase must appear on at least
   max(2, 25%) of the pages. Importance = (df/N)^1.3 × log2(1 + median count) × length bonus × keyword-stem bonus × heading bonus.
   Count ranges come from competitor densities scaled to the target length (min = P25 of pages that use it, max = P90).
   Tiers: core, strong, extra. Structure ranges are the 40th to 80th percentile (words, headings, paragraphs, images).
3. **Content Score** (`score.js`), like Surfer's 2026 split bar:
   - SEO score 0 to 100: terms 50, structure 20, headings 15, placement 15 (keyword in title, H1, first 100 words; title and meta length).
   - AI search score 0 to 100: upfront answer 35 (first paragraph answers with a fact), facts coverage 35, evidence 20 (numbers per
     150 words, sources, an expert quote, a visible date, a price when most competitors show one), fan-out coverage 10.
   - Content Score = 0.6 × SEO + 0.4 × AI. Parts that do not apply are left out and the rest rescaled.
   - Competitor scores are leave-one-out (each page scored against a model built from the others), with Spearman ρ between score and
     rank shown, so the user sees how much the score tracks this SERP (Surfer's own study: ρ = 0.28; aim 10 to 20 points above the
     competitors, not 100).
4. **Facts.** Fact topics are what competitors state with numbers (prices, times, warranties). "Add AI answer facts" asks Claude for the
   facts an AI answer would state: labels only, never values. The writer fills in real numbers; the app never invents facts.
5. **Query fan-out** (`fanout.js`). AI search splits a question into sub-queries and retrieves a passage for each. Sub-queries come from
   14 Arabic/English templates, the questions you add, competitor questions and (optionally) Claude. The draft is cut into passages
   under their headings; each sub-query gets the best passage by IDF-weighted stem coverage with intent synonyms (price, time, best, how).
   Answered from 75%, partly from 45%; numeric sub-queries need a number in the passage. Competitor coverage is shown, so gaps are visible.
   Lexical on purpose: transparent, offline, and BM25-style matching is a strong Arabic baseline (MIRACL Arabic).
6. Projects are saved as JSON in `reports\content\`, and the draft exports as a clean HTML article.

On the fixtures (5 Arabic AC-maintenance pages): the complete draft scores 75+, a thin draft under 40, the competitors average
about 73 to 78 with ρ 0.30 to 0.36, and fan-out coverage of the good draft is 82%.

## GEO Lab

A controlled generative-engine simulation in the style of the GEO paper (Aggarwal et al., KDD 2024): Claude answers the query from a
fixed list of numbered sources (your page plus the competitor pages, up to 7), and the answer's citation markers are counted.

- **Estimand** (stated in every report): the share of a generated answer that cites your page, given that your page is one of the
  retrieved sources. It does not say whether Google or ChatGPT retrieves your page; that is ranking.
- **Metrics:** cited in (Wilson 95% interval), share of the answer (position-adjusted word count, pawc, from the GEO paper),
  cited first, fair share (1 / number of sources), answers without citations (counted, not dropped).
- **Position bias:** list position strongly drives first citation (What Gets Cited, SIGIR 2026), so your page visits every position
  in turn and the others are shuffled with a fixed seed.
- **Repetition:** 8 runs per version by default (the critical survey: start with 7 to 8 repetitions; 12 to 16 for tighter intervals).
- **A/B:** the edited draft (version B) sees exactly the same source orders and competitor texts as the current page (version A).
  The difference is reported with a paired bootstrap 95% interval and an exact sign test. No AI judge: every number comes from the markers.
- **Model:** `claude-haiku-5-5` ($0.10 / $0.50 per million tokens, Dec 2026). The app shows calls, tokens and cost before running
  (Claude 5 models count about 30% more tokens for the same text; the estimate includes that).
- Reports: `<query>-geolab-<date>.html` and `.json` in the reports folder, listed under Reports as "GEO Lab".
- Use it to compare versions of your own page before publishing. One model is not Google or ChatGPT; the screen says so.

Claude 5 request rules (platform.claude.com migration guide, Dec 2026): no `temperature`; thinking is on unless disabled, so Haiku and
Sonnet 5 get `thinking: {type: "disabled"}` and Opus/Fable 5 get room for it; text is read by block type. If the API still refuses a
sampling or thinking setting, the call is retried once without it.

## Keyword data: Top 10 check

For up to 20 keywords (one Serper search each, cached 7 days; Open PageRank cached 30 days):

- **Difficulty estimate 0 to 100** = 8 × position-weighted strength of the top 10 (Open PageRank 0 to 10, weight 1/log2(rank+1))
  + 15 × share of strong sites (5+) + 10 × share of titles with the full keyword − 2 per weak result. Posts on social networks and
  forums count as weak pages (strength 2) whatever the domain's rank; videos count 4. Bands as Semrush: very easy under 15, easy
  under 30, possible under 50, difficult under 70, hard under 85, very hard. Unknown when fewer than 60% of results have a strength.
  It is an estimate from the link graph, not Google or Semrush data: compare keywords with each other.
- **Intent from the results:** local (local pack, place name, listings), commercial (shopping, price or comparison words, titles with
  prices), informational (featured snippet, knowledge panel, People also ask, reference sites, question keyword, mostly articles),
  brand (top result is the brand with sitelinks). The strongest signal set wins; a second intent with 2+ signals is shown too.
- **What ranks:** page kinds (service pages, homepages, articles, "best" lists, listings, reference sites, social posts, videos).
- **Weak spots:** social posts, forums and domains under 3 in the top 10, plus a note when under 40% of titles use the full keyword.
- **Clusters:** keywords whose top 10 share 3+ URLs (2 to 4, adjustable) with the cluster's first keyword go on one page
  (the SERP-overlap method of keyword clustering tools). List the most important keyword first.
- **Open in Content Editor** fills the editor with the keyword, its top 10 URLs and People also ask.

Wikipedia interest (Wikimedia Analytics API, CC0, no key, descriptive User-Agent) is an interest index for a topic, not search
volume; "Most read in Jordan" uses the top-per-country endpoint.

## Tests

- Engine: `engine/test/content-test.mjs` (7 tests, including a Monte-Carlo check that the Wilson and bootstrap intervals cover
  the true rate) and `engine/test/serp-test.mjs` (6 tests). `cd engine && npm test` runs all engine tests.
- App unit tests: `test/unit/content.test.mjs` (Content editor backend against local fixture pages with a robots.txt, GEO Lab with
  a mocked Claude, Wikipedia and Open PageRank, the Top 10 check with fake Serper and Open PageRank, cache, keys never in errors or
  cache files, Claude 5 request rules) and `test/unit/renderer.test.mjs` (no top-level name declared in two renderer scripts, no
  repeated element id; both bugs happened once during M7).
- Electron e2e: Content editor (build, low then high score live, AI facts, fan-out with AI sub-queries, competitor scores, save),
  GEO Lab (estimate, run, paired result, report listed), Keyword data (key gate, top 10 check, clusters, open in the editor).
  136 checks. Screenshots: `content-*.png`, `geolab-*.png`, `toolbox-keyword-*.png`.

## Limits and next steps

- No search volumes: free sources do not have them. Wikipedia readers and autocomplete order are interest signals only.
- The difficulty formula is a first calibration. Check it against real rankings for 2 to 3 months, then adjust the weights.
- Possible next: Wikipedia interest inside the Client strategy run; a Search Console import in the Content editor (real queries for
  fan-out); a GEO Lab run with web-search engines (ChatGPT, Perplexity) using the AI visibility keys.

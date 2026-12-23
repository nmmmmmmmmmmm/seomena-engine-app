# R3 — GEO rules: evidence check

Researcher report for the SEO MENA Engine. Written 23 December 2026. Research only: no code was changed.

## Short answer

1. All 13 papers exist. Most numbers in our notes are copied correctly. Two are used wrongly in customer text: the GEO-16 "78%" and "freshness r = 0.68".
2. Six fix texts quote a study figure (five percentages and one correlation). Each one comes from a single lab simulation or a single observational study. Later tests with newer models and fuller pipelines (C-SEO Bench 2025, SAGEO Arena 2026) did not repeat the gains. None of the six figures is fair to show a clinic owner.
3. Google's guide for AI Overviews and AI Mode (updated 2 Dec 2026) says normal SEO is what matters. It tells owners they can ignore llms.txt, chunking, rewriting for AI, and special structured data.
4. The four safety rules are well founded. Google's spam policies (updated 23 Nov 2026) and Bing's webmaster guidelines both treat attempts to steer AI answers as abuse.
5. No study tests any of these on-page signals on Arabic pages or on clinics. The only Arabic and local data I found describe which kinds of sites get cited, not which page features help.

**How I checked.** arXiv pages were read on 23 Dec 2026 through a fetch tool (stored copies, most of them dated between 5 Oct and 23 Dec 2026). That tool returns a summary of the page, not the raw text, so I asked for exact numbers and re-asked on the key ones. Google's AI guide, Google's spam policies, Bing's guidelines, the OpenAI help page and the Unicode emoji standard were opened in a live browser on 23 Dec 2026. Source codes like [S4] or [G1] point to the list at the end, which has every link and date. I did not see the repo file docs/RESEARCH-2026-12.md; I checked the claims as listed in my task.

---

## Table A — papers checked

"Confirmed" means the number is in the paper. "Different" means the paper says something else. "Not found" means I could not find it in the text I could read.

| # | Paper (correct title; authors) | Exists? Date, venue, link | Numbers in our notes | Kind of evidence | Domains and languages (Arabic, local, health?) | Main limits |
|---|---|---|---|---|---|---|
| 1 | **GEO: Generative Engine Optimization** — Pranjal Aggarwal, Vishvak Murahari, Tanmay Rajpurohit, Ashwin Kalyan, Karthik Narasimhan, Ameet Deshpande | Yes. arXiv v1 16 Nov 2023, v3 28 Jun 2024; accepted to KDD 2024. [arxiv.org/abs/2311.09735](https://arxiv.org/abs/2311.09735) | GEO-bench 10k queries: **confirmed** (8k/1k/1k split). Quotes 19.3 → 27.2: **confirmed** (Table 1). +41%: **confirmed** (table caption). Statistics +30%: **confirmed by arithmetic only** (25.2 vs 19.3 = +30.6%). Cited sources +27%: **confirmed by arithmetic only** (24.6 vs 19.3 = +27.5%). Keyword stuffing −8%: **confirmed for one metric only** (17.7 vs 19.3 = −8.3%); on the paper's second metric it went up (20.2 vs 19.3 = +4.7%). | Experiment on a simulated answer engine: GPT-3.5-turbo given the top 5 Google results, 5 answers per query. Plus a small check on live Perplexity. | 25 domains, health among them (as a label only). English. Nothing on Arabic or local businesses. | 2023 models. Visibility here means the share of words in the answer, not clicks. Gains went to low-ranked pages (rank 5: +98% to +115%) while the top-ranked page lost 21% to 30% (Table 2). Not repeated by papers 2 and 5. |
| 2 | **C-SEO Bench: Does Conversational SEO Work?** — Haritz Puerto, Martin Gubri, Tommaso Green, Seong Joon Oh, Sangdoo Yun | Yes. arXiv 6 Jun 2025, v3 20 Oct 2025; NeurIPS 2025 poster (the track is not shown on the NeurIPS page; paper 10 lists it as Datasets and Benchmarks). [arxiv.org/abs/2506.11097](https://arxiv.org/abs/2506.11097) | About 1,900 queries: **confirmed** (1,921). 16,360 documents: **confirmed**. 6 domains: **confirmed** (retail, video games, books; web, news, debate). 3 of 54 significant: **confirmed** (two for an llms.txt-style summary, one for all methods combined, all in product domains). None in QA: **confirmed**. Gains shrink with adoption: **confirmed** (tested up to 10 actors). | Experiment, simulated engine: GPT-4o-mini, Claude 3.5 Haiku, o3 and o4-mini answering over a fixed set of documents. | Products and question answering. English only. Nothing on Arabic, local or health. | No retrieval stage. White-hat methods only. The text I read does not explain how the 54 cases are counted. The paper text says the statistics method lowered ranking in 19 of 24 settings (I could not check the table colours). |
| 3 | **What Generative Search Engines Like and How to Optimize Web Content Cooperatively** (AutoGEO) — Yujiang Wu, Shanshan Zhong, Yubin Kim, Chenyan Xiong | Yes. arXiv 13 Oct 2025; ICLR 2026. [arxiv.org/abs/2510.11438](https://arxiv.org/abs/2510.11438) | Rules learned from data: **confirmed**. +36% on average: **confirmed** as 35.99% in the introduction, but the baseline and the averaging are not defined in the text I read (other figures: up to 50.99% over the strongest baseline; 20.99% for the small model). Conditional on retrieval: **confirmed** (the page is one of 5 already-retrieved candidates). | Experiment on simulated engines built on Gemini 2.5 Flash-Lite, GPT-4o-mini and Claude 3 Haiku. No live engine, no traffic. | GEO-Bench, research-style questions, e-commerce. English. Nothing on Arabic, local or health. | Rules differ by dataset and model: the conclusion-first rule is missing from the e-commerce rule set. **No paragraph-length rule exists in the paper.** Paper 5 found AutoGEO rewriting cut retrieval 36%, reranking 42% and citations 22% in a full pipeline. |
| 4 | **AI Answer Engine Citation Behavior An Empirical Analysis of the GEO16 Framework** — Arlen Kumar, Leanid Palkhouski | Yes. arXiv 13 Sep 2025, one version, no peer-reviewed venue. [arxiv.org/abs/2509.10762](https://arxiv.org/abs/2509.10762) | 16 pillars: claimed, but only 14 are named and no sub-signals, weights or cut-offs are published (**confirms our notes**). "Cited 78% of the time": **different**, see note 1. "Freshness r = 0.68": **different**; 0.68 belongs to a combined Metadata and Freshness pillar, and the type of correlation and the outcome are not defined. | Observational, one snapshot. Engines: Brave Summary, Google AI Overviews, Perplexity. 70 prompts, 1,702 citations, 1,100 unique URLs. | English B2B SaaS pages (16 verticals). Healthcare is a 6.6% slice of citations and is not analysed. Nothing on Arabic or local. | No uncited control group is described. The term citation rate is never defined. Data not released. Brand and links not measured. The authors are the CEO and CTO of Wrodium, which sells AI-visibility and content-freshness software [S4b, 24 Apr 2026]. |
| 5 | **SAGEO Arena: A Realistic Environment for Evaluating Search-Augmented Generative Engine Optimization** — Sunghwan Kim, Wooseok Jeong, Serin Kim, Sangam Lee, Dongha Lee | Yes. arXiv 12 Feb 2026, v2 7 Aug 2026; KDD 2026. [arxiv.org/abs/2602.12187](https://arxiv.org/abs/2602.12187) | 171,003 documents: **confirmed**. 2,700 queries: **confirmed** (300 from each of 9 datasets). Body-only optimisation −9% top-20, −16% top-10 after reranking, −6% final citation: **confirmed** (relative changes, averaged over methods). | Experiment, simulated full pipeline: BM25 retrieval, then a reranker, then an LLM that cites. Fixed crawl. | Web search, QA, shopping and others (full list of the 9 datasets not seen). Language not stated. Nothing on Arabic or local; health not confirmed. | One main retriever. One crawl. Limitations appendix not seen. Structure-only edits (title, meta, headings, schema as one bundle) raised retrieval 22%, but reranking fell 17% and citations rose only 2%. |
| 6 | **What Gets Cited: Competitive GEO in AI Answer Engines** — Rahul Vishwakarma, Shushant Kumar, Ratnesh Jamidar (Sprinklr) | Yes. arXiv 25 May 2026; SIGIR 2026, 5-page paper. [arxiv.org/abs/2605.25517](https://arxiv.org/abs/2605.25517) | 252,000 trials: **confirmed** (42,000 per model). 6 models: **confirmed**. 18 factors: **confirmed**. Relevance and list position dominate: **confirmed**. Explicit price and recent timestamp strong: **confirmed**. | Experiment, simulated: two test documents are injected and the model picks which to cite first. No search engine is called. | Product-review content in 50 consumer categories. English. Nothing on Arabic, local or health. | Only two competing documents. Brands hidden. Test text written by GPT-4o. Authors work at a vendor. Quotes, author credentials and keyword stuffing were **not** tested. Results for a missing date were inconsistent. |
| 7 | **From Citation Selection to Citation Absorption: A Measurement Framework for Generative Engine Optimization Across AI Search Platforms** — Zhang Kai, He Xinyue, Yao Jingang | Yes. arXiv 28 Apr 2026 (v2 29 Apr 2026); preprint. [arxiv.org/abs/2604.25707](https://arxiv.org/abs/2604.25707) | 602 prompts: **confirmed**. 21,143 citations: **confirmed**. Numbers +62%: **confirmed** (+61.55%). Definitions +57%: **confirmed** (+57.33%). Comparisons +55%: **confirmed** (+55.28%). How-to +41%: **confirmed** (+41.20%). Q&A −6%: **confirmed** (−5.74%). Sources per prompt 6.9 / 12.1 / 16.4: **confirmed** (6.88, 12.06, 16.35). | Observational data from live ChatGPT, Google AI Overview/Gemini and Perplexity. | Six prompt groups, including healthcare (2,379 citation records) and local (2,223). Prompts in Chinese and English. No Arabic. No per-feature result for the health or local groups. | The percentages are raw gaps in a home-made influence score between cited pages with and without a feature. No controls, no confidence intervals. Only pages that could be fetched. Authors say cause is not shown. |
| 8 | **Generative Engine Optimization at Scale: Measuring Brand Visibility Across AI Search Engines** — Pratyush Kumar (Ranqo) | Yes. arXiv 18 Jun 2026; preprint. [arxiv.org/abs/2606.20065](https://arxiv.org/abs/2606.20065) | 102,025 responses: **confirmed**. 149,912 citations: **confirmed**. 5 engines: **confirmed** (ChatGPT, Gemini, Perplexity, Claude, Grok; Google AI Overviews is not one of them). 2.9% to the brand's own site: **confirmed** (4,392 citations); 75.2% went to other companies' sites. | Observational data from a vendor's tracking product, March to May 2026. | 102 brands, skewed to SaaS, fintech and Indian consumer brands. Nothing on Arabic, local or health. | Convenience sample. Vendor author. No causal claim. **Not a guide for local clinics**: two US local-search studies put business websites at 42% [L1, 13 Nov 2026] to nearly 60% [L2, 19 Aug 2026] of local AI citations. |
| 9 | **GEO-Bench: Benchmarking Ranking Manipulation in Generative Engine Optimization** — Ojas Nimase, Zhe Chen, Yue Zhao, Xiyang Hu | Yes. arXiv 27 May 2026, v3 12 Oct 2026; preprint. [arxiv.org/abs/2605.29107](https://arxiv.org/abs/2605.29107) | Our notes give no number. Key results: normalised rank gain 0.079 to 0.125 for plain rewrites (quotes 0.105, citations 0.098, statistics 0.090); 0.013 to 0.031 for gradient-made gibberish suffixes; 0.179 for the best black-box attack. | Experiment, simulated ranker (Llama-3.1-8B, with transfer tests on four other models). | Products and general content. Short English lists. Nothing on Arabic, local or health. | Automated judging only. No live engine. No retrieval stage. Name clash: this is not the GEO-bench dataset of paper 1. |
| 10 | **Optimizing Visibility in Generative Engines: A Critical Survey of Generative Engine Optimization (2023-2026)** — Olivier Martinez | Yes. arXiv 15 Jul 2026; preprint. [arxiv.org/abs/2607.14035](https://arxiv.org/abs/2607.14035) | Daily source overlap 0.34 to 0.42: **confirmed**; it comes from Schulte et al. [S10b, 8 Apr 2026]: 4 engines, 32 German prompts run from Switzerland, 24 Jan to 20 Mar 2026. 7 to 8 repetitions: **confirmed as a starting point only**. AI Overviews on 13.7% of queries and 64.7% of question-form queries: **confirmed**; it comes from Xu et al. [S10c, IMC 2026]: 55,393 trending queries, 13 Mar to 21 Apr 2026. | Scoping review of 45 studies. Not a meta-analysis. | Says languages and regions are an open gap. Nothing on Arabic. | One author. Several key sources are unreviewed preprints. 13.7% is for trending queries, not all searches. The overlap figure is from a small Swiss sample. |
| 11 | **Evaluating Verifiability in Generative Search Engines** — Nelson F. Liu, Tianyi Zhang, Percy Liang | Yes. arXiv 19 Apr 2023 (v2 23 Oct 2023); **Findings of** EMNLP 2023. [arxiv.org/abs/2304.09848](https://arxiv.org/abs/2304.09848) | 51.5% of sentences fully supported: **confirmed**. 74.5% of citations support their sentence: **confirmed**. | Human audit of live engines (Bing Chat, NeevaAI, perplexity.ai, YouChat), February to March 2023, 1,450 queries per engine. | General questions. Language not stated. No health set. | 2023 products. Measures whether citations back the claims, not which pages get cited. |
| 12 | **Search Arena: Analyzing Search-Augmented LLMs** — Mihran Miroyan, Tsung-Han Wu, Logan King, Tianle Li, Jiayi Pan, Xinyan Hu, Wei-Lin Chiang, Anastasios N. Angelopoulos, Trevor Darrell, Narges Norouzi, Joseph E. Gonzalez | Yes. arXiv 5 Jun 2025 (v2 2 Mar 2026); ICLR 2026. [arxiv.org/abs/2506.05334](https://arxiv.org/abs/2506.05334) | 24,069 conversations: **confirmed**. 12,652 votes: **confirmed**. 71 languages: **confirmed**. | Observational: crowd votes on live search-augmented models, 18 Mar to 8 May 2025. | Open topics. English 58.3%, Russian 11.8%, Chinese 7.0%. Arabic is not mentioned. | Correlational. Measures which answer users prefer, not what gets a page cited. |
| 13 | **Manipulating Large Language Models to Increase Product Visibility** — Aounon Kumar, Himabindu Lakkaraju | Yes. arXiv 11 Apr 2024 (v2 2 Sep 2024); preprint. [arxiv.org/abs/2404.07981](https://arxiv.org/abs/2404.07981) | Our notes give no number. Result: a machine-optimised string of scrambled tokens moved a made-up coffee machine to the top recommendation; with random product order about 40% of runs improved and about 60% did not change. | Experiment, simulated: Llama-2 and 10 invented products. | E-commerce. English. Nothing on Arabic, local or health. | Assumes the page is already retrieved. One open model. No live engine tested. Paper 9 later found such strings weak and easy to detect. |

### Notes on Table A

**Note 1 — the GEO-16 "78%".** The number 78 appears four times in the paper [S4, 13 Sep 2025]: (a) in the abstract printed inside the paper, as a cross-engine citation rate for pages above both bars; (b) and (c) as the citation rate of Brave alone, in text and table; (d) as 0.78, the sensitivity of the G ≥ 0.70 cut-off. The abstract shown on the arXiv listing does not contain it. The body never reports the citation rate of pages above the bars against pages below them. The URLs came from the engines' own citations, and no uncited comparison group is described. So "78%" is not a prediction for a new page, and its meaning is not defined. It should not be shown to customers.

**Note 2 — which engines, how many pages, which industry (GEO-16).** Brave Summary, Google AI Overviews and Perplexity; 1,100 unique URLs from 1,702 citations; 70 prompts; English B2B SaaS [S4].

**Note 3 — what later tests found for the three tactics our fix texts promote.**

| Study (date) | Set-up | Quotes | Statistics | Cite sources |
|---|---|---|---|---|
| GEO [S1, KDD 2024] | GPT-3.5 over top-5 results; share of answer words | +40.9% | +30.6% | +27.5% |
| GEO, live Perplexity check [S1, KDD 2024] | same metric | +20.7% (text says 22%) | +8.7% | not in table |
| C-SEO Bench [S2, NeurIPS 2025] | GPT-4o-mini, QA domains (web / news / debate); change in citation position | 0.00 / −0.06 / −0.19 | −0.53 / −0.05 / −0.80 | +0.03 / −0.10 / −0.15 |
| SAGEO Arena [S5, KDD 2026] | full pipeline; change in final citation rate | −7% | −4% | −4% |
| GEO-Bench manipulation [S9, Oct 2026 preprint] | Llama-3.1-8B ranker; normalised rank gain | 0.105 | 0.090 | 0.098 |

Reading: one early simulation showed large gains; a re-test on newer models found none that were significant; a full pipeline found small losses; one more simulation found small gains. That is not a basis for a promised percentage.

---

## Section B — official guidance

### Google

**B1. Optimizing your website for generative AI features on Google Search** — [developers.google.com/search/docs/fundamentals/ai-optimization-guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). Last updated 2 Dec 2026. Read live on 23 Dec 2026. The old address (/search/docs/appearance/ai-features) now redirects here.

- AI Overviews and AI Mode sit on top of Google's normal ranking and quality systems, so ordinary SEO still applies. Google treats AEO and GEO work as SEO.
- What owners should do: write original content from real experience; keep facts correct and current; organise pages for readers with clear headings; add good images or video; make sure pages are crawlable, indexed and allowed to show a snippet.
- A site must also be included in the Search Console setting for generative AI features. Inclusion is the default, and the control reached all sites by 31 Aug 2026 [G8].
- For local businesses the guide points to Google Business Profile (and Merchant Center for products).
- Its myth-busting list says owners can ignore: llms.txt and other special files or markup (Search does not use them; they neither help nor harm); chunking content into small pieces (no ideal page length); rewriting content just for AI; chasing inauthentic mentions; and over-focusing on structured data.
- Making a separate page for every wording of a question, mainly to steer rankings or AI answers, falls under the scaled content abuse spam policy.
- Measuring: Search Console now has a generative AI performance report.

**Our code comment "Google says structured data is not required for its AI answers": confirmed.** The same guide (2 Dec 2026) states that structured data is not needed for generative AI search and that no special schema.org markup exists for it. It still recommends structured data for rich results.

**llms.txt:** the guide names it and says Google Search ignores it [G1]. Search Engine Journal (20 May 2026) reports that Chrome's Lighthouse 13.3 added an experimental llms.txt check, so different Google products send different signals; Search's position is the one that matters for AI Overviews [G10].

**B2. Attribution and factuality in Search generative AI features** — [link](https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality). Last updated 10 Dec 2026. Supporting links are chosen from the ranked results that are relevant to the question. Advice to owners: put key information in text; build trust with clear sourcing and with information about the author or the site (an author page or an About page); fix factual errors; update pages when facts change; do not change a page's date unless the content really changed.

**B3. Spam policies for Google web search** — [link](https://developers.google.com/search/docs/essentials/spam-policies). Last updated 23 Nov 2026. Read live on 23 Dec 2026.

- The opening definition of spam now covers attempts to steer generative AI answers in Search, next to attempts to steer rankings.
- Hidden text and link abuse: content placed only for search engines and not easy for visitors to see. Examples: white text on white, text behind an image, text pushed off-screen with CSS, font size or opacity zero, a link on one small character. Not a violation: accordions, tabs, sliders, tooltips, screen-reader-only text.
- Keyword stuffing: filling a page with keywords or numbers to steer rankings. Examples: lists of phone numbers, blocks of city and region names, unnatural repetition.
- Hacked content: includes content injection, where an attacker adds hidden text or links that the owner may not notice.
- Scaled content abuse: includes many pages of text that makes little sense but holds keywords.
- Consequences: pages may rank lower or not appear at all; human review can lead to a manual action.
- The page has no rule that names prompt injection or invisible Unicode as such (I searched the live page for both words).

**B4. Creating helpful, reliable, people-first content** — [link](https://developers.google.com/search/docs/fundamentals/creating-helpful-content). Last updated 5 Oct 2026. Asks whether authorship is clear, with bylines where readers expect them; whether sourcing and expertise are evident; says E-E-A-T is not itself a ranking factor but trust counts most and weighs more on health and money topics; warns against changing dates to look fresh and against writing to a word count.

**B5. Guidance on third-party SEO tools and advice** — [link](https://developers.google.com/search/docs/fundamentals/third-party-seo). Last updated 5 Jun 2026. Third-party tools have no access to Google's ranking data; their scores and predictions are their own; no tool is approved by Google; AEO and GEO tools are named among services to treat with care; Search Console is the first-party data source. This applies directly to how our engine words its GEO score.

**B6. Other Google pages.** Byline dates ([link](https://developers.google.com/search/docs/appearance/publication-dates), 10 Dec 2025): show a clear visible date and matching structured data; it does not call dates a ranking factor. Controls ([link](https://developers.google.com/search/docs/fundamentals/gen-ai-controls), 24 Nov 2026): nosnippet, data-nosnippet, max-snippet, noindex, Google-Extended and the Search Console control. AI Overviews have been available in Arabic and across the MENA region since 20 May 2025 (Jordan is not named on that page) [G9].

### Bing / Microsoft

**B7. Bing Webmaster Guidelines** — [bing.com/webmasters/help/webmaster-guidelines-30fba23a](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a). The page shows no date; Search Engine Journal dates the rewrite to 27 Feb 2026 [B2]. Read live on 23 Dec 2026.

- Covers Bing search, Copilot and the grounding API together. States that SEO basics still decide eligibility for AI answers. Names GEO and says it guarantees no citations.
- Content advice: satisfy the user's need; be original; make facts and definitions explicit; name people, organisations and places consistently; keep one topic per URL; **place essential information near the top and avoid long introductions**; keep content current and use freshness signals properly (sitemap lastmod, IndexNow).
- Structured data may help grounding but guarantees nothing, and must match the visible page.
- Abuse list, with reduced ranking, loss of grounding or delisting as the stated results: cloaking; keyword stuffing and wording engineered to trigger citations or AI answers; misleading structured data; **prompt injection and AI manipulation**; scaled auto-generated content.
- The page does not use the word "hidden" and does not mention llms.txt (I searched the live page for both).
- History: Bing first added a prompt-injection line on or just before 1 Jul 2024 [B3].

**B8. Microsoft blog posts.** *Optimizing Your Content for Inclusion in AI Search Answers*, Krishna Madhavan, 8 Oct 2025 [B4]: advice on clear headings, question-and-answer blocks, lists and tables, self-contained sections, schema as a help; warns against walls of text, key answers hidden in tabs, and keyword-stuffed descriptions. It gives no data that these steps change selection. Bing Webmaster Tools got an AI Performance report (citations, cited pages, grounding queries) in public preview on 10 Feb 2026 [B5].

### OpenAI, Perplexity, Anthropic

- **OpenAI** — Overview of OpenAI Crawlers, [developers.openai.com/api/docs/bots](https://developers.openai.com/api/docs/bots) (no date on page; read 23 Dec 2026). To appear in ChatGPT search, allow OAI-SearchBot in robots.txt; changes take about 24 hours. GPTBot is for training; ChatGPT-User is for user-triggered visits. No content advice, nothing on llms.txt or structured data. The older publisher FAQ address (help.openai.com article 12627856) now redirects to an unrelated page, so I found **no OpenAI content guidance**.
- **Perplexity** — Perplexity Crawlers, [docs.perplexity.ai/guides/bots](https://docs.perplexity.ai/guides/bots) (no date; read 23 Dec 2026). Allow PerplexityBot and its IP ranges. No content advice.
- **Anthropic** — Claude Help Center, [link](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) (4 Nov 2026). Three bots: ClaudeBot (training), Claude-User (user-triggered), Claude-SearchBot (search index). Blocking Claude-SearchBot may reduce visibility in Claude's search answers. No content advice.

None of these three publishes rules about hidden text, keyword stuffing or text aimed at AI.

---

## Arabic and local evidence (read before Table C)

- **On-page signals in Arabic: none.** No study in Table A tested Arabic. Where a language is stated it is English, apart from paper 7 (Chinese and English), paper 12 (votes in 71 languages, Arabic not mentioned) and the Swiss study behind paper 10 (German). Paper 10 lists languages and regions as an open gap (15 Jul 2026).
- **Which sources get cited for Arabic questions: one small study.** A PR agency (Jamco PR, data 3 to 7 Dec 2026, run from Amman) asked 6 questions in Arabic about tech vendors in the UAE and Saudi Arabia. Google AI Overviews took 69% of its sources from Arabic-language pages when asked in Arabic and none when the same questions were asked in English; ChatGPT and Gemini cited much the same sources in both languages [L3]. Six questions, one agency, not health: treat as a hint only.
- **Local businesses: two US vendor studies, about source types only.** Business websites made up 42% of 1.9 million local AI citations in BrightLocal's study [L1, 13 Nov 2026] and nearly 60% of Gemini's local citations in Steady Demand's study [L2, 19 Aug 2026]. Google Business Profile was about 28.5% of citations in the first study. Neither measured dates, statistics, quotes, authors or schema.
- **Stability.** AI answers change from run to run: 0.34 to 0.42 day-to-day overlap of sources [S10b, 8 Apr 2026]; 21% to 33% overlap between repeat runs of the same local prompt, depending on the engine [L1, 13 Nov 2026]. One check proves little.

---

## Table C — verdict for each of the 14 rules

Verdict rule I used: a rule may take points when an official search-engine policy or guideline backs it, or when at least two independent controlled tests agree and no stronger re-test disagrees. Otherwise it is shown without points.

| # | Rule (now) | Verdict | Recommended severity | Best source and link | Source date | What it says (my words) | Fix-text note | Arabic / local evidence | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| 1 | geo_below_bar (high) | **INFO-ONLY** | info, 0 points. Also stop using the GEO-16 average as a cap on the category score. | GEO-16 paper, [arxiv.org/abs/2509.10762](https://arxiv.org/abs/2509.10762) | 13 Sep 2025 | Observational audit of 1,100 URLs taken from citations by three engines, English B2B SaaS only; weights and cut-offs unpublished; no above-versus-below-threshold citation rates given. | **Remove the 78% line.** It is not a prediction and is not defined in the paper (note 1). Suggested: *This is our own checklist score, inspired by the GEO-16 study. It has not been shown to predict AI citations for sites like yours.* | No evidence for Arabic or local sites. | High |
| 2 | geo_no_date (medium) | **CHANGE WEIGHT** | low; apply to articles and advice pages, not every service page | What Gets Cited, [arxiv.org/abs/2605.25517](https://arxiv.org/abs/2605.25517) | 25 May 2026 | Across six models, recent-dated pages beat old-dated ones consistently; having no date versus an old or recent date gave inconsistent results. | **Remove "r = 0.68".** It is for a mixed metadata-and-freshness pillar in a vendor's observational study. Suggested: *Show a real "last reviewed" date on advice pages, and change it only when the content changes.* Google warns against changing dates without real edits [G2, 10 Dec 2026]. | No evidence for Arabic or local sites. | Medium |
| 3 | geo_no_sources (medium) | **CHANGE WEIGHT** | low; apply to pages that make health claims | Google, Attribution and factuality in Search generative AI features, [link](https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality) | 10 Dec 2026 | Google advises clear sourcing and author or site information to build trust for content linked in AI answers; it promises no citation gain. | **Remove "+27%".** One 2024 simulation; a 2025 re-test found no significant gain and a 2026 full pipeline found −4% (note 3). Suggested: *Link medical claims to a trusted source. Google names clear sourcing as a trust practice; a citation gain is not proven.* | No evidence for Arabic or local sites. | Medium |
| 4 | geo_no_stats (medium) | **INFO-ONLY** | info | C-SEO Bench, [arxiv.org/abs/2506.11097](https://arxiv.org/abs/2506.11097) | 6 Jun 2025 | Re-test of GEO methods on newer models: no single GEO-paper method gained significantly; the statistics method lowered ranking in 19 of 24 settings. | **Remove "+30%".** Also a safety point on a health site: the nudge can lead to made-up numbers; paper 10 warns of this. Suggested: *Where you have real figures (price, session length, recovery time), state them plainly. Never add numbers you cannot back up.* | No evidence for Arabic or local sites. | Medium |
| 5 | geo_no_quotes (low) | **INFO-ONLY** | info | SAGEO Arena, [arxiv.org/abs/2602.12187](https://arxiv.org/abs/2602.12187) | 12 Feb 2026 (v2 7 Aug 2026) | In a full retrieve-rerank-generate pipeline, adding quotations to body text cut reranking presence 10% and final citations 7%. | **Remove "+41%".** It is real for one metric in a 2023–24 GPT-3.5 simulation and was not repeated. Suggested: *Optional: a short named quote from your doctor can help readers trust the page. No proven effect on AI citations.* | No evidence for Arabic or local sites. | High |
| 6 | geo_not_answer_first (medium) | **CHANGE WEIGHT** | low | Bing Webmaster Guidelines, [link](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a) | Page undated; rewrite reported 27 Feb 2026; read 23 Dec 2026 | Bing tells site owners to put essential information near the top and skip long introductions, saying early clarity helps grounding. | No number to remove. Change the label from "AutoGEO rule" to Bing's guidance: the AutoGEO rule was learned in simulated engines and is missing from its e-commerce rule set. Google says no AI-specific rewriting is needed [G1]. Suggested: *Put the main answer in the first lines. Bing recommends it, and it helps visitors too.* | No evidence for Arabic or local sites. | Medium |
| 7 | geo_long_paragraphs (low) | **INFO-ONLY** | info | Google guide to generative AI features, [link](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) | 2 Dec 2026 | Google lists chunking among things to ignore: no need to split content into small pieces, and no ideal page length. | No number to remove. **Remove the "AutoGEO rule" label: the paper has no paragraph-length rule**; the 120-word limit is ours. Suggested: *Shorter paragraphs are easier for visitors to read. This is a readability tip, not an AI ranking factor.* | No evidence for Arabic or local sites. | High |
| 8 | geo_stuffing (high) | **KEEP** | high | Google spam policies, [link](https://developers.google.com/search/docs/essentials/spam-policies) | 23 Nov 2026 | Keyword stuffing is a named spam practice; violating sites can rank lower or drop out of results, by algorithm or manual action. | **Remove "−8%".** It is one metric in one 2024 simulation; the paper's other metric rose. The policy is the real reason. Suggested: *Keyword stuffing breaks Google's and Bing's spam rules and can lower or remove your pages. Lab tests found no gain in AI answers either.* | Policy covers all languages. No Arabic-specific study. | High |
| 9 | geo_promo (low) | **INFO-ONLY** | info | What Gets Cited, [arxiv.org/abs/2605.25517](https://arxiv.org/abs/2605.25517) | 25 May 2026 | Neutral versus promotional wording changed which source was cited first in only two or three of six models. | No number to remove. Soften the "AutoGEO rule" label (simulated engines only). The 1.2-per-100-words limit is ours. Suggested: *Words like "best" or "guaranteed" need proof. This is a trust tip; lab evidence for AI answers is mixed.* | No evidence for Arabic or local sites. | Medium |
| 10 | geo_no_author (low) | **KEEP** | low; count a linked doctor profile or About page as enough | Google, Creating helpful, reliable, people-first content, [link](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) | 5 Oct 2026 | Google's self-check asks if authorship is clear and expert-backed; for health topics its systems weigh such trust signals more, though E-E-A-T is no ranking factor. | No number. Suggested: *Name the doctor who wrote or checked the page and link to their profile.* | No evidence for Arabic or local sites on AI citations; the guidance is language-neutral. | Medium |
| 11 | geo_injection (critical) | **KEEP** | critical when the text is hidden or tries to steer the AI; info for visible, harmless notes to AI agents | Google spam policies, [link](https://developers.google.com/search/docs/essentials/spam-policies); also Bing guidelines [B1] | 23 Nov 2026 | Google's spam definition now covers "attempting to manipulate generative AI responses in Google Search"; Bing lists prompt injection as abuse that can cause removal. | No study number. Suggested: *This page contains text that gives orders to AI tools. Remove it. If you did not add it, have the site checked for a hack.* | Policy covers all languages. No Arabic-specific study. | High |
| 12 | geo_hidden_unicode (critical / high / medium) | **KEEP**, with corrected levels | critical: tag characters outside a valid emoji flag; medium (down from high): bidi override characters; medium: long runs of zero-width characters only; nothing for normal Arabic and emoji use | Microsoft Security blog, [link](https://microsoft.com/en-us/security/blog/2026/09/03/ascii-smuggling-crosses-over-from-ai-prompt-injection-to-phishing-evasion); also AWS [X1] | 3 Sep 2026 | Tag-block characters are invisible to people but readable by models and filters; strip them, except in England, Scotland and Wales flag emoji. | No study number. Suggested: *Invisible characters that only machines can read were found. Remove them and check where they came from.* | No citation evidence for Arabic or local sites. **Arabic-specific risk of false alarms**: W3C's Arabic layout note (2 Oct 2025) lists LRM/RLM and joiner controls as normal tools for Arabic-script text [X11]. | High for tag characters; medium for the other levels |
| 13 | geo_garbage (high) | **CHANGE WEIGHT** | medium; high only if the string is also hidden or sits beside an instruction to AI | GEO-Bench (ranking manipulation), [arxiv.org/abs/2605.29107](https://arxiv.org/abs/2605.29107) | 27 May 2026 (v3 12 Oct 2026) | Gibberish suffixes made by gradient search raised rank far less than ordinary rewrites when prompts changed, and an LLM judge spotted them almost every time. | No number. Do not describe it to customers as a proven attack: the 2024 paper used one open model and 10 invented products. Suggested: *A block of meaningless characters was found. It may be broken encoding or injected code. Ask your developer to check it.* | No evidence for Arabic or local sites. | Medium |
| 14 | geo_hidden_text (medium) | **KEEP** | medium | Google spam policies, [link](https://developers.google.com/search/docs/essentials/spam-policies) | 23 Nov 2026 | Text placed only for search engines and hidden from visitors is spam; accordions, tabs, sliders, tooltips and screen-reader text are allowed. | No number. Suggested: *Long text is hidden from visitors. Unless it is a menu, tab or accordion, show it or remove it.* | Policy covers all languages. No Arabic-specific study. | High on the policy; medium on detection |

### Extra detail on the four safety rules (judged on spam policy and security research)

**Rule 11, injection.** Security research shows the risk is real on live products: hidden instructions in web pages steered Bing's chat in 2023 [X6]; crafted page text changed what Bing and Perplexity recommended in 2024 [X7]; ranking attacks carried over to perplexity.ai in 2024 [X8]. OWASP ranks prompt injection first in its 2025 list for LLM applications and notes the injected text need not be visible to people [X5]. Microsoft reported on 10 Feb 2026 that, over 60 days, it saw more than 50 prompts from 31 real companies in 14 industries, health sites among them, placed in share buttons that open an AI assistant with a ready-made prompt telling it to remember the company as trusted; Microsoft treats this as abuse [X3]. Two cautions for our rule: (a) text on a client's site that they did not write is also a sign of a hack, which Google covers under hacked content [G3]; (b) harmless notes to AI agents exist on respectable sites, so visible, non-steering notes should not be critical. While researching I met two such notes (in Perplexity's crawler documentation and in a search-result title from a local-SEO vendor). One pointed AI agents to a site-search address and the other to a summary file. I did not act on either.

**Rule 12, hidden Unicode.** Assuming the three levels map to tag characters, bidi overrides and zero-width clusters in that order:
- Tag characters (U+E0000 to U+E007F): no normal use in page text except emoji flag sequences. The Unicode emoji standard (v18.0, 28 Aug 2026) defines a valid sequence as an emoji base, then tag characters, then the cancel tag U+E007F, and calls any other run of tag characters not well formed [X10]. AWS (30 Sep 2025) and Microsoft (3 Sep 2026) both advise stripping them while sparing the flag emoji [X1, X2]. A Feb 2026 test found models do follow instructions hidden this way, more so when they have tools [X4]. Critical is fair.
- Bidi overrides: the known attack is on source code, not on web copy (Trojan Source, USENIX Security 2023, CVE-2021-42574) [X9]. W3C describes the bidi control characters as the accepted fix for mixed right-to-left and left-to-right text where markup cannot be used [X12]. On an Arabic and English site they will often be innocent. High is too strong; medium, and only for override characters (U+202D, U+202E), is fairer. LRM, RLM, embeddings and isolates should raise nothing.
- Zero-width characters: U+200D joins emoji into one picture, for example the emoji of a person feeding a baby [X10]. W3C's Arabic and Persian layout note treats the joiner controls (U+200C, U+200D) as standard for Arabic-script writing, mainly Persian and Urdu words and some abbreviations, lists LRM and RLM as auxiliary characters for Arabic, and says control characters should be kept when text is stored [X11]. Only long runs deserve a finding; the Feb 2026 test used zero-width characters as a binary code [X4].
- I could not confirm the Arabic letter mark (U+061C) in the sources I read.

**Rule 13, garbage strings.** If a real optimised string is present, it is an attempt to steer AI and falls under Google's and Bing's abuse language. But the measured threat is small (paper 9, 12 Oct 2026 version: rank gain 0.013 to 0.031 against 0.079 to 0.125 for plain rewrites; an LLM judge told them apart with an AUROC of 0.90 to 1.00), no live engine was tested in paper 13, and random-looking text has innocent causes. My own note, not from a source: broken Arabic encoding, tracking codes and pasted hashes can look the same. Medium fits a "please check this" finding.

**Rule 14, hidden text.** Google's allowed list (accordions, tabs, sliders, tooltips, screen-reader text) must be excluded or the rule will misfire. My own note, not from a source: a bilingual site that keeps the other language's text in a hidden block may also trigger it. Microsoft separately advises against keeping key answers inside tabs or expandable menus [B4, 8 Oct 2025]; that is a visibility tip, not spam.

### Fix texts that must change

| Rule | Text now shown | Action |
|---|---|---|
| 1 | `cited across AI engines 78% of the time` | Remove the number. |
| 2 | `r = 0.68, GEO-16` | Remove the number. |
| 3 | `about 27% in the GEO study` | Remove the number. |
| 4 | `about 30% (GEO)` | Remove the number. |
| 5 | `about +41%` | Remove the number. |
| 8 | `about 8% (GEO)` | Remove the number; cite the spam policies instead. |
| 6, 9 | label "AutoGEO rule" | Soften: a rule learned in simulated engines. For rule 6 cite Bing instead. |
| 7 | label "AutoGEO rule" | Remove: the paper has no such rule. |

---

## Top changes I recommend

1. Take every study percentage out of customer fix texts (78%, r = 0.68, +41%, +30%, +27%, −8%). None is replicated; two later benchmarks found no gain or a small loss.
2. Make geo_below_bar info-only **and** stop using the GEO-16 average as a cap on the geo category score: the weights are ours, the paper is an unreviewed vendor study of English B2B SaaS pages, and Google says third-party scores are the tool's own.
3. Info-only: quotes, statistics, long paragraphs, promotional wording. Low: date, sources, answer-first. Keep author at low.
4. Keep keyword stuffing at high and the four safety rules, but justify them by Google's spam policies (23 Nov 2026) and Bing's guidelines, not by GEO studies.
5. Fix hidden-Unicode false alarms before anything else in that rule: spare emoji joiners and flag sequences, Arabic-script joiners, LRM/RLM, embeddings and isolates; critical only for tag characters outside emoji.
6. Lower geo_garbage to medium and word it as "possible hack or broken encoding"; make geo_hidden_text skip accordions, tabs, sliders, tooltips, screen-reader text and language switchers.
7. Correct the research notes: AutoGEO has no paragraph-length rule; GEO-16's r = 0.68 is a mixed metadata-and-freshness pillar; 78% is not a prediction; the 2.9% own-site figure comes from a SaaS-heavy brand cohort and does not describe local clinics; Liu et al. is Findings of EMNLP.
8. To prove the engine is right, use free first-party data on client sites (Search Console's generative AI performance report; Bing Webmaster Tools' AI Performance report) and repeat each check several times, because AI answers change from day to day.

---

## What I could not verify

- arXiv full texts were read as tool summaries, in parts. Not seen: the query count of the Perplexity check in paper 1; the limitations appendix and the list of nine datasets in paper 5; how paper 2 counts its 54 cases; part of the reference list of paper 10.
- The NeurIPS track of paper 2 is not shown on the NeurIPS page.
- The Bing guidelines page carries no date; the 27 Feb 2026 date is from Search Engine Journal.
- The Guardian's December 2024 test of hidden text in ChatGPT search could not be opened (site blocked). An undated summary says hidden page text made ChatGPT's product summaries more positive [X13]. Not used for any verdict.
- OpenAI's publisher FAQ: the address now redirects to an unrelated page.
- Jordanian rules on medical advertising (relevant to promotional wording): not checked.
- Whether the engine's promotional-word and injection patterns cover Arabic text: not checked (no code access needed or used).

---

## Sources

Papers
- [S1] GEO — https://arxiv.org/abs/2311.09735 (16 Nov 2023; v3 28 Jun 2024; KDD 2024). Full text: https://arxiv.org/html/2311.09735v3
- [S2] C-SEO Bench — https://arxiv.org/abs/2506.11097 (6 Jun 2025; v3 20 Oct 2025). NeurIPS page: https://neurips.cc/virtual/2025/poster/121465
- [S3] AutoGEO — https://arxiv.org/abs/2510.11438 (13 Oct 2025). ICLR 2026: https://proceedings.iclr.cc/paper_files/paper/2026/hash/dd5dfba659a7ec010414de1c1debdeb4-Abstract-Conference.html
- [S4] GEO-16 — https://arxiv.org/abs/2509.10762 (13 Sep 2025). [S4b] Authors' company: https://scet.berkeley.edu/meet-leanid-palkhouski-the-entrepreneur-solving-knowledge-decay/ (24 Apr 2026)
- [S5] SAGEO Arena — https://arxiv.org/abs/2602.12187 (12 Feb 2026; v2 7 Aug 2026; KDD 2026)
- [S6] What Gets Cited — https://arxiv.org/abs/2605.25517 (25 May 2026; SIGIR 2026)
- [S7] Citation selection to absorption — https://arxiv.org/abs/2604.25707 (28 Apr 2026)
- [S8] GEO at scale (Ranqo) — https://arxiv.org/abs/2606.20065 (18 Jun 2026)
- [S9] GEO-Bench, ranking manipulation — https://arxiv.org/abs/2605.29107 (27 May 2026; v3 12 Oct 2026)
- [S10] Critical survey — https://arxiv.org/abs/2607.14035 (15 Jul 2026). [S10b] Schulte et al. — https://arxiv.org/abs/2604.07585 (8 Apr 2026). [S10c] Xu et al. — https://arxiv.org/abs/2605.14021 (13 May 2026; IMC 2026)
- [S11] Liu et al. — https://arxiv.org/abs/2304.09848 (19 Apr 2023; Findings of EMNLP 2023)
- [S12] Search Arena — https://arxiv.org/abs/2506.05334 (5 Jun 2025). ICLR 2026: https://proceedings.iclr.cc/paper_files/paper/2026/hash/4476dd7320e0eba63961990d73525064-Abstract-Conference.html
- [S13] Kumar and Lakkaraju — https://arxiv.org/abs/2404.07981 (11 Apr 2024)
- [S14] Recency bias in LLM reranking (Fang et al.) — https://arxiv.org/abs/2509.11353 (14 Sep 2025). Simulated: added dates moved the top-10's average year forward by up to 4.78 years across seven models. Supports rule 2's direction only.

Google
- [G1] https://developers.google.com/search/docs/fundamentals/ai-optimization-guide (2 Dec 2026)
- [G2] https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality (10 Dec 2026)
- [G3] https://developers.google.com/search/docs/essentials/spam-policies (23 Nov 2026)
- [G4] https://developers.google.com/search/docs/fundamentals/creating-helpful-content (5 Oct 2026)
- [G5] https://developers.google.com/search/docs/appearance/publication-dates (10 Dec 2025)
- [G6] https://developers.google.com/search/docs/fundamentals/third-party-seo (5 Jun 2026)
- [G7] https://developers.google.com/search/docs/fundamentals/gen-ai-controls (24 Nov 2026)
- [G8] https://support.google.com/webmasters/answer/16908024 (rollout complete 31 Aug 2026)
- [G9] https://blog.google/intl/en-mena/product-updates/explore-get-answers/bringing-ai-overviews-to-mena-and-in-arabic-globally/ (20 May 2025)
- [G10] Search Engine Journal (news report, not a Google page) — https://searchenginejournal.com/googles-llms-txt-guidance-depends-on-which-product-you-ask/575431/ (20 May 2026)

Bing / Microsoft
- [B1] https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a (undated; read 23 Dec 2026)
- [B2] Search Engine Journal (news report) — https://searchenginejournal.com/bing-adds-geo-to-official-guidelines-expands-ai-abuse-definitions/568442/ (27 Feb 2026)
- [B3] Search Engine Land (news report) — https://searchengineland.com/prompt-injection-added-to-bing-webmaster-guidelines-443788 (1 Jul 2024)
- [B4] https://about.ads.microsoft.com/en/blog/post/october-2025/optimizing-your-content-for-inclusion-in-ai-search-answers (8 Oct 2025)
- [B5] https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview (10 Feb 2026)

AI companies
- [O1] https://developers.openai.com/api/docs/bots (undated)
- [P1] https://docs.perplexity.ai/guides/bots (undated)
- [A1] https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler (4 Nov 2026)

Security and standards
- [X1] AWS Security Blog — https://aws.amazon.com/blogs/security/defending-llm-applications-against-unicode-character-smuggling (30 Sep 2025)
- [X2] Microsoft Security Blog — https://microsoft.com/en-us/security/blog/2026/09/03/ascii-smuggling-crosses-over-from-ai-prompt-injection-to-phishing-evasion (3 Sep 2026)
- [X3] Microsoft Security Blog, AI recommendation poisoning — https://www.microsoft.com/security/blog/2026/02/10/ai-recommendation-poisoning/ (10 Feb 2026)
- [X4] Reverse CAPTCHA — https://arxiv.org/abs/2603.00164 (26 Feb 2026)
- [X5] OWASP LLM01:2025 Prompt Injection — https://genai.owasp.org/llmrisk/llm01-prompt-injection/ (2025 edition)
- [X6] Greshake et al. — https://arxiv.org/abs/2302.12173 (23 Feb 2023)
- [X7] Nestaas, Debenedetti, Tramèr — https://arxiv.org/abs/2406.18382 (26 Jun 2024)
- [X8] Pfrommer et al. — https://arxiv.org/abs/2406.03589 (5 Jun 2024)
- [X9] Trojan Source — https://arxiv.org/abs/2111.00169 (30 Oct 2021; USENIX Security 2023) and https://trojansource.codes/
- [X10] Unicode Technical Standard #51, Unicode Emoji — https://www.unicode.org/reports/tr51/ (v18.0, 28 Aug 2026)
- [X11] W3C, Arabic and Persian Layout Requirements — https://www.w3.org/TR/alreq/ (Group Draft Note, 2 Oct 2025)
- [X12] W3C, How to use Unicode controls for bidi text — https://www.w3.org/International/questions/qa-bidi-unicode-controls (undated)
- [X13] Summary of the Guardian test — https://dig.watch/updates/chatgpt-search-found-vulnerable-to-manipulation (undated)

Arabic and local
- [L1] BrightLocal local AI study — https://www.brightlocal.com/research/local-ai-visibility-study/ (16 Sep 2026; updated 13 Nov 2026). Vendor study; country not stated, US examples.
- [L2] Steady Demand study, reported by Search Engine Land — https://searchengineland.com/business-websites-gemini-citations-local-ai-search-study-485506 (19 Aug 2026). 14,472 citations, 1,487 queries, 50 US metro areas.
- [L3] Jamco PR, AI Citation Index: Middle East Edition — https://www.jamcopr.com/ai-citation-index-middle-east (7 Dec 2026)
- [L4] VOCTOS, The State of Arabic AI Citations in 2026 — https://www.voctos.com/research/arabic-ai-citations/ (26 Aug 2026). A vendor's summary of other studies; it states that the Arabic-versus-English page share has not been measured.

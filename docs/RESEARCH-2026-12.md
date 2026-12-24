# Research behind engine 2.1 (19 Dec 2026)

> Checked again on 23 Dec 2026 against the papers and the official pages: see `../research/RULES-EVIDENCE.md`. Corrections: the "78%" of GEO-16 is
> not a prediction and is not defined in the paper; its "r = 0.68" belongs to a combined metadata-and-freshness pillar; AutoGEO has no rule about
> the length of paragraphs; the "2.9%" of Ranqo comes from 102 mostly software and consumer brands, not local businesses. None of these numbers
> is shown to customers any more (engine 2.2).

Sources read for M7 (Content editor, GEO Lab, keyword data) and what each one changed in the engine.
Numbers are as reported by the authors; arXiv IDs are given so each claim can be checked.

## Surfer (docs.surferseo.com, surferseo.com/updates, 2026)
- Content Score 0 to 100 is shown as two halves since May 2026: SEO score and AI Search score.
- SEO score: keyword usage, topical coverage (NLP terms and entities, 50 points), structure (words, paragraphs, headings, images),
  exact keyword in the H1, partial keywords, keyword above the fold.
- AI Search score: Facts Coverage (information commonly found in AI answers) and Upfront Intent Alignment (the opening answers the main question).
- Surfer's own study: Content Score vs Google rank, Spearman ρ = 0.28 over about 1M SERP entries. Their advice: 10 to 20 points above
  the competitors, not 100.
- **Used:** the two-half score, upfront answer and facts coverage in the AI half, leave-one-out competitor scores with ρ shown.

## Generative engine optimisation (GEO)
- **GEO** (Aggarwal et al., KDD 2024, arXiv 2311.09735): GEO-bench, 10k queries, top-5 Google results given to the model, 9 methods.
  Quotation addition raised position-adjusted word count (pawc) from 19.3 to 27.2; statistics and sources also helped.
  **Used:** the GEO Lab design (fixed numbered sources) and its metrics (word share, pawc).
- **C-SEO Bench** (Puerto et al., 2025): about 1,900 queries, 16,360 documents, 6 domains. Only 3 of 54 method-domain combinations were
  significant, none in QA, and gains shrink as more sites adopt them. **Used:** the GEO Lab measures your own page instead of promising a method works.
- **AutoGEO** (Wu et al., arXiv 2510.11438): engine preference rules learned from data; +36% on average, conditional on retrieval.
- **GEO-16** (Kumar and Palkhouski, arXiv 2509.10762): 16 page-quality pillars; pages with G ≥ 0.70 and 12+ pillars were cited 78% of the time; freshness mattered (r = 0.68). (Already in the GEO check.)
- **SAGEO Arena** (Kim et al., 2026): 171,003 documents, 2,700 queries. Optimising the body only lowered top-20 presence 9%, top-10
  after reranking 16% and final citation 6%. Structure can help retrieval but not reranking or citation.
- **What Gets Cited** (Vishwakarma, Kumar, Jamidar, SIGIR 2026, arXiv 2605.25517): 252,000 trials, 6 models, 18 factors, mixed-effects
  logit. Topical relevance and list position dominate the first citation; an explicit price and a recent timestamp are strong;
  completeness and trust signals are secondary. **Used:** counterbalanced positions in the GEO Lab; price and visible date in the evidence part.
- **Citation selection to absorption** (Zhang, He, Yao, arXiv 2604.25707; dataset github.com/yaojingang/geo-citation-lab: 602 prompts,
  21,143 citations, 72 features, 18,151 pages). How much of a cited page the answer uses correlates with relevance (r = .43) and
  answer-citation similarity (r = .36). Numbers (+62%), definitions (+57%), comparisons (+55%) and how-to steps (+41%) raise absorption;
  Q&A format −6%. ChatGPT cites 6.9 sources per prompt, Google AI Overviews 12.1, Perplexity 16.4. **Used:** numbers per 150 words,
  answer-first definition, fact topics.
- **GEO at scale** (Ranqo, arXiv 2606.20065): 102,025 responses, 149,912 citations, 5 engines; only 2.9% of citations point to the
  brand's own site. Lists where each engine exposes citations.
- **GEO-Bench manipulation** (arXiv 2605.29107): attacks on generative engines and stealth metrics. (Keeps the GEO check's manipulation-risk detector.)
- **Critical survey 2023 to 2026** (arXiv 2607.14035): pipeline activation → crawl → retrieval → rerank → generation → absorption → click.
  Asks studies to state the estimand, repeat runs (daily source overlap only 0.34 to 0.42; start with 7 to 8 repetitions), count runs
  without search, counterbalance context order, separate the generator from any judge, and report intervals. AI Overviews show on
  13.7% of queries overall and 64.7% of question-form queries. **Used:** every one of these in the GEO Lab.
- Liu et al. (EMNLP 2023): only 51.5% of generated sentences are fully supported and 74.5% of citations support their claim.
- Search Arena (ICLR 2026, arXiv 2506.05334): 24,069 conversations, 12,652 votes, 71 languages; users prefer answers with more
  citations, even irrelevant ones.
- Query fan-out: Google AI Mode and AI Overviews run parallel sub-queries (reformulations, related, implicit, comparative, entity
  expansions, personalised); Seer measured about 10.7 sub-queries per Gemini prompt. **Used:** the fan-out check.

## Data sources (free, Dec 2026)
- **Google Custom Search JSON API:** closed to new customers since 20 Jan 2026, shuts down 1 Jan 2027. Not used.
- **Brave Search API:** free plan removed Feb 2026 ($5 monthly credit, card required). Not used.
- **Bing Search API:** retired Aug 2025.
- **Serper** (Google results): 2,500 free searches, no card. Optional key: Google top 10, People also ask, related searches, SERP features.
- **Open PageRank** (Keywords Everywhere): free, 30,000 domains a month; bulk POST, Bearer key; 0 to 10 from the Common Crawl link graph.
- **Wikimedia Analytics API:** CC0, no key, descriptive User-Agent required; per-article monthly views and top articles per country (JO).
- **Common Crawl web graph:** host and domain ranks (harmonic centrality, PageRank) each quarter; the host file is about 5 GiB, so the app uses Open PageRank instead.
- **Anthropic API** (platform.claude.com, Dec 2026): Haiku 5.5 $0.10 / $0.50 per million tokens (prompts up to 100k tokens),
  Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20, Fable 5.2 $8 / $40; Haiku 4.5 (legacy) $1 / $5. Claude 5 models take no temperature,
  think unless thinking is disabled, and count about 30% more tokens for the same text.

## Datasets for later calibration
GEO-bench (10k queries), C-SEO Bench, geo-citation-lab, Search Arena 24k, MIRACL (Arabic BM25 nDCG@10 about 0.64 on its nano split),
mMARCO (Arabic MS MARCO), MS MARCO Web Search, ORCAS click logs, TyDi QA and ARCD (Arabic QA). None ship with the app; they are
candidates for checking the term model, the fan-out matcher and the GEO Lab against public data.

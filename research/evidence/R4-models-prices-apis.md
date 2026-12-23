# R4 — AI models, prices and free data sources

Checked on 2026-12-23 by the Researcher. Research only: no code was changed, no account was created and no API was called. All prices are in US dollars. "Not verified" means I could not open or confirm it on an official page. Nothing here was tested with a live call, so run one test call per engine before trusting the request formats.

## The five things to know first

1. **Three of the four tracker defaults need a change now.**
   - Gemini: `gemini-2.5-flash` reached its shutdown date on 1 Dec 2026. Google now sends those calls to `gemini-3.5-flash-lite`, so the tracker is already measuring a different model than its settings say.
   - Perplexity: `sonar` on `/chat/completions` lost support on 27 Sep 2026. Calls still get answers, but Perplexity converts them into calls to its new Agent API behind the scenes.
   - OpenAI: `gpt-4.1-mini` will be switched off on 14 Jan 2027, 22 days from today.
   - Anthropic: `claude-haiku-4-5` still works and has no end date yet.
2. **Suggested new defaults (cheapest valid):** `gpt-6-luna`, `gemini-3.5-flash-lite`, Perplexity Agent API with `effort: "fast"`, `claude-haiku-5-5`.
3. **Cost of one full run** (70 calls on each of the 4 engines): about **$1.70 to $5.45** with the cheapest models, and about **$3.57 to $15.61** with the "closest to consumers" models. On OpenAI and Anthropic most of the bill is the search fee, not the tokens.
4. **The Search Console code comment is right**, with three small corrections (Part 2, item 4).
5. **Every free source covers the planned volume at $0.** Watch three things: Google Search grounding on current Gemini models needs the paid tier; the free Open PageRank key is locked to one IP address; Google Places needs a billing account even when the bill is $0.

## Part 1 — Table 1

(i) = cheapest valid model. (ii) = model closest to consumers. Token prices are per 1 million tokens. One run = 10 questions × 7 runs = 70 calls.

| Engine | Model in the app | Status today (23 Dec 2026) | Cheapest valid model | Model closest to consumers | Request-format changes needed | Prices today | Cost per call, low–high | Cost for 70 calls, low–high |
|---|---|---|---|---|---|---|---|---|
| OpenAI | `gpt-4.1-mini` | **Deprecated.** Notice 14 Oct 2026, shutdown 14 Jan 2027. OpenAI names `gpt-6-luna` as the replacement. [Deprecations page](https://developers.openai.com/api/docs/deprecations) | `gpt-6-luna` | `gpt-6-luna` (the default for ChatGPT Free and Go). For ChatGPT Plus: `chat-latest`. Judgement. | Model name only. `web_search` is still the right tool type. | `gpt-6-luna`: $0.10 in, $0.50 out. `chat-latest`: $5 in, $30 out. Web search: $10 per 1,000 calls, plus result tokens at the input price. No free tier for this model. | (i) $0.010–$0.033. (ii) the same, or $0.035–$0.195 with `chat-latest` | (i) $0.73–$2.32. (ii) the same, or $2.46–$13.66 with `chat-latest` |
| Google Gemini | `gemini-2.5-flash` | **Deprecated and past its shutdown date (1 Dec 2026).** Calls are routed to `gemini-3.5-flash-lite`. [Deprecations page](https://aistudio.google.com/docs/deprecations) | `gemini-3.5-flash-lite` (or the legacy `gemini-2.5-flash-lite`, see notes) | `gemini-4-hydrogen`, the model every AI Mode user gets. AI Mode and AI Overviews themselves are not on the API. Judgement. | Model name only. `google_search` is unchanged on `generateContent`. Grounding now needs the paid tier. | 3.5 Flash-Lite: $0.30 in, $2.50 out. Hydrogen: $1.50 in, $7.50 out. Search grounding on the paid tier: first 5,000 searches a month free, then $14 per 1,000. Free tier: no grounding on Gemini 3 and newer. | (i) $0.0013–$0.0053. (ii) $0.0038–$0.0188. Worst case if the free searches are used up: $0.047 and $0.061 | (i) $0.09–$0.37. (ii) $0.27–$1.32. Worst case: $3.31 and $4.26 |
| Perplexity | `sonar` on `/chat/completions` | **Support ended 27 Sep 2026.** Calls are converted into Agent API calls. No switch-off date is published. [API page](https://docs.perplexity.ai/api-reference/chat-completions-post). Perplexity has no deprecations page; its [changelog](https://docs.perplexity.ai/docs/resources/changelog.md) is the closest. | Agent API with `effort: "fast"` | Agent API with `model: "perplexity/sonar"` and the `web_search` tool. Judgement: Perplexity does not name its consumer model. | New endpoint and a new body (see notes). | `fast`: GPT-6 Luna at $0.10 in, $0.50 out, plus $1.00 per 1,000 searches. `perplexity/sonar`: $0.25 in, $2.50 out, plus $1.00 to $2.50 per 1,000 searches. No free tier. | (i) $0.0015–$0.0035. (ii) $0.0028–$0.0160 | (i) $0.10–$0.25. (ii) $0.19–$1.12 |
| Anthropic | `claude-haiku-4-5` | **Still active**, marked legacy. No retirement date announced. [Deprecations page](https://platform.claude.com/docs/en/about-claude/model-deprecations) | `claude-haiku-5-5` | `claude-sonnet-5-6`, the default on Claude's free plan since 21 Dec 2026 | None while the app stays on Haiku 4.5. On Claude 5 models: never send `temperature`, raise `max_tokens`, pick text blocks by type. `web_search_20250305` is still valid. | Haiku 5.5: $0.10 in, $0.50 out. Sonnet 5.6: $2 in, $10 out. Haiku 4.5: $1 in, $5 out. Web search: $10 per 1,000 searches, and results are billed as input tokens. No free tier. | (i) $0.011–$0.036. (ii) $0.034–$0.155 | (i) $0.77–$2.52. (ii) $2.38–$10.85 |

For comparison, the models in the app today cost about $0.98–$2.83 per 70 calls on `gpt-4.1-mini` and $1.30–$4.97 on `claude-haiku-4-5`, so the new cheap models are not more expensive.

One caution that applies to all four: an API answer is not the consumer product. ChatGPT, the Gemini app, AI Mode, Perplexity and Claude add their own instructions, location and search set-up. "Closest" always means closest model, not the same answer.

### OpenAI — notes

- **a) Status.** OpenAI lists `gpt-4.1-mini` and `gpt-4.1-mini-2025-04-14` under upcoming deprecations: notice 14 Oct 2026, shutdown 14 Jan 2027, replacement `gpt-6-luna`. The current line-up is GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra and GPT-6 Luna. Sources: [deprecations](https://developers.openai.com/api/docs/deprecations), [models](https://developers.openai.com/api/docs/models).
- **b) Consumers.** OpenAI's help centre says ChatGPT Free and Go use GPT-6 Luna by default, and Plus starts on a setting called Instant ([help article](https://help.openai.com/en/articles/11909943)). On the API, `chat-latest` is an alias that follows the Instant model used in ChatGPT; OpenAI updates what it points to without notice, which makes month-to-month comparisons less steady ([model page](https://developers.openai.com/api/docs/models/chat-latest)). Treating API `gpt-6-luna` as "what free ChatGPT users get" is a judgement: same model name, different product around it.
- **c) Cheapest and format.** `gpt-6-luna` is the cheapest listed model and supports web search on the Responses API ([model page](https://developers.openai.com/api/docs/models/gpt-6-luna)). The app's body stays valid: `{ model: "gpt-6-luna", input, tools: [{ type: "web_search" }] }`. The tool name did not change: `web_search` is the current name and `web_search_preview` is the old one kept for legacy code ([web search guide](https://developers.openai.com/api/docs/guides/tools-web-search)). Useful options from the same guide:
  - `tool_choice: "required"` makes the model search every time (with the default it may answer without searching).
  - `max_tool_calls` caps the number of searches, and so the cost.
  - `user_location: { type: "approximate", country: "JO", city: "Amman" }` on the tool localises results.
  - `include: ["web_search_call.action.sources"]` returns every page the model read.
  - GPT-6 Luna reasons by default (effort `medium`); `reasoning.effort` can be set lower, down to `none`. OpenAI bills reasoning tokens as output tokens ([reasoning guide](https://developers.openai.com/api/docs/guides/reasoning)).
  - Whether GPT-6 models reject `temperature`: not verified (the model pages do not mention it; the app does not send it).
- **d) Prices.** `gpt-6-luna` $0.10 input, $0.01 cached input, $0.50 output for prompts up to 272,000 tokens. `chat-latest` $5 input, $30 output. Web search costs $10 per 1,000 calls plus the result tokens billed at the model's input price. For the old `gpt-4.1-mini` ($0.40 in, $1.60 out) each search is billed as a fixed block of 8,000 input tokens. Source: [pricing](https://developers.openai.com/api/docs/pricing). Free tier: the `gpt-6-luna` page lists the free tier as not supported; the first paid tier needs $5 of credit bought in total ([rate limits guide](https://developers.openai.com/api/docs/guides/rate-limits)).

### Google Gemini — notes

- **a) Status.** Google's deprecations table gives `gemini-2.5-flash` a shutdown date of 1 Dec 2026 and says the endpoint routes its requests to `gemini-3.5-flash-lite` from that day. `gemini-2.5-pro` is treated the same way (routed to `gemini-3.8-flash`). `gemini-2.5-flash-lite` is not deprecated, but only projects that used a 2.5 model before can call it. Sources: [deprecations](https://aistudio.google.com/docs/deprecations), [models](https://aistudio.google.com/docs/models). The current Gemini API docs are at aistudio.google.com/docs (a model page on ai.google.dev redirected me there); the copies of ai.google.dev pages I could read were from early November and are out of date.
- **b) Consumers.**
  - AI Mode: Google's help page lists Gemini Hydrogen as the model open to all AI Mode users; Helium, Neon and Carbon are for paying subscribers ([AI Mode help](https://support.google.com/websearch/answer/16011537)). Google announced Hydrogen in Search for all users on 12 Nov 2026 ([Google blog](https://blog.google/products-and-platforms/products/search/gemini-4-hydrogen-search-upgrade/)); Search Engine Journal reports it became the AI Mode default that day ([SEJ](https://www.searchenginejournal.com/google-gemini-4-hydrogen-default-ai-mode/597096/)). On the API the same model is `gemini-4-hydrogen`.
  - Gemini app: people without a paid plan get "Auto", which sends most prompts to Flash-Lite and harder ones to Flash or Pro ([Gemini app help](https://support.google.com/gemini/answer/17004136)). Google does not name the version, so `gemini-3.5-flash-lite` as the match is a judgement.
  - AI Overviews: I found no official page naming its model. The same SEJ article says Gemini 3 has been the default since January 2026 and that Hydrogen answers the hardest questions (press report, not verified on a Google page).
  - Neither AI Mode nor AI Overviews can be called through the API. A Gemini call with Google Search grounding is only a stand-in.
- **c) Cheapest and format.**
  - `gemini-3.5-flash-lite` is the cheapest current model that the live grounding page lists as supported. `gemini-3.1-flash-lite` is a little cheaper ($0.25 in, $1.50 out) but retires no earlier than 7 May 2027 and is missing from the live list of grounding models (an older model page said it was supported), so: not verified, skip it.
  - Zero-cost option: `gemini-2.5-flash-lite` ($0.10 in, $0.40 out) still includes search grounding on the free tier, up to 500 requests a day. It only works if the owner's project used a 2.5 model before (likely, since the app called `gemini-2.5-flash`; not verified), and it is a legacy model.
  - The request format is still valid. `generateContent` is now called the legacy API but stays fully supported with no end date ([Google blog, 22 Jun 2026](https://blog.google/innovation-and-ai/technology/developers-tools/interactions-api-general-availability)), and its tool list still has `googleSearch` ([API reference](https://ai.google.dev/api/generate-content)). Only the model name in the URL changes: `.../v1beta/models/gemini-3.5-flash-lite:generateContent` with `tools: [{ google_search: {} }]`.
  - New Google examples use the Interactions API instead: `POST .../v1beta/interactions` with `{ model, input, tools: [{ "type": "google_search" }] }` ([grounding page](https://aistudio.google.com/docs/google-search)). Moving is optional.
  - Trap: on the free tier, Google Search grounding is not available for Gemini 3 and newer models. Since 1 Dec 2026 the app's calls land on `gemini-3.5-flash-lite`, so if the owner's key is a free-tier key the answers may now come back without search, or fail. Not verified which; check the logs since 1 December.
- **d) Prices.** Standard paid prices ([pricing](https://aistudio.google.com/docs/pricing)): 3.5 Flash-Lite $0.30 in, $2.50 out; Hydrogen $1.50 in, $7.50 out; 2.5 Flash-Lite $0.10 in, $0.40 out. The output price covers thinking tokens too (stated on the Hydrogen and 2.5 Flash-Lite model pages). Avoid 3.8 Flash and 3.6 Flash: both go from $0.75/$3.75 to $1.50/$7.50 on 1 Jan 2027.
  - Search grounding, Gemini 3 and newer: paid tier only; the first 5,000 search requests each month are free (shared across those models), then $14 per 1,000; a default cap of 1,500 a day per project. Google bills each search query the model runs, so one call can count as several; the response lists them in `groundingMetadata.webSearchQueries`.
  - Search grounding, 2.5 Flash-Lite: free tier 500 requests a day; paid tier 1,500 a day free, then $35 per 1,000 grounded prompts.
  - Free tier: tokens are free on 3.5 Flash-Lite, Hydrogen and 2.5 Flash-Lite; the request limits are shown inside AI Studio, not in the docs. Getting to paid Tier 1 means setting up billing and a first prepayment, usually $5 ([rate limits](https://aistudio.google.com/docs/rate-limits)).

### Perplexity — notes

- **a) Status.** Perplexity's API page states that Sonar Chat Completions support ended on 27 Sep 2026. Normal and streaming calls keep working because Perplexity converts them into Agent API calls, model by model. Async Sonar calls no longer work. No date is given for switching the old endpoint off, and the page does not say how converted calls are billed or what shape the answer has (not verified). Sources: [API page](https://docs.perplexity.ai/api-reference/chat-completions-post), [migration overview](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/overview).
- **b) Consumers.** The help centre only says the default model is tuned for quick searches and does not name it ([help article](https://www.perplexity.ai/help-center/en/articles/10354930-what-is-perplexity-s-default-language-model-and-how-does-it-compare-to-pro-options.md)). Two fair stand-ins: `perplexity/sonar` with `web_search` (Perplexity's own search model, still in the Agent API price list), or `effort: "fast"` (the setting Perplexity maps old `sonar` calls to). Both are judgements.
- **c) Cheapest and format.** The cheapest route is the Agent API with `effort: "fast"`: GPT-6 Luna, one Fast Search, one step ([effort levels](https://docs.perplexity.ai/docs/agent-api/effort-levels.md)). What changes in the request ([how-to](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/how-to.md), [API reference](https://docs.perplexity.ai/api-reference/agent-post.md)):
  - URL: `POST https://api.perplexity.ai/v1/agent` (same Bearer key).
  - Body: `{ "effort": "fast", "input": "<question>" }`. `input` replaces `messages`; `effort` replaces `model`; `max_tokens` becomes `max_output_tokens`.
  - To keep the Sonar model: `{ "model": "perplexity/sonar", "input": "<question>", "tools": [{ "type": "web_search" }] }`. Sending plain `"sonar"` to the Agent API returns a 400 error.
  - Jordan: add `"user_location": { "country": "JO", "city": "Amman" }` inside the `web_search` tool ([web search tool](https://docs.perplexity.ai/docs/agent-api/tools/web-search.md)).
  - Reading the answer: text is in `output` items of type `message`; sources are in an `output` item of type `search_results`; `usage.cost.total_cost` gives the real cost of each call.
- **d) Prices.** GPT-6 Luna on Perplexity: $0.10 in, $0.50 out. `perplexity/sonar`: $0.25 in, $2.50 out ([models](https://docs.perplexity.ai/docs/agent-api/models)). `web_search`: $2.50 per 1,000 standard searches or $1.00 per 1,000 Fast Searches; the priority tier doubles token prices ([pricing](https://docs.perplexity.ai/docs/getting-started/pricing.md)). Perplexity's own benchmark page reports about $0.0014–$0.0018 per request for `fast` and $0.0059–$0.0070 for old Sonar, which fits my estimate ([benchmarks](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/benchmarks.md)).
  - Free tier: none. A November 2026 changelog entry says the one-time sign-up credit some new accounts get (it expires after 60 days) does not unlock the Agent API; bought credits are needed. The minimum purchase is not stated (not verified). Auto top-up, if switched on, refills when the balance drops under $2 ([billing help](https://www.perplexity.ai/help-center/en/articles/10354847-api-payment-and-billing.md)). New accounts (Tier 0) get 1 Agent API request per second ([tiers](https://docs.perplexity.ai/docs/admin/rate-limits-usage-tiers.md)).

### Anthropic — notes

- **a) Status.** `claude-haiku-4-5-20251001` is listed as active, with retirement "not sooner than" 15 Oct 2026. That date has passed and no retirement has been announced. Its model page calls it legacy and points to Haiku 5.5. In the last two retirements Anthropic gave about 60 days' notice (Sonnet 4.5: 30 Sep to 30 Nov 2026; Opus 4.5: 23 Nov 2026 to 22 Jan 2027). Sources: [deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations), [Haiku 4.5 page](https://platform.claude.com/docs/en/models/haiku-4-5/overview).
- **b) Consumers.** Anthropic's launch post of 21 Dec 2026 says Sonnet 5.6 is the default on the free plan; it does not name a default for paid plans ([announcement](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)). API ID: `claude-sonnet-5-6`.
- **c) Cheapest and format.** `claude-haiku-5-5` (released 7 Oct 2026) is the cheapest current model and is on the web search tool's supported list ([models](https://platform.claude.com/docs/en/about-claude/models/overview), [web search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)).
  - Tool type: `web_search_20250305` is still valid on every model. Two newer versions exist: `web_search_20260209` (the model filters results with code before reading them, which saves tokens) and `web_search_20260318`. Staying on `20250305` is the simplest. Whether Haiku 5.5 accepts the newer versions without the extra `allowed_callers: ["direct"]` setting: not verified.
  - Temperature: yes, Claude 5 models refuse it. Haiku 5.5 returns a 400 error for `temperature`, `top_p` or `top_k`. Sonnet 5.6 does too (on the older API version only when the value differs from the default; on version `2026-10-21` always). The app's request does not send them, so nothing breaks; just never add them. Sources: [release notes](https://platform.claude.com/docs/en/release-notes/overview), [Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide), [Sonnet 5.6 migration guide](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide).
  - Thinking: Claude 5 models think by default, and thinking counts toward `max_tokens`. With `max_tokens: 1200` an answer can be cut short or come back empty. Raise it (my suggestion: about 4,000), or lower thinking with `output_config: { effort: "low" }`. Haiku 5.5 also accepts `thinking: { type: "disabled" }`; Sonnet 5.6 does not ([turn off thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/turn-off)).
  - Parsing: a reply can start with thinking blocks, so pick blocks where `type` is `text` instead of taking the first block.
  - The same text counts as about 30% more tokens on Claude 5 models than on Haiku 4.5.
  - Header: `anthropic-version: 2023-06-01` is still in the version list; the newest is `2026-10-21` ([API versions](https://platform.claude.com/docs/en/api/versioning)).
  - `user_location` on the tool can localise results; whether country code `JO` is accepted is not verified.
- **d) Prices.** Haiku 5.5: $0.10 in, $0.50 out for prompts up to 100,000 tokens (5 times more above that; our prompts are far below). Sonnet 5.6: $2 in, $10 out. Haiku 4.5: $1 in, $5 out. Web search: $10 per 1,000 searches plus tokens; results count as input tokens; a failed search is not billed. No free tier and no free credits; the smallest credit purchase is $5. Source: [pricing](https://platform.claude.com/docs/en/about-claude/pricing). The reply reports the number of searches in `usage.server_tool_use.web_search_requests`.

## Part 1 — the arithmetic

**Assumptions (mine, not from any vendor).** Question = 30 tokens. Visible answer = 500 tokens. The engines do not publish how many search-result tokens they bill, so I use a low and a high case:

| | Low case | High case |
|---|---|---|
| Searches per call | 1 | 3 (Perplexity `fast`: always 1) |
| OpenAI: input tokens billed | 30 + 2,000 of results | 30 + 3 × 8,000 of results (8,000 is the fixed block OpenAI bills on its mini models) |
| Gemini: input tokens billed | 30 (results not billed) | 30 + 5,000 |
| Perplexity: input tokens billed | 30 + 2,000 | `fast`: 30 + 10,000 at double (priority) token prices. `sonar`: 30 + 24,000 |
| Anthropic: input tokens billed | 8,000 (Anthropic's own example shows about 6,000 for one search; the new tokeniser adds about 30%) | 50,000 (with 3 searches the model re-reads earlier results) |
| Output tokens billed | 500 (Sonnet 5.6: 800) | 500 answer + thinking: 1,500 (OpenAI, Gemini), 2,000 (Haiku 5.5), 2,500 (Sonnet 5.6), 1,000 (`sonar`), 500 (`fast`) |
| Gemini search fee | $0 (inside the 5,000 free searches a month) | $0; worst case 3 × $0.014 |

Formula: (input tokens × input price ÷ 1,000,000) + (output tokens × output price ÷ 1,000,000) + (searches × fee per search). Then × 70.

| Model | Case | Input | Output | Search fee | One call | 70 calls |
|---|---|---|---|---|---|---|
| OpenAI `gpt-6-luna` | low | 2,030 × $0.10/M = $0.000203 | 500 × $0.50/M = $0.00025 | 1 × $0.01 | $0.01045 | $0.73 |
| | high | 24,030 × $0.10/M = $0.002403 | 1,500 × $0.50/M = $0.00075 | 3 × $0.01 | $0.03315 | $2.32 |
| OpenAI `chat-latest` | low | 2,030 × $5/M = $0.01015 | 500 × $30/M = $0.015 | 1 × $0.01 | $0.03515 | $2.46 |
| | high | 24,030 × $5/M = $0.12015 | 1,500 × $30/M = $0.045 | 3 × $0.01 | $0.19515 | $13.66 |
| OpenAI `gpt-4.1-mini` (today) | low | 8,030 × $0.40/M = $0.003212 | 500 × $1.60/M = $0.0008 | 1 × $0.01 | $0.01401 | $0.98 |
| | high | 24,030 × $0.40/M = $0.009612 | 500 × $1.60/M = $0.0008 | 3 × $0.01 | $0.04041 | $2.83 |
| Gemini `gemini-3.5-flash-lite` | low | 30 × $0.30/M = $0.000009 | 500 × $2.50/M = $0.00125 | $0 | $0.00126 | $0.09 |
| | high | 5,030 × $0.30/M = $0.001509 | 1,500 × $2.50/M = $0.00375 | $0 | $0.00526 | $0.37 |
| | worst | same as high | same as high | 3 × $0.014 | $0.04726 | $3.31 |
| Gemini `gemini-4-hydrogen` | low | 30 × $1.50/M = $0.000045 | 500 × $7.50/M = $0.00375 | $0 | $0.00379 | $0.27 |
| | high | 5,030 × $1.50/M = $0.007545 | 1,500 × $7.50/M = $0.01125 | $0 | $0.01879 | $1.32 |
| | worst | same as high | same as high | 3 × $0.014 | $0.06080 | $4.26 |
| Gemini `gemini-2.5-flash-lite` | free tier | free | free | free (500 a day) | $0 | $0 |
| | paid, high | 5,030 × $0.10/M = $0.000503 | 1,500 × $0.40/M = $0.0006 | $0 (1,500 a day free) | $0.00110 | $0.08 |
| Perplexity `effort: "fast"` | low | 2,030 × $0.10/M = $0.000203 | 500 × $0.50/M = $0.00025 | 1 × $0.001 | $0.00145 | $0.10 |
| | high | 10,030 × $0.20/M = $0.002006 | 500 × $1.00/M = $0.0005 | 1 × $0.001 | $0.00351 | $0.25 |
| Perplexity `perplexity/sonar` | low | 2,030 × $0.25/M = $0.000508 | 500 × $2.50/M = $0.00125 | 1 × $0.001 | $0.00276 | $0.19 |
| | high | 24,030 × $0.25/M = $0.006008 | 1,000 × $2.50/M = $0.0025 | 3 × $0.0025 | $0.01601 | $1.12 |
| Anthropic `claude-haiku-5-5` | low | 8,000 × $0.10/M = $0.0008 | 500 × $0.50/M = $0.00025 | 1 × $0.01 | $0.01105 | $0.77 |
| | high | 50,000 × $0.10/M = $0.005 | 2,000 × $0.50/M = $0.001 | 3 × $0.01 | $0.03600 | $2.52 |
| Anthropic `claude-sonnet-5-6` | low | 8,000 × $2/M = $0.016 | 800 × $10/M = $0.008 | 1 × $0.01 | $0.03400 | $2.38 |
| | high | 50,000 × $2/M = $0.10 | 2,500 × $10/M = $0.025 | 3 × $0.01 | $0.15500 | $10.85 |
| Anthropic `claude-haiku-4-5` (today) | low | 6,000 × $1/M = $0.006 | 500 × $5/M = $0.0025 | 1 × $0.01 | $0.01850 | $1.30 |
| | high | 38,000 × $1/M = $0.038 | 600 × $5/M = $0.003 | 3 × $0.01 | $0.07100 | $4.97 |

**Totals for one run on all four engines (4 × 70 = 280 calls).**

- Cheapest set (OpenAI + Gemini + Perplexity + Anthropic): low $0.732 + $0.088 + $0.102 + $0.774 = **$1.70**. High $2.321 + $0.368 + $0.245 + $2.520 = **$5.45**. If Google's free monthly searches were used up: $2.321 + $3.308 + $0.245 + $2.520 = $8.39.
- Closest-to-consumers set (`gpt-6-luna`, `gemini-4-hydrogen`, `perplexity/sonar`, `claude-sonnet-5-6`): low $0.732 + $0.266 + $0.193 + $2.380 = **$3.57**. High $2.321 + $1.316 + $1.121 + $10.850 = **$15.61**.
- Same set with `chat-latest` in place of `gpt-6-luna`: low $2.461 + $0.266 + $0.193 + $2.380 = $5.30. High $13.661 + $1.316 + $1.121 + $10.850 = $26.95.

**What moves the bill.** The number of searches per call. OpenAI and Anthropic charge $0.01 per search, which is far more than the tokens of a cheap model. Capping searches (`max_tool_calls` on OpenAI; `max_uses` on Anthropic, now 3) holds the cost near the low case. Google's 5,000 free searches a month cover about 23 full runs at 3 searches per call (70 × 3 = 210 searches per run). After the first run, replace my assumptions with the real usage numbers each API returns.

## Part 1 — sources and dates

"Page date" is the date printed on the page. "Read" is the date of the copy I read (the fetch tool sometimes serves a stored copy). All were checked on 2026-12-23.

| Engine | Page | Page date | Read |
|---|---|---|---|
| OpenAI | [Deprecations](https://developers.openai.com/api/docs/deprecations) | Not shown (newest notice in the list: 1 Dec 2026) | 2026-12-23 |
| OpenAI | [Models](https://developers.openai.com/api/docs/models), [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna) | Not shown | 2026-12-22 and 2026-12-23 |
| OpenAI | [Pricing](https://developers.openai.com/api/docs/pricing) | Not shown | 2026-12-23 |
| OpenAI | [Web search guide](https://developers.openai.com/api/docs/guides/tools-web-search), [reasoning guide](https://developers.openai.com/api/docs/guides/reasoning) | Not shown | 2026-12-22 and 2026-12-21 |
| OpenAI | [chat-latest](https://developers.openai.com/api/docs/models/chat-latest), [gpt-4.1-mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini), [rate limits](https://developers.openai.com/api/docs/guides/rate-limits) | Not shown | 2026-12-10, 2026-12-19, 2026-12-19 |
| OpenAI | [Help: choosing a model in ChatGPT](https://help.openai.com/en/articles/11909943) | "Updated 6 hours ago" only | Copy date unknown |
| Google | [Deprecations](https://aistudio.google.com/docs/deprecations), [models](https://aistudio.google.com/docs/models), [pricing](https://aistudio.google.com/docs/pricing), [grounding](https://aistudio.google.com/docs/google-search) | Not shown | 2026-12-23 |
| Google | [Hydrogen model page](https://aistudio.google.com/docs/models/gemini-4-hydrogen), [2.5 Flash-Lite model page](https://aistudio.google.com/docs/models/gemini-2.5-flash-lite) | "Latest update November 2026" on Hydrogen; not shown on the other | 2026-12-23 |
| Google | [Rate limits and tiers](https://aistudio.google.com/docs/rate-limits) | Not shown | Copy date unknown |
| Google | [generateContent reference](https://ai.google.dev/api/generate-content) | Not shown | 2026-11-02 |
| Google | [Interactions API blog post](https://blog.google/innovation-and-ai/technology/developers-tools/interactions-api-general-availability) | 22 Jun 2026 | 2026-12-22 |
| Google | [AI Mode help](https://support.google.com/websearch/answer/16011537), [Gemini app help](https://support.google.com/gemini/answer/17004136) | Not shown | 2026-12-21 |
| Google | [Hydrogen in Search blog post](https://blog.google/products-and-platforms/products/search/gemini-4-hydrogen-search-upgrade/) | 12 Nov 2026 | 2026-12-23 |
| Perplexity | [Chat completions API page](https://docs.perplexity.ai/api-reference/chat-completions-post) | Not shown | 2026-12-23 |
| Perplexity | [Changelog](https://docs.perplexity.ai/docs/resources/changelog.md) | Newest entry 22 Dec 2026 | 2026-12-23 |
| Perplexity | [Models](https://docs.perplexity.ai/docs/agent-api/models), [pricing](https://docs.perplexity.ai/docs/getting-started/pricing.md), [effort levels](https://docs.perplexity.ai/docs/agent-api/effort-levels.md), [tiers](https://docs.perplexity.ai/docs/admin/rate-limits-usage-tiers.md) | Not shown | 2026-12-23 |
| Perplexity | [Migration overview](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/overview), [how-to](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/how-to.md), [API reference](https://docs.perplexity.ai/api-reference/agent-post.md), [web search tool](https://docs.perplexity.ai/docs/agent-api/tools/web-search.md) | Not shown | 2026-10-26 to 2026-10-28 |
| Perplexity | [Benchmarks](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/benchmarks.md) | Not shown | Copy date unknown |
| Perplexity | Help centre: [default model](https://www.perplexity.ai/help-center/en/articles/10354930-what-is-perplexity-s-default-language-model-and-how-does-it-compare-to-pro-options.md), [billing](https://www.perplexity.ai/help-center/en/articles/10354847-api-payment-and-billing.md) | Not shown | 2026-10-25 and 2026-10-09 |
| Anthropic | [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [web search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool), [API versions](https://platform.claude.com/docs/en/api/versioning) | Not shown | 2026-12-23 |
| Anthropic | [Deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations) | Newest entry 23 Nov 2026 | 2026-12-23 |
| Anthropic | [Release notes](https://platform.claude.com/docs/en/release-notes/overview) | Newest entry 22 Dec 2026 | 2026-12-23 |
| Anthropic | [Haiku 5.5 page](https://platform.claude.com/docs/en/models/haiku-5-5/overview), [Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide), [Sonnet 5.6 migration guide](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide) | Not shown (Haiku 5.5 released 7 Oct 2026) | 2026-12-23 |
| Anthropic | [Haiku 4.5 page](https://platform.claude.com/docs/en/models/haiku-4-5/overview) | Not shown | 2026-10-27 |
| Anthropic | [Opus 5.6 and Sonnet 5.6 announcement](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6) | 21 Dec 2026 | 2026-12-23 |

## Part 2 — free data sources

**1. Serper** ([serper.dev](https://serper.dev/); page date: not shown; checked 2026-12-23)
- Free allowance: 2,500 free queries for a new account, no credit card. Whether they expire: not stated on the site (not verified). Paid credits are valid for 6 months.
- Credits per search: the site says a credit is taken for each successful query and gives no rule by number of results. Official docs sit behind the login, so the rest comes from unofficial sources: a normal 10-result search cost 1 credit in a [reference built by observing the playground](https://gist.github.com/eric6356/abe459018387c5419d103244c9daf5d7) (data captured 2026-08-08); a [third-party article](https://apiserpent.com/blog/serper-pricing-credits-explained) (updated 2026-12-22, written by a competitor) repeats a claim that 11 to 100 results cost 2 credits. Not verified.
- A second page is a separate call and costs credits again (a [third-party connector guide](https://www.scalekit.com/connectors/serper); not verified officially).
- Each response reportedly carries an undocumented `credits` field with the cost of that call. Reading it is the safest way to count.
- Our 40 searches: 40 credits, or 80 if they cost 2 each. That is 1.6% to 3.2% of the free 2,500. Cost: $0.
- Jordan parameters: `gl` is a 2-letter country code and `hl` a 2-letter language code. `location` is a free-text Google place name, most specific part first (the third-party example is a US city written as city, state, country). I could not confirm `gl: "jo"`, `hl: "ar"` or `location: "Amman, Jordan"` on an official page. Not verified: test one call and, if `location` is rejected, pick the exact name from Serper's playground list.
- Rate limit: paid packs list 50 to 300 queries per second. The free-account limit is not stated (not verified). 40 searches one after another are far below any of these.
- Remaining credits: I found no documented balance endpoint. The account dashboard should show the balance (login needed; not verified).
- Cheapest top-up: $50 for 50,000 credits ($1.00 per 1,000), no subscription. Refund within 7 days of the first purchase if under 20% is used ([terms](https://serper.dev/terms), last updated 29 May 2024).

**2. Google PageSpeed Insights API v5** ([get started](https://developers.google.com/speed/docs/insights/v5/get-started); last updated 2025-08-28 UTC; checked 2026-12-23)
- A key is optional. Google recommends one for frequent, automated queries.
- Quota: neither the get-started page nor the [method reference](https://developers.google.com/speed/docs/insights/rest/v5/pagespeedapi/runpagespeed) (last updated 2024-09-03 UTC) gives a number. A [third-party guide](https://unlighthouse.dev/learn-lighthouse/pagespeed-insights-api/rate-limits) (18 Jan 2025) reports the usual default with a key as 25,000 queries a day and 240 a minute per Google Cloud project. Not verified on a Google page; the real figure is on the project's quota page in the Cloud console.
- Without a key: no published figure (not verified). Expect earlier throttling.
- Cost: no price appears on any official page I opened. Third-party sources call it free. Not verified by an official statement.

**3. Open PageRank** ([docs](https://keywordseverywhere.com/openpagerank/docs), [plans](https://keywordseverywhere.com/openpagerank/pricing); page date: not shown; checked 2026-12-23)
- Host: confirmed. `https://openpagerank.keywordseverywhere.com`, `POST /v1/domains/bulk`, header `Authorization: Bearer <key>`.
- Who runs it: Keywords Everywhere. The old DomCop documentation address now redirects to keywordseverywhere.com. The old endpoint `/api/v1.0/getPageRank` with the `API-OPR` header is still accepted.
- Free limits: confirmed. 30,000 domains a month and 60 requests a minute on the free plan; up to 100 unique domains per call. The month resets on the 1st. Each valid unique domain counts once per call.
- `GET /v1/usage` returns the plan and what is left, and does not count against the limit.
- New and important: since 1 Nov 2026 a free key is tied to one IPv4 address set on the account page. Calls from another address get a 403 error. The address can be changed once a week. A desktop app on a home connection, or an owner who travels, will hit this. Paid plans are not tied to an address.
- Data comes from Common Crawl releases. Paid plans need a Keywords Everywhere subscription; the plans page shows limits but no prices.

**4. Google Search Console API — the code comment** ([blog post](https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms), dated 9 Dec 2026; [API reference](https://developers.google.com/webmaster-tools/v1/searchanalytics/query), last updated 2026-12-09 UTC; checked 2026-12-23)

| Part of the claim | Result |
|---|---|
| Since 9 December 2026 | Confirmed. |
| Request field `scope: generativeAi` | Confirmed. The field is `scope`; the values are `overall` (default) and `generativeAi`. |
| AI Overviews and AI Mode, counted together | Partly. Google names AI Overviews and AI Mode as the features covered and offers no way to split them, but no page says in words that they are added together. Safer wording: "one combined figure, no split available". |
| Clicks, impressions and click rate | Confirmed: `clicks`, `impressions`, `ctr`. |
| By page, country, device and date | Confirmed. These are the four dimensions Google names. |
| From 18 May 2026 on | Confirmed. |
| No queries | Confirmed. Whether asking for the `query` dimension gives an error or just no rows is not stated. |
| No position | Confirmed. `position` is not returned for this scope. |

Corrections to add to the comment:
- The scope only works when `type` is `web`, `webMultimodal` or `discover`. With `discover` it returns generative AI features in Discover, so it is not only AI Overviews and AI Mode.
- A site with no generative AI impressions in the period gets a response with no rows. That is not an error.
- Google's [help page for the report](https://support.google.com/webmasters/answer/16984139) says Search Labs experiments and the Gemini app are not included.

Google's own example body: `{ "startDate": "2026-11-01", "endDate": "2026-11-30", "type": "web", "scope": "generativeAi", "dimensions": ["page"], "rowLimit": 10 }`.

**5. Google Places API (New)** (checked 2026-12-23)

Fields and the price tier (SKU) each one triggers ([data fields](https://developers.google.com/maps/documentation/places/web-service/data-fields), last updated 2026-12-16 UTC). In Text Search the same fields are written with a `places.` prefix.

| What we want | Field | Place Details SKU | Text Search SKU |
|---|---|---|---|
| Rating | `rating` | Enterprise | Enterprise |
| Number of ratings | `userRatingCount` | Enterprise | Enterprise |
| Review texts (5 at most) | `reviews` | Enterprise + Atmosphere | Enterprise + Atmosphere |
| Opening hours | `regularOpeningHours`, `currentOpeningHours` | Enterprise | Enterprise |
| Phone | `nationalPhoneNumber`, `internationalPhoneNumber` | Enterprise | Enterprise |
| Website | `websiteUri` | Enterprise | Enterprise |
| Business status | `businessStatus` | Pro | Pro |
| Primary type | `primaryType`, `primaryTypeDisplayName` | Pro | Pro |
| Types | `types` | Essentials | Pro |
| Photos (references only) | `photos` | Essentials (IDs Only) | Pro |
| Google Maps link | `googleMapsUri` | Pro | Pro |
| Place ID | `id` | Essentials (IDs Only) | Essentials (IDs Only) |

Prices ([pricing list](https://developers.google.com/maps/billing-and-pricing/pricing), last updated 2026-12-16 UTC). Each SKU has its own free monthly allowance; the page no longer mentions a $200 credit.

| SKU | Free calls each month | Price per 1,000 after that (up to 100,000 a month) |
|---|---|---|
| Text Search Essentials (IDs Only) | Unlimited | $0 |
| Text Search Pro | 5,000 | $32 |
| Text Search Enterprise | 1,000 | $35 |
| Text Search Enterprise + Atmosphere | 1,000 | $40 |
| Place Details Essentials (IDs Only) | Unlimited | $0 |
| Place Details Essentials | 10,000 | $5 |
| Place Details Pro | 5,000 | $17 |
| Place Details Enterprise | 1,000 | $20 |
| Place Details Enterprise + Atmosphere | 1,000 | $25 |
| Place Details Photos (the image itself) | 1,000 | $7 |

- Billing rule: a call is charged at the highest SKU among the fields in its field mask. A field mask is required. A billing account must be enabled on the project ([usage and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), last updated 2026-12-18 UTC).
- Reviews: Place Details returns five reviews at most ([Place Details](https://developers.google.com/maps/documentation/places/web-service/place-details), last updated 2026-12-16 UTC). Text Search returns up to 20 places per page and 60 in total ([Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search), last updated 2026-12-16 UTC).
- Cost of 30 clinic lookups: **$0**. Text Search asking only for `places.id` is the free, unlimited IDs Only SKU. 30 Place Details calls with every field above, reviews included, fall in Enterprise + Atmosphere, far inside its 1,000 free calls a month. Without the free allowance the same 30 calls would be 30 × $25 ÷ 1,000 = $0.75, plus 30 × $32 ÷ 1,000 = $0.96 if Text Search also asked for Pro fields.
- Safety: budget alerts only send a warning. To truly stop spending, set a daily quota per method (Google's example: 32 a day for a 1,000-a-month allowance).
- What we may store ([policies](https://developers.google.com/maps/documentation/places/web-service/policies), last updated 2026-12-19 UTC; [terms](https://cloud.google.com/maps-platform/terms), last modified 26 Aug 2026; [service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms), last modified 15 Oct 2026):
  - Place ID: may be stored with no time limit.
  - Latitude and longitude: up to 30 days in a row, then delete.
  - Everything else (names, addresses, ratings, reviews, hours, phone, website): must not be pre-fetched, indexed, stored or passed on outside the service. The terms also forbid scraping and building our own content, or training AI, from this data.
  - In practice: keep only the place ID and our own notes, and fetch the listing fresh each time a report is built. Keeping a month-by-month history of a clinic's rating would mean storing Google content, which these rules do not allow as I read them. This is a reading of the terms, not legal advice.
- Attribution:
  - Places data shown without a map needs the Google Maps logo, or the text "Google Maps" where space is tight.
  - Places data must never sit next to a non-Google map.
  - Reviews: show the author's name and photo with a profile link when there is room, link to the source on Google Maps (`googleMapsUri`), and tell readers how the reviews are ordered (default: relevance).
  - Photos: credit the author and link to Google Maps.

**6. Google Business Profile APIs** ([prerequisites](https://developers.google.com/my-business/content/prereqs), last updated 2026-12-09 UTC; [Performance API](https://developers.google.com/my-business/reference/performance/rest), last updated 2026-11-24 UTC; checked 2026-12-23)
- Yes, but only for profiles where the signed-in Google account is an owner or manager, and only after Google approves the Cloud project through the GBP API contact form ("Application for Basic API Access"). The applicant needs a profile that has been verified and active for 60 days or more (their own or a client's) and a website for that business. Before approval the quota is 0 requests a minute; after it, 300. So this route gives a client's own numbers, never a competitor's.

**7. Open sources for clinic listings in Jordan** (checked 2026-12-23; I did not query or crawl any of them)
- OpenStreetMap data: licence ODbL 1.0. Credit OpenStreetMap, link to openstreetmap.org/copyright, and share any improved database under the same licence ([copyright](https://www.openstreetmap.org/copyright), [attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines); page dates: not shown). In a PDF report the credit goes beside the data or in a footnote, with the address printed in full.
- Nominatim, public server ([usage policy](https://operations.osmfoundation.org/policies/nominatim/); page date: not shown): at most 1 request a second for the whole app; a User-Agent or Referer that names the app; results must be cached; no auto-complete; no systematic queries such as listing every clinic in a town; no reselling. Breaking the rules gets the app banned. So it is fine for looking up one clinic's address and not allowed for building a directory.
- Overpass API, public servers ([usage rules](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html); page date: not shown): stay around 10,000 requests and 1 GB of downloads a day or less; default limits per query are 180 seconds and 512 MiB; too many requests get HTTP 429. One query such as "all clinics, doctors and dentists in Amman" is well within this. This is the right tool for a list of clinics.
- Healthsites.io: a health-facility project that stores its data in OpenStreetMap, under ODbL, with country downloads ([OSM wiki](https://wiki.openstreetmap.org/wiki/Global_Healthsites_Mapping_Project)). Coverage for Amman: not verified.
- Wikidata: licence CC0, no credit required though Wikidata asks for one. Send a descriptive User-Agent, stop on HTTP 429 and wait as long as the Retry-After header says ([data access](https://www.wikidata.org/wiki/Wikidata:Data_access); page date: not shown). The exact query-service limits: not verified (the manual page did not open). Expect very few private clinics there.
- Jordan's government open data portal: it uses the Jordanian Open Government Data Licence v1.0, which allows reuse with a credit line and describes itself as compatible with CC BY 3.0 ([licence](https://portal.jordan.gov.jo/OGD-License_en.pdf)). The Ministry of Health dataset I found is counts of health centres by region, not a list of names and addresses ([dataset](https://opendata.gov.jo/en/dataset/health-centers-598-2021), last updated 16 Jul 2025). So it is no use as a directory.

## What needs the owner's yes because it costs money

1. **OpenAI API credit.** `gpt-6-luna` is not offered on the free tier; the first paid tier needs $5 of credit in total. Expected use: $0.73–$2.32 per 70-call run. Only needed if the account is not already funded.
2. **Anthropic API credit.** No free tier; smallest purchase $5. Expected use: $0.77–$2.52 per run on Haiku 5.5.
3. **Gemini paid tier.** Needed for Google Search grounding on current models: billing plus a first prepayment, usually $5. Expected use: $0.09–$0.37 per run. A $0 way to try first: `gemini-2.5-flash-lite` on the free tier, if the project still has access (not verified).
4. **Perplexity API credit.** No free tier for the Agent API; minimum purchase not stated (not verified). Expected use: $0.10–$0.25 per run.
5. **Optional: "closest to consumers" models.** The whole set costs $3.57–$15.61 per run instead of $1.70–$5.45. The big items are Claude Sonnet 5.6 ($2.38–$10.85 per run) and, if chosen, OpenAI `chat-latest` ($2.46–$13.66 per run).
6. **Serper.** Nothing now: the 40 planned searches cost $0. If the free 2,500 ever run out, the smallest pack is $50 for 50,000 credits.
7. **Google Places API.** Expected bill $0, but Google requires a billing account with a payment card. Beyond the free monthly allowances: $25 per 1,000 Place Details calls with reviews, and $32 to $40 per 1,000 Text Search calls with Pro or Enterprise fields.
8. **Open PageRank paid plan.** Not needed. It would require a Keywords Everywhere subscription; prices are not on the page I opened.

Costs nothing: PageSpeed Insights API, Search Console API, OpenStreetMap, Nominatim, Overpass, Wikidata, Jordan's open data portal.

## Not verified — open points

- How Perplexity bills old `sonar` calls after it converts them, and what shape the reply has.
- Perplexity's minimum credit purchase.
- Whether GPT-6 models reject `temperature`.
- What a free-tier Gemini key gets back when it asks a Gemini 3+ model for search grounding (error, or an answer without search), and whether the owner's project can still call `gemini-2.5-flash-lite`.
- The AI Overviews model (press report only).
- Whether Anthropic's web search accepts `JO` in `user_location`, and whether Haiku 5.5 runs the two newer web search versions without extra settings.
- All search-result token counts. They are my assumptions.
- Serper: expiry of the free 2,500, credit cost above 10 results, free-account rate limit, a balance endpoint, and the exact `gl`, `hl` and `location` values for Jordan.
- PageSpeed Insights quota numbers and its price (no official figure found).
- Wikidata query-service limits; Healthsites coverage in Amman.

## Notes on this check

- Most pages were read on 2026-12-23. For some pages the fetch tool served an older stored copy; the table "Part 1 — sources and dates" lists them. In Part 2 the two Google Maps terms pages were copies from 27 Oct 2026. The key facts (deprecation dates and prices) come from copies read on 22–23 Dec 2026.
- The OpenAI help article shows only "Updated 6 hours ago", with no calendar date.
- One Perplexity docs page (the old Sonar model page, which now shows the migration notice) contained a block of instructions aimed at AI agents, pointing them to a search endpoint. I did not act on it.
- The arithmetic is in `/home/claude/research/calc.py`.

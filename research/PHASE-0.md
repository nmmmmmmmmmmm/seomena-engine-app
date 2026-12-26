# SEO MENA Engine: accuracy project, Phase 0 record (23 Dec 2026)

Goal set by Abdelrahman on 23 Dec 2026: no new features. Make the engine's answers correct and prove it with real data.
Team: lead and only developer (Claude, main chat), researcher, data collector and tester as subagents.
Working copy: `Desktop\website\seomena-engine-app`. App 0.6.0 is commit 77fb944 on `feature/m7-content-geo` (23 Dec, after Abdelrahman's OK); the work goes on in `feature/m9-accuracy`. Engine 2.1.0. Nothing is pushed.

## 1. State of the repo before the commit (read 23 Dec 2026, 16:50 Kaunas)
- 26 changed files and 1 new file (`docs/screenshots/gsc-ai.png`), 159 lines added and 29 removed. Nothing committed since 19 Dec.
- What the 0.6.0 changes are:
  1. Lead check: the "Notes page" line for the Telegram bot (`/notes name | trade | phone | notes`) with ten chips, and a "Shop link" button in the lead log (`/link ...`). Files: `app/backend/lead.mjs`, `app/main.mjs`, `app/renderer/app.js`, `index.html`, `style.css`, tests, 3 screenshots.
  2. Search Console: a card "In Google's AI answers" (AI Overviews and AI Mode together: clicks, impressions, pages), saved in the client workspace, the Home card and the outbox summary. Files: `app/backend/gsc.mjs`, `sync.mjs`, `workspace.mjs`, `app/renderer/gsc.js`, `home.js`, `test/helpers/fake-net.cjs`, tests, 3 screenshots.
  3. Engine wording only (no logic): the fix text of `no_faq` and `no_llms` in `engine/src/engine.js`, and the schema fix text in `engine/src/geo.js`.
  4. Daily soft limit for new WhatsApp chats 25 → 30 (`app/backend/leadlog.mjs`, SPEC, README).
  5. Home: the newest audit wins, whether the app ran it or it was imported.
  6. Version 0.5.0 → 0.6.0 (`package.json`, `package-lock.json`), README and SPEC updated.
- No key, token or password is in the diff (scanned).
- Committed on 23 Dec 2026 as 77fb944, the same bytes as the tested files.

## 2. Test baseline (23 Dec 2026, Linux, Node 22.24, Electron 45.6.1, on the 0.6.0 files)
| Suite | Result |
|---|---|
| Engine (`cd engine && npm test`) | 4 check scripts pass, plus 13 of 13 node tests |
| Unit (`npm run test:unit`) | 109 of 109 pass |
| App screens (`npm run test:e2e`, Electron under xvfb) | 169 checks pass, 0 fail, no console errors |
Windows was not tested today (the GitHub Actions build runs on push; nothing was pushed).

## 3. The seven weak points, checked in the code
| # | Claim | Confirmed? | Where |
|---|---|---|---|
| 1 | No real-world proof; weights set by hand | Yes | `engine/src/engine.js`: `WEIGHTS = {tech 22, onpage 15, content 13, local 13, ai 12, geo 15, speed 10}` and `SEV_POINTS = {critical 35, high 18, medium 9, low 4, info 0}` are constants. All tests use local fixture sites and fake APIs (`test/helpers/fake-net.cjs`). |
| 2 | Winnability ignores who ranks | Yes | `app/backend/strategy/score.mjs` `winnabilityOf(keyword, {coverage, clientHasPage})`: word count, competitor topic coverage, own page. `pipeline.mjs` never calls `engine/src/serp.js`. |
| 3 | Demand is an autocomplete estimate; difficulty is a first calibration | Yes | `demandOf()` returns `basis: 'autocomplete-estimate'` unless Search Console impressions exist. `docs/PLAN-M7.md`: "The difficulty formula is a first calibration." |
| 4 | Without PageSpeed the overall score is re-weighted | Yes | `finalize()`: `scores.speed = null`, then overall = weighted mean of the categories that have a score (90 weight points instead of 100). `app/backend/audit.mjs` runs PageSpeed only when a key is saved. The speed tile then shows "—" and the full report says the test did not run, but nothing next to the overall number says it was computed without speed. The WhatsApp summary and the client history (`workspace.mjs` keeps only date, score, GEO-16, note, source) carry no mark either. The same re-weighting happens when a site has no GEO content pages (`scores.geo = null`). |
| 5 | AI visibility uses old models | Yes | `engine/src/visibility.js` `ENGINES`: gpt-4.1-mini, gemini-2.5-flash, sonar, claude-haiku-4-5; the same defaults in `app/backend/settings.mjs`. Extra: a result stores the date (`at`) but not the model names. |
| 6 | The audit judges only the website | Yes | The report header already says so ("This check measures your website only"). The 8 local rules read the site's own schema and links (tel, WhatsApp, map, phones). Nothing reads the Google profile, reviews or directories. The Places key is used only by the review-link tool; `strategy/offsite.mjs` is a fixed list of places, not a measurement. |
| 7 | Some rules rest on weak evidence | Yes, see the rule evidence file | `no_llms` is already info (0 points). `no_blog` (low), `geo_no_quotes` (low) and `geo_no_stats` (medium) take points. The two GEO fix texts quote a gain from one study as if it were promised (+41%, +30%), and the full report repeats the GEO-16 "78%" line under the GEO score. |

Extra findings while reading:
- The Serper cache of the Top 10 check keeps a reduced answer, not the raw one, so Phase 1 needs its own raw saves.
- `slow_server` times one request from the auditor's computer (Lithuania today), not from Jordan.
- The audit crawl uses 4 parallel requests and 120 ms between batches by default. For the 25 real clinic sites the collection will use 1 at a time and 1.5 s between pages (the options exist; no engine change).
- The crawl follows robots.txt, but the home page is fetched before robots.txt is read, and the link check (up to 40 links, HEAD requests) does not look at robots.txt at all. The collection will read robots.txt first, skip a site that refuses us, and not send link checks to disallowed addresses. The engine itself needs the same fix in Phase 3.

## 4. The 40 searches (approved by Abdelrahman on 23 Dec 2026)
Evidence: A = the same words (أ/ا spelling ignored) are in Google autocomplete for Jordan on 23 Dec 2026 (`gl=jo`, 55 lookups, lists saved); A* = same source, but the copy we got was from 29 Sep 2026; B = seen in the search terms of a client's own Google profile or in a dated earlier check. Autocomplete shows that people type the words; it is not a volume. T = held out for the test in Phase 3 step 5 (12 searches, drawn with a fixed seed, 20261223, before any result was seen).

| # | Search | Language | Group | Evidence | Set |
|---|---|---|---|---|---|
| 1 | دكتور اسنان عمان | ar | Dental | A |  |
| 2 | افضل دكتور اسنان في عمان | ar | Dental | A |  |
| 3 | عيادة اسنان عمان | ar | Dental | A | T |
| 4 | دكتور اسنان اطفال عمان | ar | Dental | A | T |
| 5 | دكتور اسنان طبربور | ar | Dental | A |  |
| 6 | زراعة اسنان في الاردن | ar | Dental | A |  |
| 7 | تكلفة زراعة اسنان في الاردن | ar | Dental | A |  |
| 8 | تقويم اسنان عمان الاردن | ar | Dental | A | T |
| 9 | تكلفة ابتسامة هوليود في الاردن | ar | Dental | A |  |
| 10 | dentist amman | en | Dental | A | T |
| 11 | best dentist in amman | en | Dental | A |  |
| 12 | dental implants amman jordan | en | Dental | A |  |
| 13 | علاج طبيعي عمان | ar | Physiotherapy | A*+B |  |
| 14 | مركز علاج طبيعي عمان | ar | Physiotherapy | A*+B |  |
| 15 | مركز علاج طبيعي مرج الحمام | ar | Physiotherapy | A |  |
| 16 | مركز علاج طبيعي خلدا | ar | Physiotherapy | A | T |
| 17 | دكتور علاج طبيعي عمان | ar | Physiotherapy | A* |  |
| 18 | علاج الديسك بدون جراحة عمان | ar | Physiotherapy | B |  |
| 19 | physiotherapy amman | en | Physiotherapy | A+B |  |
| 20 | best physiotherapy amman | en | Physiotherapy | A | T |
| 21 | دكتور جلدية في عمان | ar | Dermatology and cosmetic | A |  |
| 22 | افضل دكتور جلدية في عمان | ar | Dermatology and cosmetic | A | T |
| 23 | عيادة جلدية عمان | ar | Dermatology and cosmetic | A |  |
| 24 | دكتور جلدية جبل الحسين | ar | Dermatology and cosmetic | A |  |
| 25 | فيلر شفايف عمان | ar | Dermatology and cosmetic | A | T |
| 26 | مركز ليزر للرجال في عمان | ar | Dermatology and cosmetic | A |  |
| 27 | dermatologist amman | en | Dermatology and cosmetic | A |  |
| 28 | best dermatologist amman | en | Dermatology and cosmetic | A |  |
| 29 | laser hair removal amman prices | en | Dermatology and cosmetic | A | T |
| 30 | دكتور عيون عمان | ar | Other clinics | A | T |
| 31 | ليزك في عمان | ar | Other clinics | A |  |
| 32 | دكتورة نسائية شاطرة في عمان | ar | Other clinics | A |  |
| 33 | دكتور اطفال عمان | ar | Other clinics | A |  |
| 34 | دكتور عظام في عمان | ar | Other clinics | A | T |
| 35 | دكتور انف واذن وحنجرة عمان | ar | Other clinics | A |  |
| 36 | دكتور تغذية في عمان | ar | Other clinics | A |  |
| 37 | lasik amman | en | Other clinics | A |  |
| 38 | gynecologist amman | en | Other clinics | A | T |
| 39 | orthopedic doctor amman | en | Other clinics | A |  |
| 40 | ent doctor amman | en | Other clinics | A |  |

Reserve searches if one is swapped: «دكتور نفسي في عمان», «دكتور مسالك بولية عمان», «زراعة شعر في الاردن» (all A), «علاج طبيعي منزلي عمان» (B, no Jordan autocomplete).
Notes from the lookups: «علاج طبيعي» also means "natural remedy" (cough, eczema), and «عمان» also brings Oman («علاج طبيعي سلطنة عمان», "filler oman"). Treatment words alone («زراعة اسنان», «ليزر ازالة الشعر», «بوتكس») bring Saudi and Egyptian suggestions; with «في الاردن» or «عمان» they turn local. «ليزر ازالة الشعر عمان» has no suggestion in Arabic; people type «مركز ليزر ...» or the English words.

## 5. How Phase 1 will be measured (written before any data)
1. Raw data: one Serper answer per search with the app's own settings (`gl=jo`, Arabic or English interface), saved whole with time and source: 40 free searches. Five of them (drawn with a fixed seed) are repeated with the location set to Amman, to see how much the top 10 changes: 45 free searches in all, out of 2,500. Every ranking page fetched once and saved. 25 clinic sites audited (about half from positions 1 to 3, half from 7 to 10, spread over the four groups), with the pages the audit read saved next to the result.
2. Rules: 150 findings drawn at random with a fixed seed, at least 2 for every rule that fired, checked by the tester (who wrote no code) against the saved page and the live page. Result per rule: true, false alarm, or unclear, with a Wilson 95% interval. On 5 sites the tester also lists real problems the engine missed.
3. Scores against positions: for each search, Spearman's ρ between position (1 to 10) and (a) the leave-one-out Content Score, (b) the GEO-16 score; then the mean ρ over searches with a bootstrap 95% interval. Audit score against best position for the 25 audited sites (small sample: the interval will be wide and will be shown).
4. Keywords: for each search, today's winnability and verdict from `score.mjs` under one stated scenario (a new clinic site, no page yet) against what the top 10 shows (share of strong domains, directories and hospitals, clinic sites, weak spots, the difficulty estimate).
5. AI visibility: 10 questions, 7 runs each, per engine with a key. Mention rates with Wilson intervals, how much answers change between runs, and where citations go (clinic sites, directories, social). Paid, so it is a separate step that needs a yes: with the models in the app today about $2.66 to $9.29 if all four engines have keys (OpenAI 0.98 to 2.83, Gemini 0.09 to 0.37, Perplexity 0.30 to 1.12, Anthropic 1.30 to 4.97; list prices of 23 Dec 2026, source `evidence/R4-models-prices-apis.md`; token counts are assumptions). The collector shows the price for the keys that are really saved, asks for the word YES, and sends no question that could pass that amount.
6. No claim that a score predicts rankings: 40 searches cannot prove that.

## 6. Where the collection runs, and what it cannot show
The cloud workspace and the laptop sandbox cannot reach Serper, Google's APIs or the clinic sites (network rules), and the keys are encrypted in the app's Settings on Windows. So the collection is a script that Abdelrahman starts on the laptop (`research\collect.cmd`, see `README.md` in this folder). It reads the keys from the app's own Settings, never prints or writes them, and saves the raw data into `research\data\`.

- **The same audit can be played again.** Every answer of an audited website is saved, so an old and a changed engine can be compared later on exactly the same pages, without the network. Checked on made-up websites only: 8 of 8 on a local web server gave the same result again.
- **The five clinics for Phase 4 are recorded now, not later**, into `data/later/`, so no second hour on the laptop is needed. Recording means that today's audit runs on them once. Nobody opens these files and no measurement reads them before Phase 4.
- **`slow_server` cannot be judged from this data.** The collector reads one page at a time; the app reads four at once, which slows some servers down. In the tester's simulation 12 of 26 pages took longer than 1.5 seconds with four at once and none with one at a time. The false-alarm rate of this rule stays "not measured" until it is tested another way. **Since 26 Dec 2026** the engine asks up to five slow pages a second time, one after the other, and tells the finding only when they are slow again (`RULES-EVIDENCE.md`).
- The sorting of the ranking websites into clinic, directory, hospital and so on is a first guess from names and titles. It is corrected by hand before anything is measured (`research/checks/sites.json`).

## 7. Engine problems found while preparing (23 Dec 2026)
Each one was shown by running the engine as it is; `node research/measure/known-problems.mjs` repeats it. The two pages, the robots.txt lines and the error text are made up for the check; the searches and autocomplete lists are the real ones. Phase 1 changed nothing in the engine. **State on 25 Dec 2026, engine 2.2.0:** 1, 3, 4 and 5 are fixed and have tests. 2 is fixed where the real top 10 is read (Serper key); without it the verdict stays an estimate, and the 40 searches still all say GO.

| # | Problem | What the run shows |
|---|---|---|
| 1 | A page in the older Arabic encoding windows-1256 is read as if it were UTF-8 | The same page: 543 words and score 65 in UTF-8; 0 words, score 75 and two false findings (`geo_garbage`, `thin_content`) in windows-1256. How many clinic websites still use it: not measured |
| 2 | The keyword verdict hardly tells searches apart, because it does not look at who ranks | A new clinic website with nobody on the topic yet: 37 of the 40 searches are GO, 3 MAYBE, none NO. Winnability takes only the values 3.5, 4 and 4.5 of 5 |
| 3 | Some searches for a treatment in Amman are read as questions instead of patients looking for a clinic | «علاج طبيعي عمان» MAYBE 58, «دكتور علاج طبيعي عمان» MAYBE 57, «علاج الديسك بدون جراحة عمان» MAYBE 53, but «مركز علاج طبيعي عمان» GO 81 |
| 4 | Rules in robots.txt about Arabic addresses are followed in only one of three spellings | Not followed when written with Arabic letters or with small letters (`%d8`), followed with capital letters (`%D8`) |
| 5 | An error text from PageSpeed is copied into the report as it is | If the text repeats the API key, the key stands in 2 of the 3 report files. The text was made up; a real reply with a key was not seen |

## 8. How the collector was tested
- Automatic tests: 47 unit tests and 28 checks in a real Electron, all passing, part of `npm test`. They use a made-up internet.
- A tester (a separate agent who wrote none of the code) tried to break it in two rounds. Round 1: 21 defects, 6 of them serious. Round 2, on the corrected version: 13 of the 21 fixed, 8 only partly, and 19 new ones, most of them smaller; his verdict was "not yet". All were then corrected, or the affected finding is now marked "not measured" in the data. After that the developer, not the tester, ran the tester's 16 scripts from round 2 again on the final code (four had to be adapted to it). The failures were gone. Two scripts still print a difference, and both are explained: one gives the replay PageSpeed replies that came only on a later run (the collector's own function leaves them out, a unit test covers it); the other writes a fresh lock file by hand, which counts as a running collector for two minutes. There was no third round by an independent tester.
- Not tested before the first run: Windows, the real services and their prices today, real websites, and a run of the full size.
- **First real run, 24 Dec 2026, on the laptop (Windows):** the list of our own, 34 clinic websites and 5 for the last phase. 24 of 34 recorded in 25 minutes; 4 momentary errors, 3 stopped by a filter of the internet provider (it puts its own certificate in front of the website), 3 without a proper answer. The laptop went offline during step 2. The searches (step 1 of the other collection) wait for the Serper key.

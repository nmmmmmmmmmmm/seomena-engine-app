# SEO MENA Engine (desktop)

Windows desktop app for SEO MENA. It wraps our own SEO MENA Engine v2.2. The sidebar is grouped Research, Write, Check, Sell and Library; the top bar picks the client you are working on, and every screen fills its empty fields from that client.

- **Home**: where the active client stands (site health, Search Console impressions and position, keyword plan, content), the next steps, the page plan with statuses, history charts, saved content, the lead pipeline, and files Claude left to import.
- **Search Console** (read-only, your own Google sign-in): clicks, impressions, click rate and position against the period before, daily charts, quick wins (positions 4 to 20, and page-1 results with a low click rate), top queries and pages, each with Write, GEO Lab and Top 10 buttons.
- **Keyword research**: top 10 check (difficulty estimate, intent, SERP features, weak spots, clusters; Wikipedia interest; domain strength), keyword ideas (autocomplete) and trending now (Google Trends).
- **Audit**: crawl a site, score it, write the full and mini bilingual reports. Under the result, **Off the website** adds what a crawl cannot see: the Google profile, reviews, directories, Google's map results and the sites AI answers cite.
- **Client strategy**: one Run button turns the client intake into keyword research with a quality score, pillars and clusters (topical map), a content gap against competitors, zero-day topics, a third-party and expert plan, a content calendar and page briefs.
- **Content editor**: Surfer-style guidelines from the pages that rank (terms with count ranges, structure, headings, questions, facts) and a live Content Score while you write (SEO half and AI search half), competitor scores, query fan-out coverage and AI answer facts. Arabic and English.
- **GEO Lab**: a simulated AI answer engine (Claude) over your page and the competitor pages, run several times with the source order moved around; measures how much of the answer cites you and tests an edited draft against the live page (paired A/B with intervals).
- **Lead check**: paste a Google Maps card, get the WhatsApp opener, the line that makes his notes page on seo-mena.com, the three steps and the price answer, and keep a lead log (filter by answered, interested, queued, sent, skipped, clients).
- **GEO check**: one page against our 16-point content checklist (after the GEO-16 study), the AutoGEO rules and a scan for manipulation, by URL or from a local `.html` file. A checklist, not a forecast of AI citations.
- **Toolbox**: robots.txt tester, AI bot access, SERP preview, schema generator, review link, sitemap from CSV, hreflang, compare fetch, RSS, Knowledge Graph, algorithm update links.
- **AI visibility**: ask ChatGPT, Gemini, Perplexity and Claude the questions customers ask, several times each, and measure how often they name the client. Only whole names count, an answer that says it found nothing about the client does not, and "site cited" means the answer links the site, not that the search behind it found the site.
- **Reports** and **Settings** (API keys and the Google sign-in encrypted on the computer).
- **Claude sync folder**: the app imports files Claude prepares (clients, keyword and page plans, past audits and figures, lead batches) and leaves a short summary of every saved result where Claude can read it.

Screenshots of every screen are in [`docs/screenshots/`](docs/screenshots/).

## Install the app
1. On GitHub, open the **Actions** tab, then the latest **windows-build** run, and download the artifact `SEO-MENA-Engine-Setup` (it contains `SEO-MENA-Engine-Setup-<version>.exe`).
2. Run the installer. Windows SmartScreen warns because the app is not code-signed: click **More info**, then **Run anyway**.
3. Open **SEO MENA Engine** from the desktop or Start menu, go to **Settings** and add your API keys.

Which key does what:

| Key | Used by |
| --- | --- |
| PageSpeed Insights | Audit: mobile speed. Without it speed is "not measured" and the score leaves it out |
| Places | Toolbox, Review link: search by business name (a Place ID works without it) |
| Knowledge Graph | Toolbox, Knowledge Graph |
| OpenAI, Gemini, Perplexity, Anthropic | AI visibility (one engine each; Claude uses the Anthropic key) |
| Anthropic | Client strategy (topical map, keyword checks, off-site plan, briefs). Model in Settings, default `claude-sonnet-5-5`. Content editor: AI answer facts and AI sub-queries (same model). GEO Lab: the simulated answer engine (`claude-haiku-5-5`). |
| Serper (optional, 2,500 free searches) | Content editor "Get Google top 10", Keyword research top 10 check, Client strategy (up to 20 searches a run: winnability from the real top 10), Audit: the first three places of Google's map results (1 search each) |
| Open PageRank (optional, free) | Keyword research and Client strategy: how strong the ranking sites are |
| Google OAuth client ID (Settings, Google Search Console card) and client secret (optional, under API keys) | Search Console. Created once by you in Google Cloud, see below. |

Every key has a **Test** button. Engines without a key are shown off on the AI visibility screen.

## Audit: what the score says and what it does not
- The score is about the website only: 100 means we found nothing to fix, not that the website ranks. Google decides local results by relevance, distance and prominence ([Google](https://support.google.com/business/answer/7091)), so a clean website can stand low and a weak one high.
- **How it is made:** 100 minus the points of every finding (critical 35, high 18, medium 9, low 4). A finding about pages counts by the share of the pages it touches. A from 90, B from 75, C from 60, D from 40, below that F. The points and the grades are our own choice, not a measurement; the level of each rule follows its source.
- A website with more pages than the limit (40 unless you change it) is read in turns: both languages, main pages first, only some of the articles. Of 28 clinic websites in Amman 17 have more than 40 pages.
- **Measured, 26 Dec 2026:** on 27 clinic websites in Amman that the engine had never seen, 5 of 145 findings were false (3.4%; with this sample the true rate lies between 1.5% and 7.8%). Version 0.6.0 had 22% on 17 of the same websites. Checkers who did not know which version spoke judged every line on the live website. The five false lines were repaired after the count (not measured again on new clinics). They, and what is still wrong, stand in [`research/PHASE-4.md`](research/PHASE-4.md), section 5.
- 93 rules (`engine/src/engine.js`), each with a verdict and its sources in [`research/RULES-EVIDENCE.md`](research/RULES-EVIDENCE.md). 27 of them are notes: they are shown and take no points, because no source shows that they matter (for example `llms.txt`, a blog, quotes, statistics, the length of a title).
- A critical finding (the home page is hidden from Google, no HTTPS) holds the score at 40 or less. A serious one about the website itself, on a quarter of the pages or more, holds it at 74 or less, and small notes together take at most 15 points: ten cosmetic notes are not worse than one real problem.
- The engine reads code. It does not see whether photos and medical statements are right or whether every button works: of 150 problems five reviewers found by hand on five clinic websites it finds 12 and names a part of 9 more. [`docs/CHECK-BY-HAND.md`](docs/CHECK-BY-HAND.md) lists what to look at before a report goes out.
- A refusal or a time-out is "could not check", not an error of the website. A server error is asked a second time first.
- Slow answers and the speed test get a second look too. Pages are called slow only when up to five of them are slow again, asked one after the other: on 26 Dec 2026 the pages of one clinic took 2.2 s only because its cache was empty. When PageSpeed brings no answer, it is asked once more: on two days the first test timed out for the same heavy home page and the second one answered.
- **Speed:** what real visitors had in the last 28 days decides wherever Google has it. Else one lab run speaks, and only clearly over Google's limit (main content from 3.0 s, blocking time over 600 ms), because one run is not exact: of 23 clinic home pages measured twice in one night (26 Dec 2026) the main content differed by more than a tenth on 6, and one showed 3.6 s and then 1.6 s. So run Google's test once more before a line about speed goes into a report ([`docs/CHECK-BY-HAND.md`](docs/CHECK-BY-HAND.md)). A home page that makes a phone download more than 5,000 KiB is told with its weight, which stayed the same from run to run: 17 of 42 clinic home pages were over it, the heaviest at 70 MB.
- **No score:** when most pages cannot be read (they are empty until JavaScript runs, or the website refuses our checker), the report shows what was seen, gives no number and does not call anything "missing". When the home page itself cannot be read, the audit stops and says why.
- **Speed not measured** is written next to every score that has no speed part. Scores are only compared, and only drawn in one line on Home, when they come from the same rule set, the same parts and the same reach: 10 pages of a website and 40 are two different things (`engine/src/scoring.js`).
- The 16-point content checklist (after the GEO-16 study) is shown, but it is not in the score and does not predict AI citations.

## Audit: off the website
Open the card under an audit, or press **Off the website** next to a full report in Reports. Look at the public Google profile and write what it shows; the app never reads Google Maps. **Read the directory pages** opens the listing pages you named (robots.txt is followed) and compares name and phone. **Read the map results** asks Serper for the first three places on Google's map, for up to 5 main searches. The search names no place, and Google orders this list mostly by the distance to the searcher: in our own three searches for Amman (26 Dec 2026) the same search with and without the centre of Amman as the place had none of its first three places in common. So a business that does not stand there is noted, not marked as something to fix. Every line in the report has a date and says where the fact comes from; a field you leave empty is "not measured". Nothing here changes the website score.

## Home, clients and the Claude sync folder
- Pick the client in the top bar. Add one with **New client** and **Save client** in Client strategy, or import it from Claude. Audit, AI visibility, Keyword research, the Content editor and the GEO Lab fill their empty fields from it (site, brand, other names, competitors, country); they never overwrite what you typed.
- A client without a website: write the address of its page on Facebook, Instagram or in a directory as the website. The Top 10 check then looks for that page alone, never for Facebook as a whole; the audit and AI visibility get no website from it, and the strategy reads no pages there.
- Buttons carry the work between screens: page plan and strategy clusters → **Write** (Content editor) or **Top 10** (Keyword research); Content editor → **Test in GEO Lab**; Search Console quick wins → Write, GEO Lab or Top 10.
- The sync folder is `Desktop\website\claude-sync` when the Desktop has a `website` folder (the folder linked to Claude), otherwise `Documents\SEO MENA Engine\claude-sync`; change it in Settings.
  - `inbox\`: Claude writes import files here. Home shows a banner; **Preview** lists what would change and nothing changes until **Import**. Existing clients keep their own answers (only empty fields are filled); leads are matched by phone and a status only moves forward. The file then moves to `inbox\imported\`.
  - `outbox\`: a Markdown summary of each saved result (audit, AI visibility, strategy, content, GEO Lab, Search Console, the lead pipeline) and `INDEX.md`. No keys, tokens or phone numbers. Ask a Claude chat to read `INDEX.md` to catch up.
- File format and merge rules: [`docs/PLAN-M8.md`](docs/PLAN-M8.md).

## Search Console: one-time setup (free, about 5 minutes)
1. Open console.cloud.google.com with the Google account that opens your Search Console properties, and create a project (for example "SEO MENA Engine").
2. In **Google Auth Platform**, choose the audience **Personal** if Google offers it (only your account, no review, the sign-in does not expire after 7 days). Otherwise choose External and add yourself as a test user (that sign-in expires after 7 days), or Internal for a Google Workspace account.
3. In **APIs and services**, enable the **Google Search Console API**.
4. In **Clients**, create a client of type **Desktop app**. Paste the client ID in Settings, Google Search Console card, and the client secret under API keys ("Google OAuth client secret"; optional, but some clients ask for it).
5. Press **Connect**. Google opens in your browser; sign in and allow read-only access. The app stores the sign-in encrypted; **Disconnect** removes it at Google too.

The app reads only (scope `webmasters.readonly`). Google's data runs about 3 days behind, so the periods end 3 days ago. A 28-day load of the active client's property is added to its history on Home (one point a day).

**Weekly snapshot** (since 0.7.0, on by default, switch in Settings): while the app is open it saves the last 28 days of every client with a property once a week (queries, pages, countries and devices), so months can be compared later. It runs only when the app is open: nothing is installed on Windows.

## Client strategy: data and honesty
The strategy run uses free sources only, checked on 9 Dec 2026:
- Keyword ideas: Google, YouTube and Bing autocomplete (real queries people type, most popular first). Answers are cached for 7 days in the app's data folder and asked at a gentle rate. Each query ends with a space so the sources suggest the next word instead of completing the last one, and a suggestion is kept only when it contains the seed's words ("شركة سيو" keeps "شركة سيو في عمان" and drops "شركة سيولة").
- Zero-day topics: Google Trends trending searches per country (public RSS, with approximate traffic).
- Competitors and the client: their sitemaps and pages (robots.txt is followed).
- Optional real data: the client's Search Console Queries export (CSV), and the latest AI visibility run for the same brand.

Free sources give no search volumes. So demand is an estimate, labelled as such, and the "gap" compares the topics each site publishes, not rankings. Winnability is **measured** for up to 20 main keywords when a Serper key is saved: it is then 5 x the share of Google's real first page that directories, booking portals, marketplaces, store chains and brands, hospitals, public and other strong websites do not hold. A place higher up counts more. Pages on Facebook and Instagram count as open places. A page the client already has about the topic adds 0.5, and a client who already stands in the top 10 gets 5. With an Open PageRank key a website of 5 or more counts as strong; without it the name and the kind of site decide, so a big company the app does not know counts as open, and the label says so. The row shows how many places are open, for example "3 of 8 places open". Every other keyword keeps the **estimate**, and every row says which of the two it is. Score = (0.30 value + 0.25 demand + 0.25 winnability + 0.10 click safety + 0.10 relevance) / 5 x 100; GO from 70, MAYBE 50 to 69. When little of the first page is open (winnability under 2 of 5), the verdict is MAYBE at best. On 40 real searches for clinics in Amman (25 Dec 2026) this gives 20 GO and 20 MAYBE; the estimate says GO 40 times. Google News RSS is not used (its terms allow personal readers only). A typical run costs about $0.5 to $2 of Anthropic API and takes 5 to 20 minutes; the app shows the estimate before running.

## Content editor, GEO Lab and keyword data: method and honesty
Full method, formulas and tests: [`docs/PLAN-M7.md`](docs/PLAN-M7.md). Research and sources: [`docs/RESEARCH-2026-12.md`](docs/RESEARCH-2026-12.md).
- The Content Score is a writing guide, not a ranking promise. Competitor pages are scored the same way (leave-one-out) and the screen shows how well the score tracks this results page (Spearman ρ). Surfer's own study found ρ = 0.28 between its score and Google rank. On our own 40 searches for clinics in Amman (25 Dec 2026) ours goes with nothing: ρ = -0.04 (95% interval -0.23 to 0.15, 27 searches). Use it as a list of what a page still lacks, and promise nobody a place because of it.
- The app never invents facts: AI answer facts are labels (what to state), and the writer fills in real numbers.
- The GEO Lab estimates the share of an AI answer that cites your page *given that your page is one of the sources*. It does not say whether Google or ChatGPT finds your page; that is ranking. It shows calls and cost before running (with Haiku 5.5: 8 runs of 2 versions with 5 competitors cost about 1 US cent; 16 runs with 7 competitors about 3 cents).
- The keyword difficulty (0 to 100) is an estimate from the strength of the sites in the top 10 (Open PageRank, social posts count as weak pages), not Google or Semrush data. Free sources have no search volumes; Wikipedia readers are an interest index for a topic.
- Serper sends only the list of websites at the moment (45 real answers on 25 Dec 2026: no map box, no "People also ask", no related searches). The Top 10 check then says "not sent", not "none". Google's map results come from Serper's list of places.
- Competitor pages are fetched with robots.txt followed. Serper answers are cached 7 days, Open PageRank values 30 days.

## Shortcuts
Since 0.5.0 the shortcuts follow the sidebar: Ctrl+1 to Ctrl+9 open Home, Client strategy, Keyword research, Content editor, GEO Lab, Audit, GEO check, AI visibility and Search Console. Hover a sidebar item to see its key. **About and shortcuts** is at the bottom of the sidebar and in the Help menu.

## Where things are saved
- Reports folder: `%USERPROFILE%\Documents\SEO MENA Engine\reports` (change it in Settings).
  - Audits: `<host>-<YYYY-MM-DD>-report.html`, `-mini.html` and `.json`, the same as the command line.
  - AI visibility: `<brand>-ai-visibility-<YYYY-MM-DD>.html` and `.json`, the same as the command line (Arabic brand names are kept in the file name). A second run on the same day replaces that day's files.
  - Saved AI visibility clients: `visibility-configs\<brand>.json` (the engine's config format, so `node engine/cli.mjs visibility <file>` reads it too).
  - Client strategy: `<client>-strategy-<YYYY-MM-DD>.html` and `.json`, `<client>-keywords-<date>.csv` and `<client>-content-plan-<date>.csv` (open in Excel with Arabic intact). Saved client intakes: `clients\<client>.json` (and `<client>.gsc.json` for imported Search Console rows).
  - Lead log: `leads.csv` (opens in Excel with Arabic intact).
  - Off the website: `offsite\<host>.json` (what you typed about the Google profile, reviews and directories, with dates; phone numbers stay here).
  - Search Console, weekly: `search-console\<client>\<last day>.json`.
  - Client workspaces: `workspace\<client>.json` (keyword plan, page plan with statuses, audits and figures over time, the last Search Console snapshot; no keys, no phone numbers).
  - Content editor projects: `content\<keyword>-<YYYY-MM-DD>.json` (guidelines, draft, AI facts and sub-queries). **Export HTML** saves the draft as a clean article where you choose.
  - GEO Lab: `<query>-geolab-<YYYY-MM-DD>.html` and `.json`.
- GEO check **Export JSON**, the sitemap and the schema snippet are saved where you choose in a save dialog (it opens in the reports folder).
- Claude sync folder: `inbox\` and `outbox\`, see above.
- Caches (no keys inside): autocomplete, Wikipedia, Serper and Open PageRank answers under `%APPDATA%\SEO MENA Engine\cache`.
- Settings: `%APPDATA%\SEO MENA Engine\settings.json`. API keys and the Google sign-in (refresh token) are encrypted with Windows (Electron `safeStorage`) in `keys.bin` next to it. The app never shows a full key again, only the last 4 characters, and keys never go into reports, saved clients or logs.

## Develop
Needs Node.js 22.
```
npm install
npm install --prefix engine
npm start              # run the app
npm test               # engine tests + unit tests + Electron smoke test
npm run screenshots    # smoke test that also saves docs/screenshots/*.png
npm run dist           # Windows installer in dist/ (run on Windows; CI does this)
npm run pack:linux     # unpacked Linux build in dist/linux-unpacked (development only)
npm run test:packaged  # smoke test against the packaged app in dist/ (after dist or pack:linux)
npm run research       # accuracy project: collect real data (see research/README.md; not part of the app)
npm run icon           # rebuild build/icon.ico from assets/brand/seomena-icon.svg
```
On Linux the Electron smoke test runs itself under `xvfb-run`. Tests never call real sites or real AI APIs: they use local fixture servers and mocked responses.

The GitHub Actions workflow `windows-build.yml` runs on every push: `npm test`, `npm run dist`, uploads the installer, then runs the smoke test against the packaged app (reported, but it does not block the artifact).

## Layout
- `app/main.mjs`: window, menu, IPC handlers (all network and file work happens here). Every IPC input is validated; file paths come only from open and save dialogs.
- `app/preload.cjs`: the narrow `window.api` bridge.
- `app/backend/`: plain Node modules used by the handlers, unit-tested without Electron: `audit`, `lead`, `leadlog`, `reports`, `settings`, `validate`, `geo`, `tools`, `visibility`, `content` (Content editor: fetch, guidelines, score, fan-out, AI helpers, projects), `geolab`, `serp` (keyword top 10 check), `workspace` (client workspace, Home overview), `sync` (Claude sync folder: import and summaries), `gsc` (Search Console sign-in and analysis), `gsc-weekly` (one snapshot a week), `offsite` (facts from outside the website), and `strategy/` (intake, autocomplete, trends, site sampler, Anthropic client, score, off-site places, pipeline, report, `wiki` for Wikipedia and Open PageRank).
- `app/config/prices.mjs`: price list v3.1, frozen until 14 Jan 2027. Change prices only here.
- `app/renderer/`: HTML, CSS and JS for the screens (`app.js`, `offsite.js` (the card under an audit), `strategy.js`, `geo.js`, `toolbox.js`, `visibility.js`, `content.js`, `geolab-ui.js`, `kwdata.js`, `clients.js` (top bar and active client), `home.js`, `gsc.js`; strict Content-Security-Policy, no framework). The scripts share one global scope: `test/unit/renderer.test.mjs` fails if two of them declare the same top-level name or an element id repeats.
- `engine/`: SEO MENA Engine v2.2. The app calls the audit exactly like `engine/cli.mjs`. Additions: `runAudit` and `trackVisibility` / `askEngine` accept an optional `signal` to cancel (`engine/test/signal-test.mjs`); new modules for 2.1, each with its method in the file header: `text.js` (Arabic/English normalisation, light stemming, n-grams), `page.js` (main content and draft reader), `terms.js` (content model), `score.js` (Content Score), `fanout.js` (query fan-out coverage), `geolab.js` (GEO Lab simulation and statistics), `serp.js` (top 10 analysis and clusters), tested in `engine/test/content-test.mjs` and `engine/test/serp-test.mjs`. New in 2.2: `scoring.js` (points, the critical cap, which scores may be compared), `decode.js` (older Arabic encodings, pages without html or body tags), `phone.js` (phone numbers of the region in every spelling), `offsite.js` (findings from outside the website), tested in `engine/test/accuracy-test.mjs`, `rules-test.mjs`, `site-test.mjs`, `visibility-test.mjs` and `offsite-test.mjs`.
- `reference/lead-message.mjs`: the opener. The app imports it unchanged, so the text stays byte-identical to `fixtures/lead-openers.json`.
- `test/unit/`: opener fixtures, Maps parser, lead log, settings and key encryption, audit job, GEO check, toolbox, AI visibility (mocked AI APIs), workspace, Claude import and Search Console (`workspace.test.mjs`, fake Google).
- `test/fixtures/tools-site/`: small site for the toolbox tests (robots rules, hreflang pages, RSS feed).
- `test/fixtures/strategy/`: a client and two competitor sites for the strategy tests; `test/helpers/fake-net.cjs` fakes autocomplete, Google Trends, the Anthropic API, Serper, Open PageRank and Google (OAuth and Search Console). `engine/test/fixtures/content/`: five Arabic AC-maintenance pages and a complete draft for the Content editor and GEO Lab tests.
- `test/e2e/run-e2e.mjs`: Playwright `_electron` smoke test of every screen.
- `research/`: the accuracy project: evidence for every audit rule, a collector for real data and the measurements. Not part of the app or the installer. Tests: `test/unit/research*.test.mjs`, `test/e2e/run-collector.mjs`.

## Notes
- Reports open in a viewer window with JavaScript off. The Arabic/English switch in the reports works without JavaScript; use **Open in browser** in the viewer's menu for printing.
- The Toolbox does not include "fetch and render" (it needs Playwright and a browser download).
- AI visibility shows the number of calls before you run (questions × engines × runs). Each call is one answer with web search, billed by the provider; start small. The model and the time are saved with every answer; two runs with different models are not the same measurement.

## Lead check notes
- **Notes page** (since 0.6.0): after the owner says yes, tick what is missing on his Google page and press "Copy for the bot". Paste the line to our Telegram bot; it answers with his own page (seo-mena.com/g/CODE: each note, how to fix it, "do it for me" for 39 JOD) and a button that opens WhatsApp with the message. Only what the form shows or what you ticked goes in, because each note is a statement about his page. Three notes are enough for a first message.
- **Shop link** in the lead log copies the line for the assistant's trial link (`/link name | trade | phone`).
- The three steps use the templates in `docs/LEAD-MESSAGES.md`, in the order address, reviews, category, low rating, services and photos. The reviews step is always included (without the leader comparison when the lead already has the most reviews). If only two steps apply, a third "opening hours" step is added; its wording is ours, not from `LEAD-MESSAGES.md`, so review it.
- `leads.csv` has the spec columns plus `updated` (the date of the last status change), which drives the "sent today" counter and the soft warning above 30 a day, and `note` (since 0.5.0; what the lead said, shown under the name). Statuses: drafted, sent, skipped, replied, replied-yes, replied-no, client.
- The app never sends WhatsApp messages. "Open in WhatsApp" opens a `wa.me` link with the text ready; you press Send.

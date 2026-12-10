# SEO MENA Engine (desktop)

Windows desktop app for SEO MENA. It wraps our own SEO MENA Engine v2.0:

- **Audit**: crawl a site, score it, write the full and mini bilingual reports.
- **Client strategy**: one Run button turns the client intake into keyword research with a quality score, pillars and clusters (topical map), a content gap against competitors, zero-day topics, a third-party and expert plan, a content calendar and page briefs.
- **Lead check**: paste a Google Maps card, get the WhatsApp opener, the three steps and the price answer, and keep a lead log.
- **GEO check**: one page's AI-citation readiness (GEO-16 score, AutoGEO rules, GEO methods, manipulation risks), by URL or from a local `.html` file.
- **Toolbox**: keyword ideas (autocomplete), trending now (Google Trends), robots.txt tester, AI bot access, SERP preview, schema generator, review link, sitemap from CSV, hreflang, compare fetch, RSS, Knowledge Graph, algorithm update links.
- **AI visibility**: ask ChatGPT, Gemini, Perplexity and Claude the questions customers ask, several times each, and measure how often they name the client.
- **Reports** and **Settings** (API keys encrypted on the computer).

Screenshots of every screen are in [`docs/screenshots/`](docs/screenshots/).

## Install the app
1. On GitHub, open the **Actions** tab, then the latest **windows-build** run, and download the artifact `SEO-MENA-Engine-Setup` (it contains `SEO-MENA-Engine-Setup-<version>.exe`).
2. Run the installer. Windows SmartScreen warns because the app is not code-signed: click **More info**, then **Run anyway**.
3. Open **SEO MENA Engine** from the desktop or Start menu, go to **Settings** and add your API keys.

Which key does what:

| Key | Used by |
| --- | --- |
| PageSpeed Insights | Audit (optional PageSpeed mobile scores) |
| Places | Toolbox, Review link: search by business name (a Place ID works without it) |
| Knowledge Graph | Toolbox, Knowledge Graph |
| OpenAI, Gemini, Perplexity, Anthropic | AI visibility (one engine each; Claude uses the Anthropic key) |
| Anthropic | Client strategy (topical map, keyword checks, off-site plan, briefs). Model in Settings, default `claude-sonnet-5-5`. |

Every key has a **Test** button. Engines without a key are shown off on the AI visibility screen.

## Client strategy: data and honesty
The strategy run uses free sources only, checked on 9 Dec 2026:
- Keyword ideas: Google, YouTube and Bing autocomplete (real queries people type, most popular first). Answers are cached for 7 days in the app's data folder and asked at a gentle rate. Each query ends with a space so the sources suggest the next word instead of completing the last one, and a suggestion is kept only when it contains the seed's words ("شركة سيو" keeps "شركة سيو في عمان" and drops "شركة سيولة").
- Zero-day topics: Google Trends trending searches per country (public RSS, with approximate traffic).
- Competitors and the client: their sitemaps and pages (robots.txt is followed).
- Optional real data: the client's Search Console Queries export (CSV), and the latest AI visibility run for the same brand.

Free sources give no search volumes, no difficulty index and no competitor rankings. So demand and winnability are estimates, labelled as such, and the "gap" compares the topics each site publishes, not rankings. Score = (0.30 value + 0.25 demand + 0.25 winnability + 0.10 click safety + 0.10 relevance) / 5 x 100; GO from 70, MAYBE 50 to 69. Google News RSS is not used (its terms allow personal readers only). A typical run costs about $0.5 to $2 of Anthropic API and takes 5 to 20 minutes; the app shows the estimate before running.

## Shortcuts
Ctrl+1 to Ctrl+8 open the screens in sidebar order (Audit, Client strategy, Lead check, GEO check, Toolbox, AI visibility, Reports, Settings). **About and shortcuts** is at the bottom of the sidebar and in the Help menu.

## Where things are saved
- Reports folder: `%USERPROFILE%\Documents\SEO MENA Engine\reports` (change it in Settings).
  - Audits: `<host>-<YYYY-MM-DD>-report.html`, `-mini.html` and `.json`, the same as the command line.
  - AI visibility: `<brand>-ai-visibility-<YYYY-MM-DD>.html` and `.json`, the same as the command line (Arabic brand names are kept in the file name). A second run on the same day replaces that day's files.
  - Saved AI visibility clients: `visibility-configs\<brand>.json` (the engine's config format, so `node engine/cli.mjs visibility <file>` reads it too).
  - Client strategy: `<client>-strategy-<YYYY-MM-DD>.html` and `.json`, `<client>-keywords-<date>.csv` and `<client>-content-plan-<date>.csv` (open in Excel with Arabic intact). Saved client intakes: `clients\<client>.json` (and `<client>.gsc.json` for imported Search Console rows).
  - Lead log: `leads.csv` (opens in Excel with Arabic intact).
- GEO check **Export JSON**, the sitemap and the schema snippet are saved where you choose in a save dialog (it opens in the reports folder).
- Settings: `%APPDATA%\SEO MENA Engine\settings.json`. API keys are encrypted with Windows (Electron `safeStorage`) in `keys.bin` next to it. The app never shows a full key again, only the last 4 characters, and keys never go into reports, saved clients or logs.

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
npm run icon           # rebuild build/icon.ico from assets/brand/seomena-icon.svg
```
On Linux the Electron smoke test runs itself under `xvfb-run`. Tests never call real sites or real AI APIs: they use local fixture servers and mocked responses.

The GitHub Actions workflow `windows-build.yml` runs on every push: `npm test`, `npm run dist`, uploads the installer, then runs the smoke test against the packaged app (reported, but it does not block the artifact).

## Layout
- `app/main.mjs`: window, menu, IPC handlers (all network and file work happens here). Every IPC input is validated; file paths come only from open and save dialogs.
- `app/preload.cjs`: the narrow `window.api` bridge.
- `app/backend/`: plain Node modules used by the handlers, unit-tested without Electron: `audit`, `lead`, `leadlog`, `reports`, `settings`, `validate`, `geo`, `tools`, `visibility`, and `strategy/` (intake, autocomplete, trends, site sampler, Anthropic client, score, off-site places, pipeline, report).
- `app/config/prices.mjs`: price list v3.1, frozen until 14 Jan 2027. Change prices only here.
- `app/renderer/`: HTML, CSS and JS for the screens (`app.js`, `strategy.js`, `geo.js`, `toolbox.js`, `visibility.js`; strict Content-Security-Policy, no framework).
- `engine/`: SEO MENA Engine v2.0. The app calls it exactly like `engine/cli.mjs`. Two additions, both tested in `engine/test/signal-test.mjs`: `runAudit` and `trackVisibility` / `askEngine` accept an optional `signal` to cancel. Without a signal nothing changes.
- `reference/lead-message.mjs`: the opener. The app imports it unchanged, so the text stays byte-identical to `fixtures/lead-openers.json`.
- `test/unit/`: opener fixtures, Maps parser, lead log, settings and key encryption, audit job, GEO check, toolbox, AI visibility (mocked AI APIs).
- `test/fixtures/tools-site/`: small site for the toolbox tests (robots rules, hreflang pages, RSS feed).
- `test/fixtures/strategy/`: a client and two competitor sites for the strategy tests; `test/helpers/fake-net.cjs` fakes autocomplete, Google Trends and the Anthropic API.
- `test/e2e/run-e2e.mjs`: Playwright `_electron` smoke test of every screen.

## Notes
- Reports open in a viewer window with JavaScript off. The Arabic/English switch in the reports works without JavaScript; use **Open in browser** in the viewer's menu for printing.
- The Toolbox does not include "fetch and render" (it needs Playwright and a browser download).
- AI visibility shows the number of calls before you run (questions × engines × runs). Each call is one answer with web search, billed by the provider; start small.

## Lead check notes
- The three steps use the templates in `docs/LEAD-MESSAGES.md`, in the order address, reviews, category, low rating, services and photos. The reviews step is always included (without the leader comparison when the lead already has the most reviews). If only two steps apply, a third "opening hours" step is added; its wording is ours, not from `LEAD-MESSAGES.md`, so review it.
- `leads.csv` has the spec columns plus `updated` (the date of the last status change), which drives the "sent today" counter and the soft warning above 25 a day.
- The app never sends WhatsApp messages. "Open in WhatsApp" opens a `wa.me` link with the text ready; you press Send.

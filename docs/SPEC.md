# SEO MENA Engine desktop app: specification (v1)

Owner: Abdelrahman (SEO MENA). Written 5 Dec 2026. English UI. Windows 10/11 x64.

## 1. Purpose
Today the engine is a command-line tool (`engine/cli.mjs`). The app puts all of it behind one window so Abdelrahman can:
1. audit a prospect's or client's website and send the report,
2. turn a Google Maps listing into the exact WhatsApp opener and follow-up we use,
3. check one page for AI-citation readiness (GEO) and use the technical toolbox,
4. measure a client's visibility in AI answers (ChatGPT, Gemini, Perplexity, Claude).

## 2. Architecture
```
app/
  main.mjs          Electron main (ESM): window, menu, IPC handlers, settings, file paths
  backend/          pure Node modules called by IPC handlers (no Electron imports, so they are unit-testable)
    audit.mjs       wraps engine runAudit + renderReport + summarize; progress + cancel
    lead.mjs        opener / steps / offer generator + Google Maps text parser
    geo.mjs         wraps engine tools.geoCheck
    tools.mjs       wraps the toolbox functions
    visibility.mjs  wraps engine trackVisibility + renderVisibility
    reports.mjs     list / open / delete reports in the reports folder
    settings.mjs    JSON settings + encrypted keys (safeStorage is injected from main)
  preload.cjs       contextBridge: window.api.{audit, lead, geo, tools, visibility, reports, settings, shell}
  renderer/         index.html, app.js, style.css, fonts/ (Readex Pro), img/
build/icon.ico      generated from assets/brand/seomena-icon.svg (16, 24, 32, 48, 64, 128, 256 px)
.github/workflows/windows-build.yml   builds the NSIS installer on windows-latest, uploads it as an artifact
```
- Engine calls run in the main process with `env = { runtime: 'node', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), headers: { 'user-agent': 'Mozilla/5.0 (compatible; SEOMENAEngine/<version>)', 'accept-language': 'ar,en;q=0.8' }, log }` exactly like `engine/cli.mjs`.
- Long jobs (audit, visibility) stream progress to the renderer over an IPC channel (`job:progress` with `{jobId, line, pct?}`) and can be cancelled (AbortController; add an optional `signal` to the engine if needed, with a test).
- Only one audit and one visibility run at a time; the UI shows "running" state and disables the Run button.

## 3. Files and settings
- Reports folder: default `%USERPROFILE%\Documents\SEO MENA Engine\reports` (changeable in Settings). File names as in the CLI: `<host>-<YYYY-MM-DD>-report.html`, `-mini.html`, `.json`; visibility: `<brand>-ai-visibility-<date>.html/.json`.
- Lead log: `leads.csv` in the reports folder (date, business, phone, search, rank, rating, reviews, issue, status, then `updated` and, since 0.5.0, `note`). Status values: drafted, sent, skipped, replied, replied-yes, replied-no, client.
- Client workspaces (0.5.0): `reports/workspace/<client>.json` (keyword plan, page plan, audits and metrics over time, last Search Console snapshot). Claude sync folder: `<Desktop>/website/claude-sync` or `Documents/SEO MENA Engine/claude-sync` with `inbox/` and `outbox/`. Formats in `docs/PLAN-M8.md`.
- Settings file: `userData/settings.json`. Keys stored encrypted (`safeStorage.encryptString`) in a separate `userData/keys.bin`; the renderer never receives a full key back, only "set / not set" and the last 4 characters.
- Defaults: max pages 40, PageSpeed on, WhatsApp number for report buttons `962794455040`, visibility runs 3.

## 4. Screens
Left sidebar with the logo at the top and these items, grouped since 0.5.0: Home; Research (Client strategy, Keyword research); Write (Content editor, GEO Lab); Check (Audit, GEO check, AI visibility, Search Console); Sell (Lead check); Library (Reports, Toolbox, Settings). A top bar shows the active client (switcher), its site, a waiting-import chip and the Search Console status. The window remembers size and last screen; a new install opens on Home.

### 4.0 Home (M8, app 0.5.0)
- For the active client: KPIs (site health with the audit date and source, Search Console impressions with clicks and change, average position, keyword plan GO count, saved content), next steps (each with the button that does it), the page plan (week, page, keyword, status To do / In progress / Done, Write and Top 10), the keyword plan, a Search Console card, history charts (audit score and every saved metric), saved Content editor projects, the lead pipeline (by status, sent today and in 7 days, answered), the sync folder.
- Import banner when Claude left a file in the inbox: Preview (what would change), then Import. Edit details (website, Search Console property, other names), Copy summary for Claude.
- Empty state: a short welcome with two ways to start (add a client in Client strategy, import a file from Claude).
- The audit history draws one line only through scores that may be compared (0.7.0); older or imported ones are listed without a line.

### 4.1 Audit
- Inputs: website (domain or URL), max pages (10 to 200), PageSpeed on/off (needs the PSI key; if none, show a note and run without it), WhatsApp number for the report button.
- Run shows a live log (the engine's `log` lines) and a progress bar (pages fetched / max).
- Result card: overall score /100 and grade, the category scores (tech, onpage, content, local, ai, geo, speed), GEO-16 average and pages above the bar, PageSpeed numbers if present, the top 5 fixes (severity + English text + page count), the serious ones first, then what costs the most points, then what is quickest.
- Buttons: Open full report, Open mini report (opens in an in-app viewer window with a "Open in browser" button), Show in folder, Copy WhatsApp summary (short Arabic text: score, 3 top fixes in plain words; no link), Re-run.
- Score (0.7.0, engine 2.2): about the website only, 100 minus the points of every finding. A website whose home page cannot be read stops the audit with the reason. When most pages cannot be read there is no score ("—"), nothing is called missing and "Copy WhatsApp summary" is off. The summary says "on Google" only when all three findings have to do with Google by Google's own pages. When speed was not measured the result, both reports, the shared text and the report list say so. A critical finding holds the score at 40 or less; a high one about the website itself (not its speed) on a quarter of the pages or more holds it at 74 or less; low findings together take at most 15 points. Every audit saves its rule set, its parts and how far it read; only scores with the same rule set, the same parts and the same reach (same page limit, or both read the whole website) are compared or drawn in one line.
- Card "Off the website" (0.7.0) under the result, also opened with a button next to a full report in Reports: business names; the Google profile (exists, claimed, name, main category, phone, website, hours, photos); reviews (number, rating, answers) beside up to 5 competitors; directories (there or not, address of the page); up to 5 main searches. Typed by a person who looked at the public profile: Google Maps is not scraped. "Read the directory pages" follows robots.txt and compares name and phone. "Read the map results" asks Serper's list of places for the first three on Google's map (its results page holds no map box any more, checked on 25 Dec 2026). Saved per website in `reports/offsite/<host>.json` with a date for every block. Findings (`engine/src/offsite.js`) are "to fix", "noted", "OK" or "not measured", each with its date and where it comes from, and never change the score.

### 4.2 Lead check (Google Maps)
Purpose: produce the first WhatsApp message and the follow-ups exactly as in `docs/LEAD-MESSAGES.md`.
- "Paste from Google Maps" box: the user pastes the text of a business card copied from Google Maps (name, rating like `4.8`, review count like `(54)`, category, address, plus code like `XWHC+JV`, phone like `+962 7 9833 5584` or `07 9833 5584`). A parser fills the form; the user can correct every field.
- Form: search phrase (Arabic, as typed on Maps, e.g. «شركات نقل عفش»), business name, Maps rank, rating, reviews, most reviews among the first 20 results (leader), leader label («أعلى محل بنفس البحث» / «أعلى شركة بنفس البحث» / custom) and its gender (عنده / عندها), audience (customers / parents), issue (none, plus code + code, no street address, coordinates, Unnamed Road, main category mismatch + category + what customers search for), WhatsApp number.
- Output 1, Opener: from `leadOpener()`; read-only Arabic text box (RTL), character count, Copy, "Open in WhatsApp" (`wa.me/<number>?text=` via `shell.openExternal`). A red warning if the text contains a link, a price, «اتصال» / «نتصل», or a phone number.
- Output 2, Three steps (after the owner says yes): built from the same inputs using the templates in `docs/LEAD-MESSAGES.md` (address, reviews, category, low rating, photos and services), ending with the 39 JOD offer line. Editable before copying.
- Output 3, Price answer: the standard answer when an owner asks the price.
- Output 0 (since 0.6.0), Notes page: `notesLine()` builds `/notes name | trade | phone | notes` for the Telegram bot of seo-mena.com 4.9.0 or newer, from the address or category issue, the review counts and the ticked chips (services, photos, hours, replies, website, service areas, phone, name, two pages, description). The words are the ones `worker/lib/shop/noteslib.js` of the website understands. The app sends nothing itself.
- Save to lead log (`leads.csv`) with status "drafted"; a small table below shows the last 20 leads and lets the user change status.
- Daily counter: openers marked "sent" today; show a soft warning above 30 a day (protects the WhatsApp number).

### 4.3 GEO check
- Input: a URL, or "Open .html file". Output: GEO-16 score G and pillars hit (bar: G ≥ 0.70 and ≥ 12 pillars), a table of the 16 pillars with band 0 to 3, AutoGEO rules (✓ / ✗ / ·), GEO method metrics (quotes, statistics, sources, average sentence length, keyword stuffing, words), risks with samples, top fixes. Export JSON.

### 4.4 Toolbox
Tabs, each a small form calling the engine function and showing the result as a table or text:
robots tester (`robotsTest`), AI bots access (`aiBotAccess`), SERP preview (`serpPreview`, draw the Google snippet with the pixel widths), schema generator (`makeSchema`: type dropdown, JSON editor, copy the `<script type="application/ld+json">` block, list missing fields), review link (`reviewLink`: place ID, or name + city with the Places key), sitemap from CSV (`makeSitemap`: pick a CSV, save sitemap.xml), hreflang (`hreflangTest`), compare fetch (`compareFetch`), RSS (`parseFeed`), Knowledge Graph (`kgSearch`, needs key), algorithm update links (`LINKS`). Hide `renderCompare` (needs Playwright).

### 4.4a Content editor (M7, app 0.4.0)
- Setup: keyword, country, competitor URLs (3 to 20, or "Get Google top 10" with the optional Serper key), questions people ask. Build guidelines runs as a job with a log; pages blocked by robots.txt, failing or under 80 words are listed with the reason and left out.
- Editor: title, meta description, optional URL, and the draft (markdown-lite: `#` headings, lists, quotes, images, links). Import from URL, Export HTML, Copy, Save project (`reports\content\*.json`), load a saved project.
- Side panel, live while typing: Content Score (0.6 × SEO + 0.4 × AI search), the two halves, competitor average and top 3, Spearman ρ of score vs rank; tabs Terms (count ranges, green/yellow/red), Structure, Facts (fact topics, AI answer facts: labels only), Fan-out (sub-queries answered, partly, not; competitor coverage), Questions, Competitors (leave-one-out scores).
- Method and formulas: `docs/PLAN-M7.md`.

### 4.4b GEO Lab (M7)
- Inputs: the query; your page as a live URL or the Content Editor draft; optionally the draft as version B; the competitor pages from the Content Editor or pasted URLs (up to 7); runs per version (default 8). The call count, tokens and cost show before running.
- Output: cited in (Wilson 95% interval), share of the answer (pawc), fair share, cited first, the paired difference B − A (bootstrap 95% interval, sign test), by-position table, competitors' share, example answers, the estimand. Report `<query>-geolab-<date>.html/.json`, listed in Reports.

### 4.4c Keyword research (M7 in the Toolbox; its own screen since 0.5.0)
- Top 10 check (Serper key; Open PageRank key for difficulty): up to 20 keywords; difficulty estimate 0 to 100, intent, SERP features, what ranks, weak spots, your position, clusters by shared URLs (2+ to 4+), the top 10 per keyword with Open in Content Editor.
- Wikipedia interest per keyword (12 months), most read in Jordan last month, domain strength (Open PageRank).
- Tabs Keyword ideas (autocomplete) and Trending now (Google Trends) moved here from the Toolbox.

### 4.4d Search Console (M8)
- Settings: OAuth client ID (Desktop app, created by the user), optional client secret under API keys, Connect / Cancel / Disconnect. Sign-in in the system browser with a loopback redirect and PKCE; scope `webmasters.readonly`; refresh token encrypted like the keys.
- Screen: property (the active client's is chosen), period 7 / 28 / 90 days ending 3 days ago, country; totals with the change against the period before; daily impressions and clicks; quick wins (positions 4 to 20 with 5+ impressions; page-1 results with a click rate under half the expected one); top queries and pages with Write, GEO Lab and Top 10; "Use these queries in the Client strategy" (90 days).
- Weekly snapshot (0.7.0): 20 seconds after the start, after a sign-in and every 6 hours while the app is open, each client whose last snapshot is 7 days old gets a new one (`reports/search-console/<client>/<last day>.json`, 28 days). On by default, switch in Settings; Home shows the date of the last one. Nothing runs when the app is closed.

### 4.5 AI visibility
- Client config form: brand name, aliases (one per line, Arabic and English), domain, competitors (name + aliases), questions (one per line, Arabic or English), engines (checkbox per engine; disabled with "add key in Settings" when its key is missing), runs (1 to 10, default 3), models (advanced; defaults from `ENGINES`).
- Before running, show the call count and a cost note: questions × engines × runs calls.
- Run with live log; result: mention rate with 95% interval, share of AI voice, average rank, site cited rate, per-engine and per-question tables, top cited domains, "gap" sources. Buttons: Open HTML report, Show in folder.
- Every answer is saved with the model that gave it and the time (0.7.0). An empty answer is an error, not "brand not named".
- Save / load configs per client as JSON in `reports/visibility-configs/`.

### 4.6 Reports
Table of everything in the reports folder (newest first): date, site or brand, type (full, mini, visibility), score. Actions: open, show in folder, delete (to the Recycle Bin with `shell.trashItem`, after a confirm).

### 4.7 Settings
Reports folder; PageSpeed key; Places key; Knowledge Graph key; OpenAI, Gemini, Perplexity, Anthropic keys and model names; WhatsApp number used in reports; default max pages; prices (from the config file, read-only display with the "frozen until 14 Jan 2027" note). Each key field: Save, Clear, and a "Test" button that makes one cheap call and shows OK or the error text.

## 5. Look and feel
- Light theme, white background, ink `#0B1220`, blue `#0057FF` for primary buttons and active nav, greys for borders. Font: Readex Pro (bundled, see `docs/BRAND.md`). 8 px spacing grid, 10 px radius cards.
- Score colours: 85+ green, 60 to 84 amber, below 60 red; always show the number, not colour alone.
- Arabic text boxes `dir="rtl"`, everything else LTR. No emojis in the UI.
- App and window title: "SEO MENA Engine". About box: version, engine version, link to seo-mena.com.

## 6. Security
- `contextIsolation`, `sandbox`, no `nodeIntegration`, CSP `default-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'` in the renderer (network is main-process only).
- Validate every IPC input (URL must be http/https; numbers in range; file paths only from dialogs).
- External links open in the default browser via `shell.openExternal`, only for https and `wa.me`.
- Report viewer window: no preload, `sandbox: true`, `javascript: false` is acceptable if the reports render without JS.

## 7. Packaging
- `npm run dist` → electron-builder, target `nsis` x64, `oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: true`, desktop + Start menu shortcuts, icon `build/icon.ico`, artifact name `SEO-MENA-Engine-Setup-${version}.exe`.
- GitHub Actions `windows-build.yml`: on push to `main` and on tags `v*`: checkout, setup Node 22, `npm ci`, `npm test`, `npm run dist`, upload `dist/*.exe` as an artifact (and attach to the GitHub Release for tags).
- The installer is not code-signed; the README must explain the Windows SmartScreen prompt ("More info" → "Run anyway").

## 8. Acceptance tests
1. `cd engine && npm test` passes unchanged.
2. Lead generator: every case in `fixtures/lead-openers.json` gives exactly `expectedOpener`.
3. Maps parser: unit tests with at least 6 pasted samples (Arabic and English Maps UI, with and without plus code, with `+962` and `07` phone formats).
4. Audit IPC handler: runs against a local static server serving a small test site (reuse `engine/test` fixtures) and writes the three report files.
5. Electron smoke test (Playwright `_electron`, xvfb on Linux): app opens, every sidebar screen renders without console errors, the Lead check produces the fixture text for case `lead-01`.
6. Screenshots of every screen saved to `docs/screenshots/` and reviewed.
7. GitHub Actions run on windows-latest produces the `.exe` artifact.

## 9. Milestones
- M1: Electron skeleton, sidebar, Settings (keys encrypted), Reports screen, Audit screen with progress and report buttons.
- M2: Lead check (parser, opener, steps, price answer, lead log, WhatsApp button).
- M3: GEO check and Toolbox.
- M4: AI visibility.
- M5: Icon, installer, GitHub Actions build, README, screenshots.
- M6: Client strategy (keyword research, topical map, gap, briefs).
- M7: Content editor, GEO Lab, keyword data (engine 2.1, app 0.4.0). See `docs/PLAN-M7.md`.
- M8: Home, grouped sidebar and client switcher, linked screens, Keyword research screen, Search Console, Claude sync folder (import and summaries), lead log statuses, notes and filter (app 0.5.0). See `docs/PLAN-M8.md`.
- M9: accuracy (engine 2.2, app 0.7.0): rules after their sources, comparable scores, winnability from who holds the real first page, off the website, weekly Search Console snapshot. Evidence, data and measurements: `research/`.

## 10. Out of scope for v1
Auto-update, code signing, WhatsApp automation, scraping Google Maps, multi-user accounts, cloud sync (the Claude sync folder is a local folder), macOS build.

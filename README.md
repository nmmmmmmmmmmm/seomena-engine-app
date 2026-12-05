# SEO MENA Engine (desktop)

Windows desktop app for SEO MENA: website audits with bilingual reports and a Google Maps lead check that writes our WhatsApp openers. Coming next: GEO page check, technical SEO toolbox and AI visibility tracker (milestones M3 and M4).

## Install the app
1. On GitHub, open the **Actions** tab, then the latest **windows-build** run, and download the artifact `SEO-MENA-Engine-Setup` (it contains `SEO-MENA-Engine-Setup-<version>.exe`).
2. Run the installer. Windows SmartScreen warns because the app is not code-signed: click **More info**, then **Run anyway**.
3. Open **SEO MENA Engine** from the desktop or Start menu, go to **Settings** and add your API keys (PageSpeed first).

## Where things are saved
- Reports: `%USERPROFILE%\Documents\SEO MENA Engine\reports` (change it in Settings). Audit files: `<host>-<YYYY-MM-DD>-report.html`, `-mini.html` and `.json`, the same as the command line.
- Lead log: `leads.csv` in the reports folder (opens in Excel with Arabic intact).
- Settings: `%APPDATA%\SEO MENA Engine\settings.json`. API keys are encrypted with Windows (Electron `safeStorage`) in `keys.bin` next to it. The app never shows a full key again, only the last 4 characters.

## Develop
Needs Node.js 22.
```
npm install
npm install --prefix engine
npm start              # run the app
npm test               # engine tests + unit tests + Electron smoke test
npm run screenshots    # smoke test that also saves docs/screenshots/*.png
npm run dist           # Windows installer in dist/ (run on Windows; CI does this)
npm run icon           # rebuild build/icon.ico from assets/brand/seomena-icon.svg
```
On Linux the Electron smoke test runs itself under `xvfb-run`.

## Layout
- `app/main.mjs`: window, menu, IPC handlers (all network and file work happens here).
- `app/preload.cjs`: the narrow `window.api` bridge.
- `app/backend/`: plain Node modules used by the handlers (`audit`, `lead`, `leadlog`, `reports`, `settings`, `validate`), unit-tested without Electron.
- `app/config/prices.mjs`: price list v3.1, frozen until 14 Jan 2027. Change prices only here.
- `app/renderer/`: HTML, CSS and JS for the screens (strict Content-Security-Policy, no framework).
- `engine/`: SEO MENA Engine v2.0. The app calls it exactly like `engine/cli.mjs`. One addition: `runAudit` accepts an optional `signal` to cancel (tested in `engine/test/signal-test.mjs`).
- `reference/lead-message.mjs`: the opener. The app imports it unchanged, so the text stays byte-identical to `fixtures/lead-openers.json`.
- `test/unit/`: opener fixtures, Maps parser, three steps, price answer, lead log, settings and key encryption, audit job against a local static server.
- `test/e2e/run-e2e.mjs`: Playwright `_electron` smoke test.

## Lead check notes
- The three steps use the templates in `docs/LEAD-MESSAGES.md`, in the order address, reviews, category, low rating, services and photos. The reviews step is always included (without the leader comparison when the lead already has the most reviews). If only two steps apply, a third "opening hours" step is added; its wording is ours, not from `LEAD-MESSAGES.md`, so review it.
- `leads.csv` has the spec columns plus `updated` (the date of the last status change), which drives the "sent today" counter and the soft warning above 25 a day.
- The app never sends WhatsApp messages. "Open in WhatsApp" opens a `wa.me` link with the text ready; you press Send.

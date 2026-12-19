# SEO MENA Engine desktop app

A Windows desktop app (Electron, NSIS installer) that wraps our own website audit engine and adds a Google Maps lead check for WhatsApp outreach. One user: Abdelrahman, owner of SEO MENA (seo-mena.com), a small SEO / GEO agency serving Amman, Jordan. He works remotely from Lithuania.

Read `docs/SPEC.md` before writing code. It is the source of truth for screens, behaviour and acceptance tests.

## Repo layout
- `engine/`: SEO MENA Engine v2.1 (Node 18+ ESM, one dependency: `linkedom`). Treat it as a library. Do not rewrite it. Small, tested changes are fine when the app needs them (for example a progress callback or a cancel signal); new modules are fine when they have tests and their method in the file header (2.1 added `text`, `page`, `terms`, `score`, `fanout`, `geolab`, `serp`). Keep `cd engine && npm test` passing.
- `reference/lead-message.mjs`: reference implementation of the WhatsApp opener. It matches all 25 real openers sent on 2 Dec 2026. Port it or import it, but the output must stay byte-identical on `fixtures/lead-openers.json`.
- `docs/LEAD-MESSAGES.md`: the message rules and the follow-up templates (Arabic).
- `docs/BRAND.md` and `assets/`: colours, fonts (Readex Pro, OFL), logo and icon.
- `app/` (you create it): Electron main, preload and renderer.

## Stack decisions (already made)
- Electron, latest stable. Main process in ESM (`app/main.mjs`), preload in CommonJS (`app/preload.cjs`), renderer in plain HTML/CSS/JS (no framework needed; a small one is fine if it clearly helps).
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, a strict Content-Security-Policy, and a narrow `window.api` exposed through `contextBridge`. All network calls run in the main process.
- Packaging with electron-builder: Windows x64, NSIS, per-user install, desktop and Start menu shortcuts, product name "SEO MENA Engine", appId `com.seomena.engine`. The icon is built from `assets/brand/seomena-icon.svg`.
- Claude Code runs on Linux, so the final installer is built by a GitHub Actions workflow on `windows-latest` that uploads the `.exe` as an artifact. Linux builds are for development and tests only.

## Rules that come from the business (do not break)
- UI language: English. Arabic text (WhatsApp messages, report content, business names) must render right-to-left (`dir="auto"` / `dir="rtl"`) in Readex Pro.
- API keys (PageSpeed, Places, Knowledge Graph, OpenAI, Gemini, Perplexity, Anthropic, Serper, Open PageRank) and the Google OAuth client secret are entered by the user in Settings, stored encrypted with Electron `safeStorage`, never logged, never written into reports or test fixtures, never committed. The same goes for the Google refresh token from the Search Console sign-in. The user signs in to Google in their own browser; the app never asks for a Google password.
- The Claude sync folder (`inbox/`, `outbox/`) and client workspaces never hold keys, tokens or phone numbers (outbox summaries leave phones out). Imports change nothing until the user presses Import.
- Never store or display a payment alias, bank detail or password anywhere in the app.
- WhatsApp: the app only prepares text and opens a `wa.me` link; the user presses Send. No automation of WhatsApp, no bulk sending.
- First WhatsApp message to a lead: no links, no prices, no promise of calls ("no calls": the owner cannot take phone calls). Never promise rankings. Never suggest fake reviews, review gating or gifts for reviews.
- Prices (v3.1, frozen until 14 Jan 2027): Google profile setup 39 JOD once; Local 200 JOD a month (160 for the first 3 months); Growth 350; Complete 500; no yearly contract. Keep them in one config file so they are easy to change after 14 Jan 2027.

## How to work
- Small commits, one milestone at a time (see `docs/SPEC.md`, Milestones). After each milestone: run all tests, take screenshots of the screens you touched (Playwright `_electron` with xvfb, or Chromium against the renderer with a mocked `window.api`) and look at them before calling it done.
- Write tests next to the code: unit tests for the lead generator and the Maps-text parser, integration tests for the IPC handlers against `engine/test` fixtures (start a local static server; do not hit real sites in tests).
- Keep the README at the repo root current: install, run (`npm start`), test (`npm test`), build (`npm run dist`), where reports are saved.

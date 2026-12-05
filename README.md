# SEO MENA Engine (desktop)

Windows desktop app for SEO MENA: website audits with bilingual reports, a Google Maps lead check that writes our WhatsApp openers, a GEO (AI-citation) page check, a technical SEO toolbox and an AI visibility tracker.

Status: starter kit (5 Dec 2026). The app itself is built with Claude Code from the instructions in `CLAUDE.md` and `docs/SPEC.md`. Start with `docs/FIRST-PROMPT.md`.

## What is here
- `engine/`: SEO MENA Engine v2.0 (command line, Node 18+). `cd engine && npm install && npm test`.
- `reference/lead-message.mjs` + `fixtures/lead-openers.json`: the WhatsApp opener logic and its test cases.
- `docs/`: spec, message rules, brand, first prompt.
- `assets/`: logo, icon, Readex Pro fonts.

## Install the finished app (after Claude Code builds it)
1. Open the repo on GitHub, Actions tab, latest "windows-build" run, download the artifact `SEO-MENA-Engine-Setup-<version>.exe`.
2. Run it. Windows SmartScreen will warn because the app is not code-signed: click "More info", then "Run anyway".
3. Open SEO MENA Engine from the desktop icon, go to Settings and add your API keys (PageSpeed first).

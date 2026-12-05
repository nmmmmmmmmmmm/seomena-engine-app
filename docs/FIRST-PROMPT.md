# First prompt for Claude Code

Paste this as the first message in a new Claude Code session on this repo.

---

Build the SEO MENA Engine desktop app described in this repo.

Read these first, in order: `CLAUDE.md`, `docs/SPEC.md`, `docs/LEAD-MESSAGES.md`, `docs/BRAND.md`, then skim `engine/README.md` and `engine/cli.mjs` (the app must call the engine the same way the CLI does).

Then:
1. Run `cd engine && npm install && npm test` and confirm the baseline passes.
2. Write a short plan for milestones M1 and M2 from `docs/SPEC.md` (files you will create, IPC channels, tests). Keep it under one screen, then start building without waiting for me.
3. Build M1 (Electron skeleton, sidebar, Settings with encrypted keys, Reports screen, Audit screen with live progress and report buttons) and M2 (Lead check: Google Maps paste parser, opener, three steps, price answer, lead log, Open in WhatsApp).
4. Tests: the lead generator must reproduce every `expectedOpener` in `fixtures/lead-openers.json` exactly; add parser tests; add an audit IPC test against a local static server; add a Playwright `_electron` smoke test (use xvfb). Run them all.
5. Take screenshots of every screen you built, look at them, fix what looks wrong, and save them in `docs/screenshots/`.
6. Add `.github/workflows/windows-build.yml` now (spec section 7) so every push builds the Windows installer as an artifact.
7. Commit after each milestone with a clear message. At the end, tell me in a few lines what works, what is left (M3 to M5), and anything you had to decide that I should know.

Rules: English UI; Arabic text right-to-left in Readex Pro; never log or commit API keys; the app never sends WhatsApp messages itself (it only opens a wa.me link); keep the engine's tests passing.

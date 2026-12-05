# Plan: M1 and M2

## Files
- `app/main.mjs`: window (remembers size and last screen), menu with About, IPC handlers, report viewer window.
- `app/preload.cjs`: `window.api.{app, settings, audit, reports, lead, shell, on}`.
- `app/backend/settings.mjs`: `settings.json` + keys encrypted in `keys.bin` (safeStorage injected); renderer only gets set/not set + last 4.
- `app/backend/audit.mjs`: `runAuditJob({site, maxPages, psi, psiKey, whatsapp, outDir, signal, onProgress})`; same env and file names as `engine/cli.mjs`.
- `app/backend/reports.mjs`: list (newest first, type, score from JSON), trash.
- `app/backend/lead.mjs`: re-exports `leadOpener` from `reference/lead-message.mjs`, plus `parseMapsText`, `leadSteps`, `priceAnswer`, `checkOpener` (link, price, call words, phone), `waLink`.
- `app/backend/leadlog.mjs`: `leads.csv` read / append / set status / sent today.
- `app/backend/validate.mjs`: IPC input checks.
- `app/config/prices.mjs`: v3.1 prices, frozen until 14 Jan 2027.
- `app/renderer/`: `index.html`, `app.js`, `style.css`, fonts, logo. Strict CSP.
- `engine/src/engine.js`: small change, optional `signal` in `runAudit` (cancel), with `engine/test/signal-test.mjs`.

## IPC channels
- `app:info`, `app:setScreen`
- `settings:get`, `settings:set`, `settings:setKey`, `settings:clearKey`, `settings:testKey`, `settings:chooseFolder`
- `audit:start` → jobId, `audit:cancel`; events `job:progress {jobId, line, pct}`, `job:done {jobId, result | error}`
- `reports:list`, `reports:view`, `reports:openExternal`, `reports:showInFolder`, `reports:delete`
- `lead:parse`, `lead:generate`, `lead:save`, `lead:list`, `lead:setStatus`
- `shell:openWhatsApp`, `shell:openExternal` (https and wa.me only)

## Tests
- `test/unit/lead-openers.test.mjs`: all 11 fixture cases byte-identical; steps, price answer, warnings.
- `test/unit/maps-parser.test.mjs`: 8 pasted samples (Arabic and English UI, plus code or not, +962 and 07).
- `test/unit/settings.test.mjs`: keys encrypted on disk, never returned in full.
- `test/unit/audit-ipc.test.mjs`: local static server, writes the 3 report files, progress and cancel.
- `test/e2e/run-e2e.mjs`: Playwright `_electron` under xvfb: every screen renders with no console errors, lead-01 text, screenshots to `docs/screenshots/`.

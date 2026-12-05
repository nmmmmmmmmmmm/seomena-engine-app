# Plan: M3, M4 and M5

Branch `feature/m3-m5`, from `feature/m1-m2-desktop-app`.

## M3: GEO check and Toolbox
Files
- `app/backend/geo.mjs`: `geoCheckUrl(url)`, `geoCheckHtml(html, name)`, `readHtmlFile(path)` (only `.html`/`.htm`, up to 5 MB) and `geoView(result)` (labels for the 16 pillars, 14 AutoGEO rules and the method metrics). Calls the engine's `tools.geoCheck` the same way `engine/cli.mjs` does.
- `app/backend/tools.mjs`: one wrapper per tool (`robots`, `aiBots`, `serp`, `serpFromUrl`, `schema`, `reviewLink`, `sitemap`, `hreflang`, `compare`, `rss`, `kg`, `links`), plus the schema templates and the list of robots user agents. `renderCompare` stays hidden (needs Playwright).
- `app/main.mjs`, `app/preload.cjs`: new handlers and `window.api.geo`, `window.api.tools`, `window.api.files`.
- `app/renderer/`: GEO check screen and Toolbox screen (one tab per tool).

IPC channels
- `geo:check {url}`, `geo:checkFile` (open dialog in main), `geo:export {result}` (save dialog).
- `tools:robots {url, ua}`, `tools:aiBots {url}`, `tools:serp {title, desc, url}`, `tools:serpFromUrl {url}`, `tools:schemaTypes`, `tools:schema {type, json}`, `tools:reviewLink {placeId | query}` (Places key from Settings), `tools:sitemapFromFile` (open dialog), `tools:hreflang {url}`, `tools:compare {url}`, `tools:rss {url}`, `tools:kg {query}` (Knowledge Graph key from Settings), `tools:links`.
- `files:saveText {kind, content, name}`: save dialog for `sitemap` (.xml), `geo` (.json), `schema` (.json / .html snippet). Kind decides the file type; the renderer cannot choose a path.

Tests
- `test/unit/geo.test.mjs`: good and bad fixture pages by file and by URL (local server); view model labels; file type and size limits.
- `test/unit/tools.test.mjs`: a fixture site with robots rules, hreflang pages, an RSS feed and bot-specific responses; SERP, schema, sitemap, review link (Place ID; Places search and Knowledge Graph with a mocked `fetch`, keys never in results).
- E2E: GEO check by URL (good and bad page), Toolbox robots, SERP, schema, sitemap (dialogs stubbed), screenshots.

## M4: AI visibility
- Engine: `trackVisibility` and `askEngine` accept an optional `signal` (cancel); test added to `engine/test/signal-test.mjs`.
- `app/backend/visibility.mjs`: `normalizeConfig` (validation), `estimate`, `runVisibilityJob` (progress, cancel, writes `<brand>-ai-visibility-<date>.html/.json` like the CLI), `resultCard`, configs in `reports/visibility-configs/` (`list`, `save`, `load`, `delete`). Keys come from Settings only (engine `claude` uses the Anthropic key) and never reach files.
- IPC: `visibility:start`, `visibility:cancel`, `visibility:configs`, `visibility:saveConfig`, `visibility:loadConfig`, `visibility:deleteConfig`; progress and done on the existing `job:progress` / `job:done` events.
- Tests: unit with mocked AI APIs (answers, mention rate, files, no key in files, cancel); E2E with the main-process `fetch` mocked.

## M5: Polish
- Remove the "Soon" labels; README, docs and screenshots current; About box; keyboard shortcuts for the sidebar (Ctrl+1 to Ctrl+7).
- Packaging check: `npm run pack:linux` and the E2E against the packaged app; electron-builder `files` include everything the new screens need.
- Push and check the Windows build.

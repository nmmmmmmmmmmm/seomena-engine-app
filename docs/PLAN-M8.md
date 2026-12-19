# M8: Home, linked screens, Search Console and the Claude sync folder (app 0.5.0, engine 2.1.0)

Goal (19 Dec 2026): "make the interface better and the data connected". Four parts, built in this order:
1. **Link the screens.** One client at a time. Keywords and briefs from the Client strategy open in Keyword research, the
   Content editor and the GEO Lab with one click; the Content editor sends its draft to the GEO Lab; results land in Reports
   and on Home. No re-typing.
2. **Bring in the Claude project's data.** The keyword plan, the page plan, past audits and figures, and the lead batches
   built in Claude chats import into the app.
3. **Live Google data.** Search Console sign-in from the app (read-only), with a one-time Google Cloud OAuth client that the
   user creates.
4. **Send results back.** Every saved result also leaves a short summary in a folder Claude can read.

Interface: a Home dashboard, a sidebar grouped Research / Write / Check / Sell / Library, a client switcher in a top bar, and
cleaner cards and empty states. The engine did not change (2.1.0).

## What was built

| Part | What it does | Code |
| --- | --- | --- |
| Home | Where the active client stands: site health, Search Console impressions, average position, keyword plan, content; next steps; the page plan with statuses; the keyword plan; Search Console; history charts; saved content; the lead pipeline; the sync folder | `backend/workspace.mjs` (`clientOverview`), `renderer/home.js` |
| Client switcher | The top bar picks the active client. Screens fill their empty fields from it (site, brand, other names, competitors, country) and never overwrite what the user typed | `renderer/clients.js`, `clients:*` handlers |
| Keyword research | Its own screen (was three Toolbox tabs): top 10 check, keyword ideas, trending now | `renderer/kwdata.js`, `index.html #screen-keywords` |
| Search Console | Sign-in, property, period and country; totals against the period before; daily charts; quick wins; top queries and pages; "Use these queries in the Client strategy" | `backend/gsc.mjs`, `renderer/gsc.js`, `gsc:*` handlers |
| Claude sync folder | `inbox/` for files Claude writes (preview, then import); `outbox/` for a Markdown summary of every saved result, with `INDEX.md` | `backend/sync.mjs`, `sync:*` handlers |
| Lead log | Statuses `skipped` and `replied` added, a `note` column, import (one row per phone), a filter (answered, interested, queued, sent, skipped, clients) | `backend/leadlog.mjs` |

## Links between screens

| From | Button | Opens |
| --- | --- | --- |
| Home, page plan | Write / Top 10 | Content editor with the keyword and the page title / Keyword research top 10 for the keyword |
| Home, next steps | Run audit / Settings / Write | the screen that does the step |
| Client strategy, cluster rows | Write / Top 10 | Content editor / Keyword research |
| Keyword research, top 10 | Open in Content Editor | Content editor with the keyword, the top 10 URLs and People also ask |
| Content editor | Test in GEO Lab | GEO Lab with the query and the draft as version B |
| Search Console, quick wins and top queries | Write / GEO Lab / Top 10 | the three screens above, with the query (and the page for the GEO Lab) |
| Search Console | Use these queries in the Client strategy | the strategy's Search Console rows (90 days) for the active client |

A handoff opens a new Content editor project only when the keyword differs from the open one; otherwise the open draft stays.

## Client workspace

`reports/workspace/<client>.json`, next to the intake in `reports/clients/<client>.json` (the intake gained `aliases` and
`gscProperty`, for example `sc-domain:seo-mena.com` or `https://example.com/`). Fields:
- `keywords`: keyword families `{family, verdict GO/MAYBE/NO, score, page, variants, language, intent, evidence, whoRanks}`.
- `pagePlan`: `{priority, page, keyword, title, h1, change, secondary, week, status}`; status `To do`, `In progress`, `Done`.
- `competitors`, `audits` (`{date, score, geo16, note, source}`), `metrics` (`{date, metric, value, note, source}`),
  `gscQueries`, `gsc` (the last live snapshot), `notes`.

Merging rules (imports and the app's own results): keyword families are replaced by family name; page plan rows are matched on
page + keyword and a status never moves backwards; audits and metrics are kept once per date and name; notes are kept once.
Home reads audits from both the reports folder (the app's own runs) and the workspace (imported ones), and says so when the
latest audit was done outside the app.

Metric names Home knows: `gsc.impressions28`, `gsc.clicks28`, `gsc.position28`, `gsc.queries28`, `gsc.indexed`,
`google.siteResults`, `linkedin.followers`, `gbp.views`, `gbp.calls`, `gbp.directions`, `gbp.reviews`, `clients.paying`.
Others are kept and charted under their own name.

## Claude sync folder

Default: `<Desktop>\website\claude-sync` when the Desktop has a `website` folder (the folder linked to Claude on the laptop),
otherwise `Documents\SEO MENA Engine\claude-sync`. Change it in Settings.

**inbox/**: import files, `*.json`, at most 5 MB:
```json
{
  "format": "seomena-engine-import", "version": 1,
  "title": "Seo bus project data", "source": "Claude project \"Seo bus\"", "createdAt": "2026-12-19T20:00:00Z",
  "clients": [{ "intake": { "name": "...", "website": "...", "gscProperty": "sc-domain:...", "aliases": [], "competitors": [] },
                "workspace": { "keywords": [], "pagePlan": [], "competitors": [], "audits": [], "metrics": [], "gscQueries": [], "notes": [] } }],
  "leads": [{ "date": "2026-12-19", "business": "...", "phone": "9627...", "search": "...", "rank": "", "rating": "", "reviews": "", "issue": "", "status": "sent", "note": "" }],
  "notes": ["..."]
}
```
Home shows a banner when a file waits. **Preview** lists what would change (new or existing clients, rows per part, new and
known leads); nothing changes until **Import**. An existing client keeps its own answers: only empty fields (website, Search
Console property, other names, competitors, places) are filled. Leads are matched by phone (`00962...`, `962...` and
`07...` are read as the same number); a status only moves forward (drafted, skipped, sent, replied, replied-yes / replied-no,
client). The file then moves to `inbox/imported/<name>.<time>.json`.

**outbox/**: one Markdown file per saved result, `<date>-<kind>-<name>.md` (audit, visibility, strategy, content, geolab,
gsc, leads, client), plus `index.json` (the last 300) and `INDEX.md`. Summaries hold scores, figures and file names; never API
keys, tokens or phone numbers. A Claude chat reads `INDEX.md` first.

## Search Console

Sign-in follows Google's OAuth 2.0 for desktop apps (checked Dec 2026): the system browser opens Google's consent page, Google
returns the code to a one-time loopback address `http://127.0.0.1:<random port>`, and the code is exchanged with PKCE (S256)
and a `state` check. Scope `https://www.googleapis.com/auth/webmasters.readonly` (read-only). The refresh token is stored
encrypted in `keys.bin` like the API keys; access tokens stay in memory. **Disconnect** revokes the token at Google and deletes it.

The user creates the OAuth client once (Settings has the steps): a Google Cloud project, the audience **Personal** where Google
offers it (only the creator's account, no review, the sign-in does not expire after 7 days; External in testing expires after
7 days), the Google Search Console API enabled, and a client of type **Desktop app**. The client ID goes into Settings; the
client secret is optional (Google treats desktop clients as public) and is stored encrypted when given.

Analysis (`overview`):
- Periods: the last N days (7, 28, 90) ending 3 days ago (Google's data runs about 3 days behind), against the N days before.
- Totals: clicks, impressions, click rate, impression-weighted average position, each with the change.
- Quick wins: queries at positions 4 to 20 with at least 5 impressions ("striking distance"), and page-1 queries (position
  under 4, at least 20 impressions) whose click rate is under half of a rough expected rate for the position (28%, 15%, 11%,
  8%, ... by position; a guide only).
- Country filter: ISO alpha-3 in a `dimensionFilterGroups` filter (JO → `jor`).
- A 28-day, all-countries load of the active client's own property saves a snapshot to its workspace (one point a day in the
  history) and fills the client's `gscProperty` if it was empty. Every load leaves a summary in the outbox. The property is
  chosen from the client's `gscProperty`, else matched on the site's host.

## Security

- Workspace files and outbox summaries hold no keys, tokens or phone numbers. The refresh token and the optional client secret
  are encrypted with `safeStorage`; the renderer only learns "connected" or not.
- The loopback server listens on 127.0.0.1 only, answers one request with the right `state`, and closes (5-minute limit).
  Error messages scrub the code, tokens and secret.
- Import files are read only from the inbox (name checked, no paths) or a file picked in a dialog; size and format checked;
  nothing is written before the user presses Import.
- IPC inputs are validated as before (client ids, statuses, filters, client ID format `*.apps.googleusercontent.com`).

## Tests

- `test/unit/workspace.test.mjs`: lead import (phone matching, statuses only forward), Claude import (preview, apply, merge,
  existing clients kept, inbox and outbox), Home overview and next steps, Search Console sign-in (loopback, PKCE, state,
  denied, client secret asked, revoked token), Search Console overview (periods, country filter, quick wins, strategy rows,
  property choice). Google is faked in `test/helpers/fake-net.cjs` (`fakeGoogle`).
- `test/e2e/run-e2e.mjs`: opens on Home; the five sidebar groups; Ctrl+1 Home, Ctrl+7 GEO check; Keyword research tabs; a Claude
  import end to end (banner, preview, import, active client, file moved, KPIs, page plan Write and status, client switch fills
  the Audit site, lead filter, outbox INDEX without keys or phones); Search Console end to end against the fake Google (setup,
  wrong client ID refused, sign-in through the loopback, refresh token encrypted, property picked, quick wins, top-bar chip,
  quick win Write, Home card, outbox summary). Screenshots `home`, `gsc`, `settings-google` and the rest in `docs/screenshots/`.

## Limits and next steps

- Search Console only (no GA4, no Business Profile API: the Business Profile API needs Google's approval). Business Profile
  figures come in through imports.
- One Google account at a time. A property the account cannot open is not listed.
- The outbox is one-way: Claude reads it; the app does not read Claude's chats. Claude writes back through the inbox.
- Next: a weekly Search Console snapshot on app start, Search Console rows in the Content editor (queries a page already gets).

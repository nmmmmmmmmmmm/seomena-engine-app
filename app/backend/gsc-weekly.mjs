// Weekly Search Console snapshot. Once a week, while the app is open, the app saves the 28-day view of the Search Console screen for
// every saved client whose property the signed-in Google account can read. So a change can be judged by real clicks and positions.
//   reports/search-console/<client id>/<last day of the data>.json   one file a week: totals, up to 250 searches and 100 pages
//   reports/workspace/<client id>.json                               the totals, one more point in the history on Home
// Read-only (scope webmasters.readonly). The files hold searches, pages and numbers; the Google token is never written.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { overview, sitesFor } from './gsc.mjs';
import { addGscSnapshot, hostOf } from './workspace.mjs';

const DAY = 86400000;
const NAME = /^(\d{4}-\d{2}-\d{2})\.json$/;
const folder = (reportsDir, id) => join(reportsDir, 'search-console', String(id).replace(/[^\p{L}\p{N}_-]+/gu, '_'));

/** The newest saved snapshot of a client: { date, savedAt, siteUrl }, or null. */
export function lastSnapshot(reportsDir, id) {
  const dir = folder(reportsDir, id); if (!existsSync(dir)) return null;
  for (const f of readdirSync(dir).filter((x) => NAME.test(x)).sort().reverse()) { try { const j = JSON.parse(readFileSync(join(dir, f), 'utf8')); return { date: NAME.exec(f)[1], savedAt: j.savedAt, siteUrl: j.siteUrl || null }; } catch { /* a damaged file does not count */ } }
  return null;
}
/** Due after 7 days. An hour early is on time, so a snapshot does not move one start of the app further every week. */
export const isDue = (last, now = new Date()) => !last || !Date.parse(last.savedAt) || now - Date.parse(last.savedAt) >= 7 * DAY - 3600000;

export function saveSnapshot(reportsDir, id, snap, now = new Date()) {
  const dir = folder(reportsDir, id); mkdirSync(dir, { recursive: true }); const file = join(dir, `${snap.range.end}.json`);
  const { siteUrl, days, country, range, totals, queryCount, queries, pages, opportunities, ai } = snap;
  writeFileSync(file + '.tmp', JSON.stringify({ version: 1, savedAt: now.toISOString(), siteUrl, days, country, range, totals, queryCount, queries, pages, opportunities, ai }, null, 1)); renameSync(file + '.tmp', file);
  return file;
}

/**
 * Save what is due. clients: [{ id, name, website, gscProperty }]; api: createGscClient(...). One client that fails does not stop the
 * others. onSaved(client, snap) runs after each saved snapshot.
 */
export async function runWeekly({ clients, api, reportsDir, loadWs, saveWs, now = () => new Date(), onSaved = () => {} }) {
  const out = { saved: [], failed: [], later: 0, withoutProperty: [] };
  const due = clients.filter((c) => c.gscProperty || hostOf(c.website || '')).filter((c) => isDue(lastSnapshot(reportsDir, c.id), now()) || (out.later++, false));
  if (!due.length) return out;
  const sites = await api.sites();
  for (const c of due) {
    const fits = sitesFor(sites, { gscProperty: c.gscProperty, host: hostOf(c.website || '') || '-', website: c.website || '' });
    if (!fits.length) { out.withoutProperty.push(c.name); continue; }
    try {
      // Google keeps http, https, www and no www apart. The first property with impressions is the one people see. The property of the last snapshot goes
      // first: two properties count differently, and one line in the history must not join them.
      const last = c.gscProperty ? null : (lastSnapshot(reportsDir, c.id) || {}).siteUrl; const order = last && fits.includes(last) ? [last, ...fits.filter((x) => x !== last)] : fits;
      let snap = null; for (const siteUrl of order.slice(0, 4)) { const s = await overview(api, { siteUrl, days: 28, now: now() }); if (!snap || s.totals.cur.impressions > 0) snap = s; if (s.totals.cur.impressions > 0) break; }
      saveSnapshot(reportsDir, c.id, snap, now()); saveWs(c.id, addGscSnapshot(loadWs(c.id), snap, now()));
      out.saved.push({ id: c.id, name: c.name, date: snap.range.end }); onSaved(c, snap);
    } catch (e) { out.failed.push({ name: c.name, error: String((e && e.message) || e).slice(0, 200) }); }
  }
  return out;
}

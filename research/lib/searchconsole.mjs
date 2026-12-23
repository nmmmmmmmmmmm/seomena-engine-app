// Real Search Console data (read-only) for every property the app's sign-in can open: the last 90 days by query, page,
// country, device and day, and the same for Google's AI answers. Uses the sign-in saved in the app; it never starts a new one.
import { createGscClient } from '../../app/backend/gsc.mjs';

const iso = (d) => d.toISOString().slice(0, 10);
const TABLES = [['query'], ['page'], ['query', 'page'], ['query', 'country'], ['country'], ['device'], ['date']];
const AI_TABLES = [['page'], ['country'], ['device'], ['date']]; // Google gives no queries and no position for its AI answers
export const AI_SINCE = '2026-05-18';

export async function collectSearchConsole({ clientId, clientSecret, refreshToken, fetch: f, store, now = new Date(), days = 90, lagDays = 3, onLine = () => {} }) {
  if (!clientId || !refreshToken) return { connected: false, note: 'Search Console is not connected in the app, so nothing was read. Connect it in the app (Search Console screen) and run this again.' };
  const client = createGscClient({ clientId, clientSecret, refreshToken, fetch: f });
  const end = iso(new Date(now.getTime() - lagDays * 86400000)); const start = iso(new Date(now.getTime() - (lagDays + days - 1) * 86400000));
  const sites = await client.sites(); const out = [];
  for (const s of sites) {
    if (s.permission === 'siteUnverifiedUser') { out.push({ ...s, noAccess: true }); continue; }
    const row = { ...s, source: 'Google Search Console API', at: now.toISOString(), range: { start, end }, tables: {}, ai: {}, errors: [] };
    const read = async (into, name, body) => { try { into[name] = (await client.query(s.siteUrl, { type: 'web', startDate: start, endDate: end, rowLimit: 25000, ...body })).map((r) => ({ keys: r.keys, clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, ...(r.position == null ? {} : { position: r.position }) })); } catch (e) { row.errors.push(`${name}: ${e.message}`); } };
    for (const d of TABLES) await read(row.tables, d.join('+'), { dimensions: d });
    for (const d of AI_TABLES) await read(row.ai, d.join('+'), { dimensions: d, scope: 'generativeAi', startDate: start < AI_SINCE ? AI_SINCE : start });
    out.push(row); onLine(`Search Console: ${s.siteUrl}, ${(row.tables.query || []).length} queries`);
  }
  store.json('searchconsole.json', out);
  return { connected: true, range: { start, end }, properties: out.map((r) => ({ siteUrl: r.siteUrl, queries: r.tables ? (r.tables.query || []).length : 0, errors: (r.errors || []).length, ...(r.noAccess ? { noAccess: true } : {}) })) };
}

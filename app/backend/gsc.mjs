// Google Search Console, read-only. Sign-in follows Google's "OAuth 2.0 for Desktop Apps" (checked Dec 2026): the system
// browser opens Google's page, Google sends the code back to a one-time loopback address (http://127.0.0.1:<random port>),
// and the code is exchanged with PKCE (S256). The user creates their own OAuth client ("Desktop app") in Google Cloud, best in
// "Personal" mode (only their account, no verification, no 7-day token expiry). The refresh token is stored encrypted by
// settings.mjs; access tokens live in memory only. Scope: webmasters.readonly.
// API: GET /webmasters/v3/sites, POST /webmasters/v3/sites/{siteUrl}/searchAnalytics/query.
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';

export const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
export const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/webmasters/v3';
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function pkce() {
  const verifier = b64url(randomBytes(32));
  return { verifier, challenge: b64url(createHash('sha256').update(verifier).digest()) };
}
const scrub = (s, ...secrets) => { let t = String(s ?? ''); for (const x of secrets) if (x) t = t.split(x).join('[hidden]'); return t.slice(0, 300); };

/**
 * Run the sign-in. open(url) shows Google's page in the system browser. Resolves with { refreshToken, accessToken, expiresAt }.
 * The loopback server answers once and closes; it gives up after timeoutMs.
 */
export async function signIn({ clientId, clientSecret = '', open, fetch: f = fetch, timeoutMs = 300000, signal = null }) {
  if (!clientId) throw new Error('Add the Google OAuth client ID in Settings first.');
  const { verifier, challenge } = pkce(); const state = b64url(randomBytes(16));
  let finish; const got = new Promise((ok, no) => { finish = { ok, no }; });
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname !== '/') { res.writeHead(404); res.end(); return; }
    const page = (title, text) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font-family:system-ui;padding:48px;max-width:560px"><h1 style="font-size:20px">${title}</h1><p>${text}</p></body>`;
    if (u.searchParams.get('state') !== state) { res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' }); res.end(page('Sign-in not accepted', 'This answer does not belong to the sign-in the app started. Start again from the app.')); return; }
    const err = u.searchParams.get('error');
    if (err) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page('Not connected', 'Google did not give access. You can close this tab.')); finish.no(new Error(err === 'access_denied' ? 'Access was not given in the browser.' : 'Google answered: ' + err)); return; }
    const code = u.searchParams.get('code');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page('Connected', 'SEO MENA Engine can now read Search Console. You can close this tab and go back to the app.'));
    finish.ok(code);
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  const redirectUri = `http://127.0.0.1:${server.address().port}`;
  const timer = setTimeout(() => finish.no(new Error('Sign-in timed out. Start it again and finish it in the browser within 5 minutes.')), timeoutMs);
  const onAbort = () => finish.no(Object.assign(new Error('Sign-in cancelled.'), { name: 'AbortError' }));
  if (signal) signal.addEventListener('abort', onAbort, { once: true });
  try {
    const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: GSC_SCOPE, code_challenge: challenge, code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent' });
    await open(`${AUTH_URL}?${q}`);
    const code = await got;
    const body = new URLSearchParams({ client_id: clientId, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirectUri });
    if (clientSecret) body.set('client_secret', clientSecret);
    const r = await f(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      if (/client_secret/i.test(String(j.error_description || ''))) throw new Error('Google asks for the client secret of this client. Add it in Settings, API keys, "Google OAuth client secret", then connect again.');
      throw new Error(scrub(`Google token exchange failed: ${j.error_description || j.error || 'HTTP ' + r.status}`, clientSecret, code));
    }
    if (!j.refresh_token) throw new Error('Google gave no refresh token. Remove the app\'s access at myaccount.google.com/permissions and connect again.');
    return { refreshToken: j.refresh_token, accessToken: j.access_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); server.close(); }
}

/** Access tokens from the stored refresh token, cached until a minute before they expire. */
export function createGscClient({ clientId, clientSecret = '', refreshToken, fetch: f = fetch, now = () => Date.now() }) {
  let cached = null;
  async function token() {
    if (cached && cached.expiresAt - 60000 > now()) return cached.token;
    const body = new URLSearchParams({ client_id: clientId, grant_type: 'refresh_token', refresh_token: refreshToken });
    if (clientSecret) body.set('client_secret', clientSecret);
    const r = await f(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      const e = new Error(j.error === 'invalid_grant' ? 'Google no longer accepts the saved sign-in. Connect Search Console again in Settings.' : scrub(`Google sign-in failed: ${j.error_description || j.error || 'HTTP ' + r.status}`, refreshToken, clientSecret));
      e.code = j.error; throw e;
    }
    cached = { token: j.access_token, expiresAt: now() + (Number(j.expires_in) || 3600) * 1000 };
    return cached.token;
  }
  async function api(path, init = {}) {
    const t = await token();
    const r = await f(API + path, { ...init, headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json', ...(init.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(scrub(`Search Console: ${(j.error && j.error.message) || 'HTTP ' + r.status}`, t));
    return j;
  }
  return {
    token,
    sites: async () => ((await api('/sites')).siteEntry || []).map((s) => ({ siteUrl: s.siteUrl, permission: s.permissionLevel })).sort((a, b) => a.siteUrl.localeCompare(b.siteUrl)),
    query: async (siteUrl, body) => (await api(`/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, { method: 'POST', body: JSON.stringify(body) })).rows || [],
  };
}

export async function revoke(refreshToken, { fetch: f = fetch } = {}) {
  if (!refreshToken) return false;
  const r = await f(`${REVOKE_URL}?token=${encodeURIComponent(refreshToken)}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' } }).catch(() => null);
  return !!(r && r.ok);
}

// ---- analysis ----
// ISO 3166 alpha-3 codes, as the API's country dimension wants them.
export const ALPHA3 = { JO: 'jor', PS: 'pse', SA: 'sau', AE: 'are', KW: 'kwt', QA: 'qat', BH: 'bhr', OM: 'omn', EG: 'egy', IQ: 'irq', LB: 'lbn', SY: 'syr', MA: 'mar', DZ: 'dza', TN: 'tun', LY: 'lby', YE: 'yem', TR: 'tur', US: 'usa', GB: 'gbr', DE: 'deu', LT: 'ltu' };
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
// Rough click-through by position, only to flag titles that may under-perform (organic results, 2020s studies; varies a lot).
const EXPECTED_CTR = [0.28, 0.15, 0.11, 0.08, 0.06, 0.045, 0.035, 0.03, 0.025, 0.02];
export const expectedCtr = (pos) => (pos == null ? null : pos <= 10 ? EXPECTED_CTR[Math.max(0, Math.round(pos) - 1)] : 0.01);

function totalsOf(rows) {
  const clicks = rows.reduce((a, r) => a + (r.clicks || 0), 0); const impressions = rows.reduce((a, r) => a + (r.impressions || 0), 0);
  const posW = rows.reduce((a, r) => a + (r.position || 0) * (r.impressions || 0), 0);
  return { clicks, impressions, ctr: impressions ? Math.round((clicks / impressions) * 10000) / 10000 : 0, position: impressions ? Math.round((posW / impressions) * 10) / 10 : null };
}
const ALL_QUERIES = 5000; // counted; the screen and the files keep the 250 with the most clicks
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

// Google's AI answers (AI Overviews and AI Mode, counted together). Since 9 December 2026 the API returns them with
// scope: "generativeAi": clicks, impressions and click rate by page, country, device and date, from 18 May 2026 on.
// Google gives no queries and no position for them.
// https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms
export const AI_SINCE = '2026-05-18';
const ctrOf = (c, i) => (i ? Math.round((c / i) * 10000) / 10000 : 0);
export async function aiAnswers(q, { start, end, prevStart, webImpressions = 0 }) {
  const from = start < AI_SINCE ? AI_SINCE : start; const hasPrev = prevStart >= AI_SINCE;
  if (from > end) return { error: `Google has this data from ${AI_SINCE}.` };
  try {
    const [days, pages] = await Promise.all([
      q({ scope: 'generativeAi', startDate: hasPrev ? prevStart : from, endDate: end, dimensions: ['date'], rowLimit: 1000 }),
      q({ scope: 'generativeAi', startDate: from, endDate: end, dimensions: ['page'], rowLimit: 100 }),
    ]);
    const D = days.map((r) => ({ date: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0 })).sort((a, b) => a.date.localeCompare(b.date));
    const sum = (rows) => { const c = rows.reduce((a, r) => a + r.clicks, 0); const i = rows.reduce((a, r) => a + r.impressions, 0); return { clicks: c, impressions: i, ctr: ctrOf(c, i) }; };
    const cur = sum(D.filter((d) => d.date >= from));
    return { cur, prev: hasPrev ? sum(D.filter((d) => d.date < from)) : null, daily: D.filter((d) => d.date >= from), since: from,
      share: webImpressions ? Math.round((cur.impressions / webImpressions) * 1000) / 1000 : null,
      pages: pages.map((r) => ({ page: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: ctrOf(r.clicks || 0, r.impressions || 0) })).sort((a, b) => b.impressions - a.impressions) };
  } catch (e) { return { error: e.message }; } // the rest of the report still opens
}

/**
 * Totals with the change against the period before, a daily series, top queries and pages, and opportunities:
 * queries at positions 4 to 20 with impressions (striking distance), and page-1 results whose click rate is under half
 * of a typical rate for that position (title and description worth rewriting).
 */
export async function overview(client, { siteUrl, days = 28, country = '', now = new Date(), lagDays = 3 } = {}) {
  const end = iso(new Date(now.getTime() - lagDays * 86400000)); const start = addDays(end, -(days - 1));
  const prevEnd = addDays(start, -1); const prevStart = addDays(prevEnd, -(days - 1));
  const filters = country && ALPHA3[country] ? [{ filters: [{ dimension: 'country', operator: 'equals', expression: ALPHA3[country] }] }] : undefined;
  const q = (body) => client.query(siteUrl, { type: 'web', ...(filters ? { dimensionFilterGroups: filters } : {}), ...body });
  const [daily, queries, pages, pairs] = await Promise.all([
    q({ startDate: prevStart, endDate: end, dimensions: ['date'], rowLimit: 1000 }),
    q({ startDate: start, endDate: end, dimensions: ['query'], rowLimit: ALL_QUERIES }),
    q({ startDate: start, endDate: end, dimensions: ['page'], rowLimit: 100 }),
    q({ startDate: start, endDate: end, dimensions: ['query', 'page'], rowLimit: 1000 }),
  ]);
  const D = daily.map((r) => ({ date: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r1(r.position) })).sort((a, b) => a.date.localeCompare(b.date));
  const cur = totalsOf(D.filter((d) => d.date >= start)); const prev = totalsOf(D.filter((d) => d.date < start));
  const Q = queries.map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: Math.round(r.ctr * 10000) / 10000, position: r1(r.position) }));
  const P = pages.map((r) => ({ page: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: Math.round(r.ctr * 10000) / 10000, position: r1(r.position) }));
  const opp = [];
  for (const r of pairs) {
    const [query, page] = r.keys; const pos = r.position; const exp = expectedCtr(pos);
    if (pos >= 4 && pos <= 20 && r.impressions >= 5) opp.push({ query, page, impressions: r.impressions, clicks: r.clicks, position: r1(pos), why: 'striking distance', gain: Math.round(r.impressions * (expectedCtr(3) - r.ctr) * 10) / 10 });
    else if (pos < 4 && r.impressions >= 20 && exp && r.ctr < exp / 2) opp.push({ query, page, impressions: r.impressions, clicks: r.clicks, position: r1(pos), why: 'low click rate for its position', gain: Math.round(r.impressions * (exp - r.ctr) * 10) / 10 });
  }
  // Your own name at place 4 already gets more clicks than place 3 usually does: nothing to win there.
  for (let i = opp.length - 1; i >= 0; i--) if (!(opp[i].gain > 0)) opp.splice(i, 1); opp.sort((a, b) => b.gain - a.gain);
  const ai = await aiAnswers(q, { start, end, prevStart, webImpressions: cur.impressions });
  return { siteUrl, days, country, range: { start, end, prevStart, prevEnd }, totals: { cur, prev }, daily: D.filter((d) => d.date >= start), queries: Q.slice(0, 250), pages: P, queryCount: Q.length, queryCountCut: Q.length >= ALL_QUERIES, opportunities: opp.slice(0, 40), ai };
}

/** Rows for the Client strategy (same shape as the Search Console CSV import): the last 3 months, by query. */
export async function strategyRows(client, { siteUrl, now = new Date() }) {
  const end = iso(new Date(now.getTime() - 3 * 86400000)); const start = addDays(end, -89);
  const rows = await client.query(siteUrl, { type: 'web', startDate: start, endDate: end, dimensions: ['query'], rowLimit: 5000 });
  return rows.map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
}

/**
 * The properties that fit a client, best first: the one saved on the client, else its Domain property, then https before http, and the
 * form of the address the client's website has (with or without www). A property nobody has verified gives no data and is left out.
 */
export function sitesFor(sites, { gscProperty = '', host = '', website = '' } = {}) {
  const urls = sites.filter((s) => s.permission !== 'siteUnverifiedUser').map((s) => s.siteUrl);
  if (gscProperty && urls.includes(gscProperty)) return [gscProperty];
  if (!host) return urls.slice(0, 1);
  const own = (() => { try { return new URL(website).host; } catch { return host; } })();
  const rank = (u) => { try { const x = new URL(u); return (x.protocol === 'https:' ? 0 : 4) + (x.host === own ? 0 : 2) + (x.pathname === '/' ? 0 : 1); } catch { return 9; } };
  return [...urls.filter((u) => u === `sc-domain:${host}`), ...urls.filter((u) => { try { return new URL(u).hostname.replace(/^www\./, '') === host; } catch { return false; } }).sort((a, b) => rank(a) - rank(b))];
}
export const pickSite = (sites, about = {}) => sitesFor(sites, about)[0] || '';

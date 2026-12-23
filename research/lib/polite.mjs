// A fetch for other people's websites: robots.txt first, one request at a time per site, and a pause between requests.
// The engine is not changed. The audit runs with this function in the place of the global fetch, so the crawl, the sitemap
// reads and the link check all go through it.
//  - An address that robots.txt closes to us is never requested, also not as the target of a redirect. The caller gets an
//    AbortError; the engine reads that as "no answer", which it does not count as a broken link.
//  - robots.txt that answers 5xx or 429, or gives no answer, means "do not crawl now" (Google does the same).
//  - A site that answers 429 or 503 gets a longer pause, and after the third time in a row it is left alone.
//  - The pause is measured from the start of the last request. The crawl already waits longer than that between pages, so no
//    waiting is added to the page times the engine measures. What is added anyway is written down (own).
//  - When a request fails, it finds out whether our own connection was down, waits until it is back (10 minutes at most) and
//    asks once more. A failure is believed only the second time.
import { parseRobots, rulesFor, robotsAllowed } from '../../engine/src/engine.js';
import { siteOf } from './host.mjs';

export const ROBOT = 'SEOMENAEngine';
/** Our own services and Google's APIs: no robots.txt, no pause. */
export const API_HOSTS = ['google.serper.dev', 'www.googleapis.com', 'pagespeedonline.googleapis.com', 'oauth2.googleapis.com', 'searchconsole.googleapis.com', 'openpagerank.keywordseverywhere.com'];
const MOVED = new Set([301, 302, 303, 307, 308]); const MAX_HOPS = 20; const MAX_DELAY = 10000;

/** refused = the HTTP status with which the site turned us away (0 = no answer at all); undefined when a rule in robots.txt closes the address. */
export const closed = (url, refused) => Object.assign(new Error('closed by robots.txt: ' + url), { name: 'AbortError', closedByRobots: true, refused });

/** One spelling for a path: links and robots.txt write Arabic addresses as letters, as %D8%B9 or as %d8%b9. */
export const plainPath = (s) => String(s).replace(/[^\x00-\x7F]+/g, (c) => { try { return encodeURIComponent(c); } catch { return c; } })
  .replace(/%[0-9a-f]{2}/gi, (m) => { const c = String.fromCharCode(parseInt(m.slice(1), 16)); return /[A-Za-z0-9._~-]/.test(c) ? c : m.toUpperCase(); });

/** The rules of a robots.txt for our crawler. A web page sent in its place holds no "User-agent:" line and so no rules. */
export function readRules(text) {
  const t = String(text || '').replace(/^\uFEFF/, '').replace(/<!--|-->|<[^>]*>/g, '\n').replace(/\r\n?/g, '\n'); if (!/^\s*user-agent\s*:/im.test(t)) return { rules: [], delay: 0 };
  const rules = rulesFor(parseRobots(t.replace(/^(\s*(?:dis)?allow\s*:\s*)(.*)$/gim, (all, name, path) => name + plainPath(path))), ROBOT);
  // Crawl-delay is not part of the standard and Google ignores it. We keep to it, up to 10 seconds.
  let agents = []; let naming = false; const delay = {};
  for (const line of t.split(/\r?\n/)) {
    const m = line.replace(/#.*$/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i); if (!m) continue; const name = m[1].toLowerCase(); const value = m[2].toLowerCase();
    if (name === 'user-agent') { if (!naming) agents = []; naming = true; agents.push(value); continue; }
    naming = false; if (name === 'crawl-delay' && Number(value) > 0) for (const a of agents) delay[a] ??= Number(value) * 1000;
  }
  return { rules, delay: Math.min(MAX_DELAY, delay[ROBOT.toLowerCase()] ?? delay['*'] ?? 0) };
}

/** Is this computer online? One answer from any of four addresses is enough. */
export async function isOnline(f = fetch) {
  const ask = async (u) => { if ((await f(u, { signal: AbortSignal.timeout(6000) })).status >= 500) throw new Error('no'); return true; };
  try { return await Promise.any(['https://www.gstatic.com/generate_204', 'https://cp.cloudflare.com/generate_204', 'https://www.google.com/generate_204', 'https://google.serper.dev/'].map(ask)); } catch { return false; }
}
export const NO_INTERNET = 'no internet connection for 10 minutes';
/** The address of a redirect. Servers may send Arabic letters as raw bytes; browsers read those as UTF-8. */
const locationOf = (res) => { const to = res.headers.get('location'); return to && /[\x80-\xFF]/.test(to) ? Buffer.from(to, 'latin1').toString('utf8') : to; };
const decode = (bytes) => { const t = new TextDecoder().decode(bytes); return t.includes('\uFFFD') ? new TextDecoder('windows-1256').decode(bytes) : t; };
const retryAfter = (v) => { if (!v) return 0; const s = Number(v); const ms = Number.isFinite(s) ? s * 1000 : Date.parse(v) - Date.now(); return ms > 0 ? ms : 0; };

export function createPolite({ fetch: f, gapMs = 1000, headers = {}, now = () => performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), onAnswer = null, onApi = null, onShut = null, onOffline = null, online = null, mask = (s) => s, robotsTimeoutMs = 15000 } = {}) {
  const robotsBy = new Map(); // origin -> promise of { rules, delay, refuse, status }
  const lastStart = new Map(); const turn = new Map(); const pause = new Map(); const hold = new Map(); const busy = new Map(); const shut = new Map(); // per site
  const log = []; // every request to a website, in order
  const state = { outages: 0, dead: false, good: -Infinity };

  async function inTurn(site, run, follow = false) {
    const before = turn.get(site) || Promise.resolve(); let release; const mine = new Promise((r) => { release = r; }); turn.set(site, before.then(() => mine));
    await before;
    try {
      const asked = now(); const next = Math.max(hold.get(site) || -Infinity, follow ? -Infinity : (lastStart.get(site) ?? -Infinity) + Math.max(gapMs, pause.get(site) || 0));
      if (next > asked) await sleep(next - asked);
      lastStart.set(site, now()); return await run(Math.round(now() - asked));
    } finally { release(); }
  }

  let asking = null;
  /** After a failed request: true when our own connection was down. Comes back only when it works again; after 10 minutes everything stops. */
  function connectionLost() {
    if (!online) return Promise.resolve(false); if (state.dead) return Promise.reject(new Error(NO_INTERNET));
    if (!asking) asking = (async () => {
      const from = now(); if (await online()) return false; state.outages++; if (onOffline) onOffline();
      for (let waited = 0; waited < 10 * 60000; waited += 5000) { await sleep(5000); if (state.good > from || await online()) return true; } // another website that answers is proof enough
      state.dead = true; throw new Error(NO_INTERNET);
    })().finally(() => { asking = null; });
    return asking;
  }

  async function readRobots(origin, waited) {
    const url = origin + '/robots.txt'; const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), robotsTimeoutMs); const entry = { url, method: 'GET', status: 0, waited, by: 'robots', at: new Date().toISOString() }; log.push(entry);
    try {
      const r = await f(url, { headers, redirect: 'follow', signal: ctrl.signal }); entry.status = r.status;
      if (r.status === 429 || r.status >= 500) return { rules: [], delay: 0, refuse: true, status: r.status };
      return { ...(r.status === 200 ? readRules(decode(await r.arrayBuffer())) : { rules: [], delay: 0 }), refuse: false, status: r.status };
    } catch (e) { entry.status = 0; entry.error = ctrl.signal.aborted ? `no answer in ${Math.round(robotsTimeoutMs / 1000)} seconds` : String((e.cause && e.cause.code) || e.message || e).slice(0, 120); return { rules: [], delay: 0, refuse: true, status: 0, error: entry.error }; }
    finally { clearTimeout(t); }
  }
  const robotsFailed = new Map(); // origin -> when it gave no answer; asked again after a minute
  function robots(origin) {
    if (robotsFailed.has(origin) && now() - robotsFailed.get(origin) > 60000) { robotsFailed.delete(origin); robotsBy.delete(origin); }
    if (!robotsBy.has(origin)) robotsBy.set(origin, (async () => {
      const site = siteOf(new URL(origin).hostname); let R = await inTurn(site, (w) => readRobots(origin, w));
      if (R.status === 0) { await connectionLost(); R = await inTurn(site, (w) => readRobots(origin, w)); } // a second try when there was no answer
      if (R.delay > (pause.get(site) || 0)) pause.set(site, R.delay); if (R.status === 0) robotsFailed.set(origin, now());
      return R;
    })().catch((e) => { robotsBy.delete(origin); throw e; }));
    return robotsBy.get(origin);
  }
  /** { ok, refused }: may we open this address, and if not, did the site turn us away (HTTP status, 0 = no answer) or a rule? */
  async function check(url) { if (state.dead) throw new Error(NO_INTERNET); const u = new URL(url); const R = await robots(u.origin); return { ok: !R.refuse && robotsAllowed(R.rules, plainPath(u.pathname + u.search)), refused: R.refuse ? R.status : undefined }; }
  const allowed = async (url) => (await check(url)).ok;

  function heard(site, res) {
    if (res.status !== 429 && res.status !== 503) { busy.delete(site); return; }
    const n = (busy.get(site) || 0) + 1; busy.set(site, n); const wait = retryAfter(res.headers.get('retry-after'));
    if (n >= 3 || wait > 60000) { shut.set(site, res.status); if (onShut) onShut(res.status); } else hold.set(site, now() + Math.max(wait, 5000 * n));
  }

  async function api(input, init, url, method) {
    let res; try { res = await f(input, init); } catch (error) { if (onApi) onApi(null, { url, method, error }); throw error; }
    if (!res.ok) res = new Response(mask(await res.text()), { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json' } }); // Google can repeat the key in an error text
    if (onApi) onApi(res, { url, method }); return res;
  }

  async function politeFetch(input, init = {}) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init.method || 'GET').toUpperCase(); const mode = init.redirect || 'follow';
    if (API_HOSTS.includes(new URL(url).host)) return api(input, init, url, method);
    const ask = { url, method, redirect: mode, at: new Date().toISOString(), asked: now(), own: 0 }; let real = 0; // time inside the requests that got an answer; all the rest is our own
    const one = (at, site, hop) => inTurn(site, async (waited) => {
      const entry = { url: at, method, status: 0, waited, at: new Date().toISOString() }; log.push(entry); const t0 = now();
      try { const r = await f(at, { ...init, redirect: 'manual' }); entry.status = r.status; state.good = now(); heard(site, r); real += now() - t0; return r; }
      catch (e) { entry.error = e.name === 'AbortError' ? 'timeout' : String((e.cause && e.cause.code) || e.message || e).slice(0, 120); throw e; }
      finally { entry.ms = Math.round(now() - t0); }
    }, hop > 0); // a redirect is followed at once, like a browser does
    try {
      let at = url;
      for (let hop = 0; ; hop++) {
        const site = siteOf(new URL(at).hostname); const may = shut.has(site) ? { ok: false, refused: shut.get(site) } : new URL(at).pathname === '/robots.txt' ? { ok: true } : await check(at);
        if (!may.ok) { log.push({ url: at, method, status: null, waited: 0, by: 'closed', at: new Date().toISOString() }); throw closed(at, may.refused); }
        let res;
        try { res = await one(at, site, hop); } catch (e) {
          const down = await connectionLost(); if (e.name === 'AbortError') throw e; // the caller's own time limit
          if (!down) await sleep(2000); res = await one(at, site, hop);
        }
        const to = MOVED.has(res.status) && mode === 'follow' ? locationOf(res) : null;
        if (!to) { if (hop) Object.defineProperty(res, 'redirected', { value: true }); ask.own = Math.round(now() - ask.asked - real); if (onAnswer) onAnswer(ask, res, null); return res; }
        if (hop >= MAX_HOPS) throw new TypeError('too many redirects');
        const next = new URL(to, at); if (!/^https?:$/.test(next.protocol)) throw new TypeError('redirect to ' + next.protocol);
        if (res.body) res.body.cancel().catch(() => {});
        next.hash = ''; at = next.href;
      }
    } catch (e) { ask.own = Math.round(now() - ask.asked - real); if (onAnswer) onAnswer(ask, null, e); throw e; }
  }
  return { fetch: politeFetch, robots, check, allowed, log, gapMs, state, pauseOf: (host) => Math.max(gapMs, pause.get(siteOf(host)) || 0) };
}

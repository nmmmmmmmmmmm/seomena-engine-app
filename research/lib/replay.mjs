// Plays a recorded website back to the engine: same pages, same answers, same page times, no network. With it a changed engine
// can be compared with the old one on exactly the same input, and a finding can be repeated at any time.
// Used only by the measurements. The recording is made by createRecorder in audits.mjs.
import { runAudit } from '../../engine/src/engine.js';
import { DOMParser } from 'linkedom';
import { UA } from '../../app/backend/content.mjs';

const PROBE = /\/seomena-check-[a-z0-9]+$/; // the engine asks for a random address to test the "page not found" answer
const keyOf = (method, mode, url) => `${method} ${mode} ${url.replace(PROBE, '/seomena-check-*')}`;
const NO_BODY = new Set([101, 103, 204, 205, 304]);

/** PageSpeed's answer in Google's own shape again (the recording keeps a smaller one, see slimPsi). */
export function psiAnswer(p) {
  if (p.error) return { error: p.error };
  const L = p.lighthouse;
  return { id: p.id, loadingExperience: p.loadingExperience || undefined, originLoadingExperience: p.originLoadingExperience || undefined, analysisUTCTimestamp: p.analysisUTCTimestamp,
    lighthouseResult: { lighthouseVersion: L.version, fetchTime: L.fetchTime, finalDisplayedUrl: L.finalUrl, categories: Object.fromEntries(Object.entries(L.categories).map(([k, score]) => [k, { score }])), audits: L.audits } };
}

export function createReplay(records, { psi = [] } = {}) {
  const by = new Map(); for (const r of records) { const k = keyOf(r.method, r.redirect || 'follow', r.url); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const missing = []; let clock = 0; const speed = [...psi]; const served = new Set(); let again = false; // again: the engine has said that it asks slow pages a second time
  const answer = (r) => {
    clock += r.total || 0; // the engine measures the page time it measured then
    if (r.closed) throw Object.assign(new Error('closed by robots.txt: ' + r.url), { name: 'AbortError', closedByRobots: true });
    if (!r.status) throw r.error === 'timeout' ? Object.assign(new Error('timeout'), { name: 'AbortError' }) : new TypeError(r.error || 'fetch failed');
    // As bytes, so that a missing content type stays missing. A status outside the standard (LinkedIn's 999) is put on by hand.
    const odd = r.status < 200 || r.status > 599; const res = new Response(NO_BODY.has(r.status) || r.method === 'HEAD' ? null : Buffer.from(r.base64 || r.text || '', r.base64 ? 'base64' : 'utf8'), { status: odd ? 200 : r.status, headers: r.headers || {} });
    if (odd) { Object.defineProperty(res, 'status', { value: r.status }); Object.defineProperty(res, 'ok', { value: false }); }
    Object.defineProperty(res, 'url', { value: r.finalUrl || r.url }); Object.defineProperty(res, 'redirected', { value: !!r.redirected }); return res;
  };
  async function replayFetch(input, init = {}) {
    const url = String(input); const method = (init.method || 'GET').toUpperCase(); const mode = init.redirect || 'follow';
    if (/^https:\/\/www\.googleapis\.com\/pagespeedonline\//.test(url)) {
      const p = speed.length > 1 ? speed.shift() : speed[0]; // every try gets the reply it got then
      if (!p || p.failed) throw p && p.failed === 'timeout' ? Object.assign(new Error('timeout'), { name: 'AbortError' }) : new TypeError((p && p.failed) || 'PageSpeed is not in the recording');
      const j = psiAnswer(p); return new Response(JSON.stringify(j), { status: j.error ? j.error.code || 400 : 200, headers: { 'content-type': 'application/json' } });
    }
    // A HEAD the old engine did not send can be answered from the GET of the same address; the other way round has no page text.
    const list = by.get(keyOf(method, mode, url)) || (method === 'HEAD' && by.get(keyOf('GET', mode, url)));
    if (!list) { missing.push(`${method} ${url}`); throw new TypeError('not in the recording'); }
    // A recording made before the engine took a second look at slow pages (26 Dec 2026) holds one answer for each page. Playing that answer
    // twice would let the engine say "slow again" about something nobody measured, so the second look gets no answer.
    const r = list.length > 1 ? list.shift() : list[0]; if (again && served.has(r)) { missing.push(`${method} ${url} (the second look at a slow page)`); throw new TypeError('not in the recording'); }
    served.add(r); return answer(r);
  }
  return { fetch: replayFetch, now: () => clock, missing, secondLook: () => { again = true; } };
}

/**
 * Audit a recorded website with the engine as it is now, one website after another. missing = addresses this engine asked for that the recording does not have.
 * turns: was the recording made by an engine that lets the groups of pages take turns (engine/src/turns.js)? An older one holds the pages of the old order.
 */
export async function replayAudit({ url, records, psi = [], maxPages = 40, turns = false, run = runAudit }) {
  const R = createReplay(records, { psi }); const real = { fetch: globalThis.fetch, perf: globalThis.performance, now: Date.now };
  const then = Date.parse((records[0] || {}).at) || Date.now(); Date.now = () => then + R.now(); // so the age of a page is its age on the day of the recording
  globalThis.fetch = R.fetch; Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: { now: R.now } });
  try {
    const result = await run({ url, maxPages, turns, concurrency: 1, delay: 0, psi: psi.length > 0, psiKey: psi.length ? 'replay' : '' }, { runtime: 'node', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), headers: { 'user-agent': UA }, log: (m) => { if (/^Asking slow pages a second time/.test(m)) R.secondLook(); } });
    result.startedAt = new Date(then).toISOString(); // a report made from a recording carries the day the website was read
    return { result, missing: R.missing };
  } finally { globalThis.fetch = real.fetch; Date.now = real.now; Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: real.perf }); }
}

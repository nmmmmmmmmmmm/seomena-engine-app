// The pages that rank: each one opened once, saved as it came back. Social networks and video sites are listed but not opened
// (their robots.txt closes them, and a post is not a page the engine can score).
import { idOf, readBody } from './store.mjs';
import { hostOf, siteOf, isSocial } from './host.mjs';
import { NO_INTERNET } from './polite.mjs';
import { isWall } from './wall.mjs';

export const MAX_HTML = 3 * 1024 * 1024; export const SOCIAL_NOTE = 'social network or video site: not opened';

/** { value: how often } for a list. */
export const countOf = (list) => list.reduce((n, x) => ({ ...n, [x]: (n[x] || 0) + 1 }), {});
/** Run fn over the items, n at a time. */
export async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }

async function openPage(url, { polite, headers, timeoutMs }) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await polite.fetch(url, { headers, redirect: 'follow', signal: ctrl.signal }); const type = (r.headers.get('content-type') || '').toLowerCase();
    const base = { finalUrl: r.url || url, status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')) };
    if (r.status !== 200) return { ...base, reason: 'HTTP ' + r.status, ...(r.status === 429 || r.status >= 500 ? { again: true } : {}) };
    if (!/html|xml/.test(type) && type) return { ...base, reason: 'not an HTML page' };
    const { text, ...more } = await readBody(r, MAX_HTML); if (isWall(text)) return { ...base, reason: 'a bot check, not the page', again: true };
    return { ...base, html: text, ...more };
  } catch (e) {
    if (e.message === NO_INTERNET) throw e; // ends the step
    if (e.closedByRobots) return e.refused == null ? { status: null, reason: 'closed by robots.txt' } : { status: e.refused || 0, reason: e.refused ? `turned our crawler away (HTTP ${e.refused})` : 'the website does not answer', again: true };
    return { status: 0, reason: e.name === 'AbortError' ? `no answer in ${Math.round(timeoutMs / 1000)} seconds` : String((e.cause && e.cause.code) || e.message || e).slice(0, 140), again: true };
  } finally { clearTimeout(t); }
}

/** A page that gave no answer is tried once more at the end, and again on the next run, three times in all. */
export async function collectPages({ urls, polite, store, headers, sites = 4, timeoutMs = 60000, onLine = () => {} }) {
  const all = [...new Set(urls)]; const file = (u) => `pages/${idOf(u)}.json.gz`; const saved = (u) => (store.has(file(u)) ? store.readGz(file(u)) : null);
  const open = () => all.filter((u) => { const p = saved(u); return !p || p.again; }); let done = 0;
  const pass = async (list) => {
    done = all.length - list.length; const bySite = new Map(); for (const u of list) { const s = siteOf(hostOf(u)); if (!bySite.has(s)) bySite.set(s, []); bySite.get(s).push(u); }
    await pool([...bySite.values()], sites, async (mine) => {
      for (const url of mine) {
        const before = saved(url); const p = isSocial(hostOf(url)) ? { status: null, reason: SOCIAL_NOTE } : await openPage(url, { polite, headers, timeoutMs });
        if (p.again) { p.tries = ((before && before.tries) || 0) + 1; if (p.tries >= 3) delete p.again; }
        store.gz(file(url), { url, at: new Date().toISOString(), ...p }); if (++done % 20 === 0 || done === all.length) onLine(`Pages: ${done} of ${all.length}`);
      }
    });
  };
  await pass(open()); const second = open(); if (second.length) { onLine(`Trying ${second.length} page${second.length > 1 ? 's' : ''} once more`); await pass(second); }
  const rows = all.map(saved);
  return { pages: all.length, read: rows.filter((p) => p.html).length, social: rows.filter((p) => p.reason === SOCIAL_NOTE).length, noAnswer: rows.filter((p) => p.tries && !p.html).length, waiting: rows.filter((p) => p.again).length, notRead: countOf(rows.filter((p) => !p.html).map((p) => p.reason)), failed: countOf(rows.filter((p) => p.tries && !p.html).map((p) => p.reason)) };
}

export const readPages = (store) => store.list('pages').map((f) => store.readGz('pages/' + f));

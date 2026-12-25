// Off the website: the facts about a business outside its own site, kept for each website in reports/offsite/<host>.json and turned into
// findings by engine/src/offsite.js. A person looks at the public Google profile and types what it shows; the app never reads Google Maps.
// Two parts the app can read itself: the public directory pages the person named (following robots.txt), and the first places of Google's map
// results (Serper key, one search each, kept 7 days). Phone numbers stay in this file; they never go to the Claude sync folder.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DOMParser } from 'linkedom';
import { checkOffsite, namesIt } from '../../engine/src/offsite.js';
import { phoneOf, phonesInText } from '../../engine/src/phone.js';
import { wholePage } from '../../engine/src/decode.js';
import { fetchHtml, serperRaw } from './content.mjs';
import { langOf } from '../../engine/src/text.js';
import { fileCache } from './strategy/wiki.mjs';
import { InputError } from './validate.mjs';

export const PACK_MAX = 5; export const LISTINGS_MAX = 25; export const RIVALS_MAX = 5; const MAP_BOX = 3;
const YES_NO = ['yes', 'no', '']; const STATES = ['listed', 'missing', '']; const NO_LINK = /^(no|none|-|لا)$/i;
// Not read by the app: Google Maps by our own rule, social networks because they ask for a sign-in.
const NOT_READ = /(^|\.)(google\.[a-z.]+|goo\.gl|g\.page|facebook\.com|instagram\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com|snapchat\.com)$/i;

const text = (v, n = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const pick = (v, list) => (list.includes(v) ? v : '');
const lines = (v, max, n) => (Array.isArray(v) ? v : String(v || '').split(/\r?\n/)).map((x) => text(x, n)).filter(Boolean).slice(0, max);
const day = (now) => now.toISOString().slice(0, 10);
const blank = (o) => Object.values(o).every((v) => v === '' || v == null);
/** A typed number: 1,240 and ١٢٤٠ and 4,6 and ٤٫٦ are all fine. Empty stays empty. */
function number(v, lo, hi, name, whole = false) {
  const t = String(v ?? '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/٬/g, ',').replace(/٫/g, '.').replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.').trim();
  if (!t) return null; const n = Number(t);
  if (!Number.isFinite(n) || n < lo || n > hi || (whole && !Number.isInteger(n))) throw new InputError(`${name} must be a ${whole ? 'whole ' : ''}number from ${lo} to ${hi.toLocaleString('en-US')}.`);
  return n;
}
function link(v) {
  const t = text(v, 500); if (!t) return '';
  let u = null; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/]+\.[a-z]{2,}(:\d+)?(\/|$)/i.test(t) ? t : 'https://' + t.replace(/^\/\//, '')); } catch { u = null; }
  if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new InputError(`Not a web address: ${t.slice(0, 80)}`);
  return u.href;
}
/** Competitors as text, one per line: name | rating | number of reviews. */
export function parseRivals(v) {
  const rows = Array.isArray(v) ? v.map((x) => [x.name, x.rating, x.count]) : String(v || '').split(/\r?\n/).map((l) => l.split('|'));
  return rows.map((p) => p.map((x) => String(x ?? '').trim())).filter((p) => p[0]).slice(0, RIVALS_MAX)
    .map(([name, rating, count]) => ({ name: text(name, 120), rating: number(rating, 1, 5, `The rating of ${text(name, 40)}`), count: number(count, 0, 1e6, `The number of reviews of ${text(name, 40)}`, true) }));
}

/** Clean what the form sent. Every fact keeps its date until it changes, so a date always says when somebody last looked at it. `seen` renews all dates. */
export function cleanOffsite(input = {}, before = {}, now = new Date(), seen = false) {
  const p = input.profile || {}; const r = input.reviews || {}; const today = day(now); const old = before || {};
  const profile = { found: pick(p.found, YES_NO), claimed: pick(p.claimed, YES_NO), name: text(p.name), category: text(p.category, 120), phone: text(p.phone, 40), website: NO_LINK.test(text(p.website)) ? 'no' : link(p.website), hours: pick(p.hours, YES_NO), photos: pick(p.photos, YES_NO) };
  const reviews = { count: number(r.count, 0, 1e6, 'The number of reviews', true), rating: number(r.rating, 1, 5, 'The rating'), replies: pick(r.replies, YES_NO) };
  // date: the newest day of the block; dates: the day of each fact in it.
  const dated = (block, was) => {
    const o = was || {}; if (blank(block)) return { ...block }; const dates = {};
    for (const [k, v] of Object.entries(block)) if (v !== '' && v != null) dates[k] = !seen && o[k] === v ? (o.dates && o.dates[k]) || o.date || today : today;
    return { ...block, date: Object.values(dates).sort().at(-1), dates };
  };
  const rivals = parseRivals(input.rivals).map((x) => { const was = (old.rivals || []).find((y) => y.name === x.name && y.rating === x.rating && y.count === x.count); return { ...x, date: (!seen && was && (was.date || (old.reviews || {}).date)) || today }; });
  const listings = (Array.isArray(input.listings) ? input.listings : []).filter((x) => x && text(x.name)).slice(0, LISTINGS_MAX).map((x) => {
    const row = { name: text(x.name, 80), url: link(x.url), state: pick(x.state, STATES) }; const was = (old.listings || []).find((y) => y.name === row.name) || {}; const kept = was.state === row.state && was.url === row.url;
    return { ...row, ...(row.state ? { date: !seen && kept && was.date ? was.date : today } : {}), ...(kept && was.page ? { page: was.page } : {}) };
  });
  return { names: lines(input.names, 10, 120), profile: dated(profile, old.profile), reviews: dated(reviews, old.reviews), rivals, listings, searches: lines(input.searches, PACK_MAX, 120), pack: old.pack || null };
}

export const offsiteFile = (reportsDir, host) => join(reportsDir, 'offsite', String(host || '').toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9.-]/g, '_') + '.json');
export function loadOffsite(reportsDir, host) { const f = offsiteFile(reportsDir, host); if (!existsSync(f)) return {}; try { return JSON.parse(readFileSync(f, 'utf8')) || {}; } catch { return {}; } }
export function saveOffsite(reportsDir, host, data) { const f = offsiteFile(reportsDir, host); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + '.tmp', JSON.stringify(data, null, 2)); renameSync(f + '.tmp', f); return data; }

/** Phone numbers on a page: tel: and WhatsApp links, and Jordanian numbers in the text. */
export function phonesIn(html) {
  const doc = new DOMParser().parseFromString(wholePage(html), 'text/html'); for (const x of Array.from(doc.querySelectorAll('script,style,noscript,template'))) x.remove();
  const words = [doc.querySelector('title') ? doc.querySelector('title').textContent : '', doc.body ? doc.body.textContent : ''].join(' ').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/\s+/g, ' '); const found = new Set();
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) { const h = a.getAttribute('href') || ''; const m = /^tel:(.+)/i.exec(h) || /(?:wa\.me\/|phone=)\+?(\d{8,15})/i.exec(h); if (m) { let t = m[1]; try { t = decodeURIComponent(t); } catch { /* keep as it is */ } found.add(phoneOf(t)); } }
  for (const n of phonesInText(words)) found.add(n);
  return { phones: [...found].filter(Boolean).slice(0, 12), text: words };
}

/** Read the listing pages the person named. A page that cannot be read says why: that is "not measured", not a mistake in the listing. */
export async function readListings(listings, { names, fetch: f = fetch, now = new Date(), signal = null } = {}) {
  const robotsCache = new Map(); const out = [];
  for (const row of listings || []) {
    const { page, ...rest } = row;
    if (row.state !== 'listed' || !row.url) { out.push(rest); continue; }
    if (NOT_READ.test(new URL(row.url).hostname)) { out.push({ ...rest, page: { error: 'please look at this one yourself: the app does not read it' } }); continue; }
    try { const { html } = await fetchHtml(row.url, { fetch: f, signal, robotsCache }); const x = phonesIn(html); out.push({ ...rest, page: { date: day(now), nameFound: namesIt(x.text, names), phones: x.phones } }); } catch (e) { if (signal && signal.aborted) throw e; out.push({ ...rest, page: { error: text((e && e.message) || e, 120) } }); }
  }
  return out;
}

/**
 * The first three places of Google's map results for the main searches, as many as the map box on a results page shows. From Serper's list of places:
 * its answer for a results page holds no map box any more (none in 45 real answers on 25 Dec 2026). Only the names are kept.
 */
export async function readPack(searches, { key, gl = 'jo', cacheDir = null, fetch: f = fetch, signal = null } = {}) {
  const list = [...new Set(lines(searches, PACK_MAX, 120))];
  if (!list.length) throw new InputError('Write the main searches first, one per line.'); if (!key) throw new InputError('Add the Serper key in Settings (2,500 free searches) to look at the map results.');
  const store = fileCache(cacheDir, 'serp'); const rows = []; let calls = 0;
  for (const q of list) {
    const ck = `serper-places|${gl}|${langOf(q)}|${q}`; let names = store.get(ck, 7 * 86400000); let date = names ? store.day(ck) : null;
    if (!names) { const raw = await serperRaw({ q, key, gl, list: 'places', fetch: f, signal }); names = (raw.places || []).map((p) => text(p.title, 120)).filter(Boolean).slice(0, MAP_BOX); calls++; if (names.length) store.set(ck, names); date = day(new Date()); }
    rows.push({ q, date, names });
  }
  return { date: rows.map((r) => r.date).filter(Boolean).sort()[0] || null, country: gl.toUpperCase(), rows, calls };
}

/** The findings for one audit. names: the business in Arabic and English. vis: the JSON of its last AI visibility run, or null. */
export function offsiteOf(R, data, { names = [], vis = null } = {}) {
  const ai = vis && Array.isArray(vis.gapSources) ? { date: text(vis.at || vis.startedAt, 30).slice(0, 10) || null, sites: vis.gapSources.slice(0, 10) } : null;
  return checkOffsite(data || {}, { host: R.site.host, phones: (R.stats && R.stats.phones) || [], names }, ai);
}

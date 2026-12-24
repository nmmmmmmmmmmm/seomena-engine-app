// Free keyword data that does not need Google: Wikipedia interest (Wikimedia Analytics API, CC0, no key) and Open PageRank
// domain strength (free key, 30,000 domains a month). Wikipedia pageviews are an interest index for a topic, not search volume:
// Arabic Wikipedia readers come from every Arab country, so treat the numbers as relative (this topic vs that topic, this
// month vs last year). "Most read in Jordan" uses the top-per-country endpoint, which is the one country-level signal.
// Wikimedia asks every client to send a descriptive User-Agent with contact details; requests are sequential and cached.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { langOf, stems } from '../../../engine/src/text.js';

export const WIKI_UA = 'SEOMENAEngine/2.1 (https://seo-mena.com; hello@seo-mena.com) node-fetch';
const DAY = 86400000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A small JSON file cache next to the autocomplete cache (userData/cache/<name>). */
export function fileCache(cacheDir, name) {
  const dir = cacheDir ? join(cacheDir, '..', name) : null; if (dir) mkdirSync(dir, { recursive: true });
  const file = (k) => join(dir, createHash('sha1').update(k).digest('hex') + '.json');
  return {
    get(k, maxAge) { if (!dir || !existsSync(file(k))) return null; try { const j = JSON.parse(readFileSync(file(k), 'utf8')); return Date.now() - j.t < maxAge ? j.v : null; } catch { return null; } },
    set(k, v) { if (dir) writeFileSync(file(k), JSON.stringify({ t: Date.now(), v })); },
    /** The day a kept answer came in, so a number from the cache still shows its real date. */
    day(k) { if (!dir || !existsSync(file(k))) return null; try { return new Date(JSON.parse(readFileSync(file(k), 'utf8')).t).toISOString().slice(0, 10); } catch { return null; } },
  };
}
const cache = (cacheDir) => fileCache(cacheDir, 'wiki');
async function getJson(url, { fetch: f, headers = {} }) {
  const r = await f(url, { headers: { 'user-agent': WIKI_UA, 'api-user-agent': WIKI_UA, accept: 'application/json', ...headers } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Wikimedia HTTP ${r.status}`);
  return r.json();
}
const ym = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

/** The Wikipedia article that best matches a keyword (title search; content-word overlap of 50%+ required). */
export async function findArticle(keyword, { lang, fetch: f = fetch } = {}) {
  const L = lang || langOf(keyword);
  const j = await getJson(`https://${L}.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(keyword)}&limit=5`, { fetch: f });
  const ks = new Set(stems(keyword));
  let best = null;
  for (const p of (j && j.pages) || []) {
    const ts = new Set(stems(p.title)); const inter = [...ts].filter((x) => ks.has(x)).length;
    const score = ts.size ? inter / Math.max(ts.size, Math.min(ks.size, 3)) : 0;
    if (!best || score > best.score) best = { title: p.title, key: p.key || p.title.replace(/ /g, '_'), score };
  }
  return best && best.score >= 0.5 ? { lang: L, title: best.title, key: best.key, url: `https://${L}.wikipedia.org/wiki/${encodeURIComponent(best.key)}` } : null;
}

/** Monthly pageviews (people, all devices) of an article for the last 12 full months. */
export async function monthlyViews(article, { fetch: f = fetch, now = new Date() } = {}) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - DAY); // last day of last month
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${article.lang}.wikipedia/all-access/user/${encodeURIComponent(article.key)}/monthly/${ym(start)}0100/${ym(end)}${String(end.getUTCDate()).padStart(2, '0')}00`;
  const j = await getJson(url, { fetch: f });
  return ((j && j.items) || []).map((x) => ({ month: String(x.timestamp).slice(0, 6), views: x.views }));
}

/** Interest index per keyword: matched article, 12 monthly values, median, 3-month trend and peak month. */
export async function wikiDemand(keywords, { fetch: f = fetch, cacheDir = null, delayMs = 150 } = {}) {
  const C = cache(cacheDir); const out = [];
  for (const kw of keywords) {
    const ck = 'demand:' + kw; const hit = C.get(ck, 7 * DAY);
    if (hit) { out.push(hit); continue; }
    let row = { keyword: kw, lang: langOf(kw), article: null, url: '', monthly: [], median: null, trend: null, peak: null, note: '' };
    try {
      const a = await findArticle(kw, { fetch: f });
      if (!a) row.note = 'No matching Wikipedia article';
      else {
        const m = await monthlyViews(a, { fetch: f }); const v = m.map((x) => x.views).sort((x, y) => x - y);
        const last3 = m.slice(-3).reduce((s, x) => s + x.views, 0); const prev3 = m.slice(-6, -3).reduce((s, x) => s + x.views, 0);
        const peak = m.reduce((b, x) => (!b || x.views > b.views ? x : b), null);
        row = { ...row, article: a.title, url: a.url, monthly: m, median: v.length ? v[Math.floor((v.length - 1) / 2)] : null, trend: prev3 ? Math.round(((last3 - prev3) / prev3) * 100) : null, peak: peak ? peak.month : null };
      }
      C.set(ck, row);
    } catch (e) { row.note = e.message; }
    out.push(row); await sleep(delayMs);
  }
  return out;
}

/** Most-read Wikipedia articles from one country last month (Arabic and English Wikipedia only). */
export async function topInCountry({ country = 'JO', fetch: f = fetch, cacheDir = null, now = new Date(), limit = 60 } = {}) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - DAY);
  const yy = d.getUTCFullYear(); const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const C = cache(cacheDir); const ck = `top:${country}:${yy}${mm}`; const hit = C.get(ck, 30 * DAY); if (hit) return hit;
  const j = await getJson(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top-per-country/${country}/all-access/${yy}/${mm}/all-days`, { fetch: f });
  const arts = ((j && j.items && j.items[0] && j.items[0].articles) || [])
    .filter((a) => /^(ar|en)\.wikipedia$/.test(a.project) && !/^(Special|خاص|Main_Page|الصفحة_الرئيسية|Wikipedia|ويكيبيديا|Portal|بوابة|File|ملف):?/i.test(a.article) && a.article !== '-')
    .slice(0, limit).map((a) => ({ article: a.article.replace(/_/g, ' '), project: a.project, views: a.views_ceil, rank: a.rank, url: `https://${a.project.replace('.wikipedia', '')}.wikipedia.org/wiki/${encodeURIComponent(a.article)}` }));
  const res = { country, month: `${yy}-${mm}`, articles: arts, note: 'Views are rounded up to the nearest 100 by Wikimedia (privacy).' };
  C.set(ck, res); return res;
}

/** Open PageRank (0-10, from the Common Crawl link graph) for up to 100 domains. */
export async function openPageRank(domainsOrUrls, { key, fetch: f = fetch } = {}) {
  const domains = [...new Set(domainsOrUrls.map((x) => { try { return new URL(/^https?:/.test(x) ? x : 'https://' + x).hostname.replace(/^www\./, ''); } catch { return null; } }).filter(Boolean))].slice(0, 100);
  if (!domains.length) return [];
  const r = await f('https://openpagerank.keywordseverywhere.com/v1/domains/bulk', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ domains }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String(`Open PageRank: HTTP ${r.status} ${j.message || j.error || ''}`).split(key).join('[key]').trim());
  return (j.results || []).map((x) => ({ domain: x.domain, found: x.found !== false, rank: x.rank ?? null, pageRank: x.open_page_rank ?? null, referringDomains: x.referring_domains ?? null }));
}

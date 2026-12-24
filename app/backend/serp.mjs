// Keyword SERP check (Toolbox → Keyword data): Google top 10 per keyword from Serper, domain strength from Open PageRank,
// then the engine's analysis (engine/src/serp.js): difficulty estimate, intent, SERP features, weak spots and clusters.
// Serper answers are cached 7 days and Open PageRank values 30 days, so re-checking a list costs nothing.
// Keys stay in the main process and are never part of an error, a cache file or a report.
import { fromSerper, analyzeSerp, clusterSerps } from '../../engine/src/serp.js';
import { langOf } from '../../engine/src/text.js';
import { serperRaw } from './content.mjs';
import { fileCache, openPageRank } from './strategy/wiki.mjs';

const DAY = 86400000;
export const SERP_MAX_KEYWORDS = 20;

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

/** One Google results page from Serper, kept 7 days. date: the day Google was asked, also when the answer comes from the cache. */
export async function readSerp(q, { key, gl = 'jo', store, fetch: f = fetch, signal = null }) {
  const ck = `serper|${gl}|${langOf(q)}|${q}`; const had = store.get(ck, 7 * DAY);
  if (had) return { raw: had, cached: true, date: store.day(ck) };
  const raw = await serperRaw({ q, key, gl, fetch: f, signal });
  store.set(ck, { organic: raw.organic, answerBox: raw.answerBox ? 1 : 0, knowledgeGraph: raw.knowledgeGraph ? 1 : 0, peopleAlsoAsk: raw.peopleAlsoAsk, relatedSearches: raw.relatedSearches, places: raw.places, topStories: raw.topStories, videos: raw.videos, images: raw.images, shopping: raw.shopping });
  return { raw, cached: false, date: new Date().toISOString().slice(0, 10) };
}

export async function serpCheck({ keywords, gl = 'jo', you = '', serperKey, oprKey = null, cacheDir = null, fetch: f = fetch, minShared = 3, concurrency = 3, assume = false, signal = null, onProgress = () => {} }) {
  const kws = [...new Set((keywords || []).map((k) => String(k).trim()).filter(Boolean))].slice(0, SERP_MAX_KEYWORDS);
  if (!kws.length) throw new Error('Write one keyword per line.');
  if (!serperKey) throw new Error('Add the Serper key in Settings (2,500 free searches) to check the Google top 10.');
  let calls = 0; let cached = 0; let done = 0; const store = fileCache(cacheDir, 'serp'); const dates = [];
  const serps = await pool(kws, concurrency, async (kw, i) => {
    const a = await readSerp(kw, { key: serperKey, gl, store, fetch: f, signal }); if (a.cached) cached++; else calls++; dates[i] = a.date; const raw = a.raw;
    onProgress({ done: ++done, of: kws.length, keyword: kw });
    return fromSerper(raw);
  });

  // Domain strength for every domain in the top 10s: cached values first, then one bulk call per 100 domains.
  const opr = {}; let oprLookups = 0; let oprNote = null;
  if (oprKey) {
    const O = fileCache(cacheDir, 'opr');
    const domains = [...new Set(serps.flatMap((s) => s.organic.map((o) => { try { return new URL(o.url).hostname.toLowerCase().replace(/^(www|m|ar|en)\./, ''); } catch { return null; } }).filter(Boolean)))];
    const missing = [];
    for (const d of domains) { const v = O.get('opr|' + d, 30 * DAY); if (v && v.pageRank != null) opr[d] = v.pageRank; else if (!v) missing.push(d); }
    try {
      for (let i = 0; i < missing.length; i += 100) {
        const res = await openPageRank(missing.slice(i, i + 100), { key: oprKey, fetch: f }); oprLookups += Math.min(100, missing.length - i);
        for (const r of res) { O.set('opr|' + r.domain, { pageRank: r.found ? r.pageRank : null }); if (r.found && r.pageRank != null) opr[r.domain] = r.pageRank; }
      }
    } catch (e) { oprNote = String(e.message || e).split(oprKey).join('[key]'); }
  }

  const rows = serps.map((s, i) => ({ ...analyzeSerp(s, { keyword: kws[i], opr, you, assume }), date: dates[i] }));
  const clusters = clusterSerps(serps.map((s, i) => ({ keyword: kws[i], urls: s.organic.map((o) => o.url) })), { minShared });
  return { gl, rows, clusters, minShared, usage: { serperCalls: calls, cached, oprLookups }, oprNote, hasOpr: !!oprKey };
}

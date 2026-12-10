// Keyword ideas from free autocomplete sources (Google web, YouTube, Bing), with expansion, a disk cache and a gentle rate.
// Autocomplete lists real queries people type, most popular first. It does not give search volumes; the demand
// signals we keep (which sources, how often, which position, how little was typed) are estimates and are labelled so.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { normKey, isArabic, stems, STOPWORDS } from './normalize.mjs';

export const SOURCES = ['google', 'youtube', 'bing'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
export class BlockedError extends Error { constructor(source, why) { super(`${source} stopped answering (${why})`); this.name = 'BlockedError'; this.source = source; } }

export function suggestUrl(source, q, { lang = 'ar', geo = 'JO' } = {}) {
  const e = encodeURIComponent(q);
  if (source === 'bing') return `https://api.bing.com/osjson.aspx?query=${e}&market=${lang === 'ar' ? 'ar-XA' : 'en-US'}`;
  const yt = source === 'youtube' ? '&ds=yt' : '';
  return `https://suggestqueries.google.com/complete/search?client=firefox${yt}&hl=${lang}&gl=${geo.toLowerCase()}&ie=UTF-8&oe=UTF-8&q=${e}`;
}

// Response: ["query", ["s1", "s2", ...], ...]
export function parseSuggest(text) {
  const j = JSON.parse(text);
  if (!Array.isArray(j) || !Array.isArray(j[1])) throw new Error('unexpected answer');
  return j[1].map((s) => String(s).trim()).filter(Boolean).slice(0, 15);
}

const sleep = (ms, signal) => new Promise((ok) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); if (signal) signal.removeEventListener('abort', done); ok(); } if (signal) signal.addEventListener('abort', done, { once: true }); });
const abortError = () => { const e = new Error('Cancelled'); e.name = 'AbortError'; return e; };

// One client per run: rate limit per source, disk cache (7 days), backoff, and "blocked" after repeated refusals.
export function createSuggestClient({ fetch: f = fetch, cacheDir = null, delayMs = 350, ttlMs = 7 * 864e5, signal = null, now = () => Date.now() } = {}) {
  const last = {}; const strikes = {}; const blocked = new Set(); let calls = 0; let cached = 0;
  if (cacheDir) mkdirSync(cacheDir, { recursive: true });
  const cacheFile = (url) => (cacheDir ? join(cacheDir, createHash('sha1').update(url).digest('hex') + '.json') : null);
  async function get(source, q, opts = {}) {
    if (signal && signal.aborted) throw abortError();
    if (blocked.has(source)) return null;
    const url = suggestUrl(source, q, opts); const cf = cacheFile(url);
    if (cf && existsSync(cf)) {
      try { const c = JSON.parse(readFileSync(cf, 'utf8')); if (now() - c.at < ttlMs) { cached++; return c.list; } } catch { /* refetch */ }
    }
    const wait = (last[source] || 0) + delayMs + Math.floor(Math.random() * delayMs * 0.4) - now();
    if (wait > 0) await sleep(wait, signal);
    if (signal && signal.aborted) throw abortError();
    for (let attempt = 0; attempt < 3; attempt++) {
      last[source] = now(); calls++;
      let r;
      try { r = await f(url, { headers: { 'user-agent': UA, accept: 'application/json,text/javascript,*/*' }, signal: signal || undefined }); } catch (e) {
        if (signal && signal.aborted) throw abortError();
        if (attempt === 2) return [];
        await sleep(1000 * (attempt + 1), signal); continue;
      }
      if (r.status === 429 || r.status === 503 || r.status === 403) {
        strikes[source] = (strikes[source] || 0) + 1;
        if (strikes[source] >= 3) { blocked.add(source); throw new BlockedError(source, 'HTTP ' + r.status); }
        await sleep(4000 * strikes[source], signal); continue;
      }
      if (!r.ok) return [];
      const buf = Buffer.from(await r.arrayBuffer());
      const text = new TextDecoder('utf-8').decode(buf);
      if (/^\s*</.test(text)) { strikes[source] = (strikes[source] || 0) + 1; if (strikes[source] >= 3) { blocked.add(source); throw new BlockedError(source, 'not JSON'); } return []; }
      let list; try { list = parseSuggest(text); } catch { return []; }
      strikes[source] = 0;
      if (cf) { try { writeFileSync(cf, JSON.stringify({ at: now(), list })); } catch { /* cache is optional */ } }
      return list;
    }
    return [];
  }
  return { get, stats: () => ({ calls, cached, blocked: [...blocked] }) };
}

// Question words and modifiers that customers put before or after a service.
export const MODIFIERS = {
  ar: { before: ['كيف', 'ما هو', 'ما هي', 'افضل', 'سعر', 'اسعار', 'كم', 'هل', 'وين', 'شو', 'ليش', 'متى', 'رقم', 'عروض', 'تجربتي'], after: ['سعر', 'في', 'قريب', 'رقم', 'افضل', 'تجربة', 'او', 'مع'] },
  en: { before: ['how', 'what is', 'best', 'price of', 'cost of', 'is', 'can', 'why', 'when', 'where', 'which'], after: ['price', 'cost', 'near me', 'in', 'vs', 'for', 'reviews', 'best'] },
};
const LETTERS = { ar: 'ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي'.split(' '), en: 'abcdefghijklmnopqrstuvwxyz'.split('') };
export const DEPTHS = { quick: { letters: false, second: 0 }, standard: { letters: true, second: 0 }, deep: { letters: true, second: 12 } };

// Queries to send for one seed. A query that ends with a whole word gets a trailing space: without it Google and Bing
// complete the last word itself ("شركة سيو" -> "شركة سيولة", "شركة سيوز"), with it they suggest the next word
// ("شركة سيو في عمان"). Letter queries ("شركة سيو ب") stay as they are, because completing that letter is the point.
export function expansionQueries(seed, lang, depth = 'standard') {
  const s = String(seed).trim(); const m = MODIFIERS[lang] || MODIFIERS.en; const d = DEPTHS[depth] || DEPTHS.standard;
  const next = (w) => (STOPWORDS.has(normKey(w)) ? `${s} ${w} ` : `${s} ${w}`); // "في " asks for a place; "سعر" may become "اسعار"
  const q = [`${s} `, ...m.before.map((w) => `${w} ${s} `), ...m.after.map(next)];
  if (d.letters) q.push(...(LETTERS[lang] || LETTERS.en).map((l) => `${s} ${l}`));
  return [...new Set(q)];
}

// Keeps a suggestion only when it contains the seed's words (light stems, so "عيادات" matches "عيادة" and "agencies"
// matches "agency"). Short seeds need every word; seeds of 4+ words need three quarters. Drops completions of a
// different word that only starts like the seed, and suggestions about something else.
export function seedFilter(seed) {
  const want = stems(seed);
  if (!want.length) return () => true;
  const need = want.length <= 3 ? want.length : Math.ceil(want.length * 0.75);
  return (kw) => { const have = new Set(stems(kw)); return want.filter((w) => have.has(w)).length >= need; };
}

// Collects suggestions into one record per normalised keyword.
export function createCollector() {
  const map = new Map();
  function add(list, { source, query, lang }) {
    list.forEach((kw, pos) => {
      const key = normKey(kw); if (!key || key.length < 2) return;
      let r = map.get(key);
      if (!r) { r = { keyword: kw, key, lang: lang || (isArabic(kw) ? 'ar' : 'en'), sources: new Set(), hits: 0, bestPos: 99, minTyped: 1, seeds: new Set() }; map.set(key, r); }
      r.sources.add(source); r.hits++; r.bestPos = Math.min(r.bestPos, pos);
      const typed = Math.min(1, normKey(query).length / Math.max(1, key.length));
      r.minTyped = Math.min(r.minTyped, typed);
    });
  }
  const list = () => [...map.values()].map((r) => ({ ...r, sources: [...r.sources], seeds: [...r.seeds] }));
  return { add, list, size: () => map.size, map };
}

// Expands seeds through the sources. onProgress({done, total, line}). Returns { keywords, stats, notes }.
export async function expandSeeds(seeds, { client, langs = null, geo = 'JO', depth = 'standard', sources = SOURCES, onProgress = () => {}, signal = null, maxKeywords = 3000 } = {}) {
  const col = createCollector(); const notes = [];
  const jobs = []; const filters = new Map(); let offTopic = 0;
  const keep = (list, seed) => { const ok = filters.get(seed) || seedFilter(seed); filters.set(seed, ok); const out = list.filter(ok); offTopic += list.length - out.length; return out; };
  for (const sd of seeds) {
    const lang = sd.lang || (isArabic(sd.text) ? 'ar' : 'en');
    if (langs && !langs.includes(lang)) continue;
    for (const q of expansionQueries(sd.text, lang, depth)) for (const src of sources) jobs.push({ q, src, lang, seed: sd.text });
  }
  let done = 0; const total = jobs.length;
  // Each source runs its own queue so one slow or blocked source does not hold the others.
  const bySource = Object.fromEntries(sources.map((s) => [s, jobs.filter((j) => j.src === s)]));
  await Promise.all(Object.entries(bySource).map(async ([src, list]) => {
    for (const j of list) {
      if (signal && signal.aborted) throw abortError();
      if (col.size() >= maxKeywords) { done++; continue; }
      try {
        const res = keep((await client.get(src, j.q, { lang: j.lang, geo })) || [], j.seed);
        if (res.length) { col.add(res, { source: src, query: j.q, lang: j.lang }); for (const k of res) { const r = col.map.get(normKey(k)); if (r) r.seeds.add(j.seed); } }
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        if (e.name === 'BlockedError') { notes.push(e.message + '; the run continued with the other sources.'); done += list.length - list.indexOf(j); onProgress({ done, total, line: e.message }); return; }
      }
      done++;
      if (done % 10 === 0 || done === total) onProgress({ done, total, line: `Keyword ideas: ${done}/${total} lookups, ${col.size()} keywords` });
    }
  }));
  // Deep: expand the strongest suggestions once more.
  const second = (DEPTHS[depth] || DEPTHS.standard).second;
  if (second) {
    const top = col.list().filter((r) => r.sources.length >= 2).sort((a, b) => a.bestPos - b.bestPos || b.hits - a.hits).slice(0, second);
    for (const r of top) for (const src of sources) {
      if (signal && signal.aborted) throw abortError();
      try {
        const res = keep((await client.get(src, `${r.keyword} `, { lang: r.lang, geo })) || [], r.seeds[0] || r.keyword);
        if (res.length) { col.add(res, { source: src, query: r.keyword, lang: r.lang }); for (const k of res) { const x = col.map.get(normKey(k)); if (x) for (const sd of r.seeds) x.seeds.add(sd); } }
      } catch (e) { if (e.name === 'AbortError') throw e; }
    }
  }
  if (offTopic) notes.push(`${offTopic} suggestions were left out because they did not contain the seed words (often a different word that only starts the same way).`);
  return { keywords: col.list(), stats: { ...client.stats(), offTopic }, notes };
}

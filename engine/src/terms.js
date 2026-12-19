// SEO MENA Engine — content model built from the pages that rank for a keyword (Surfer-style guidelines, our own method).
// Input: pages read with page.js (rank order). Output: terms to use with count ranges, structure ranges, heading terms,
// questions and "fact topics" (things competitors state with numbers). Everything is counted on Arabic/English light stems.
//
// Method (documented so the numbers can be checked):
//  · Candidates are 1-3 word phrases from body sentences (never across sentences), not starting/ending with a stop word.
//  · A phrase must appear on at least max(2, 25% of pages). Importance = (df/N)^1.3 × log2(1 + median count where used)
//    × (1 + 0.35·(words−1)) × 1.25 if it shares a stem with the keyword × (1 + 0.5·heading df/N).
//  · A single word that mostly appears inside a kept longer phrase is dropped (count ≤ 1.25 × the phrase's count).
//  · Count ranges are competitor densities (per 1,000 words) scaled to the target length: min = P25 of the pages that use it
//    (at least 1), max = P90 of all pages (at least min + 1).
//  · Structure ranges: words, headings, paragraphs and images between the 40th and 80th percentile of competitors.
import { norm, tokenize, tokenizeRaw, stems, stem, ngrams, sentences, clauses, pct, median, isStop, langOf, stemSeq, countPhrase } from './text.js';

export const TERMS_VERSION = '1.0';

// Words that are on almost every website and say nothing about the topic.
const GENERIC = new Set(['copyright', 'privacy', 'policy', 'cookie', 'cookies', 'contact', 'home', 'login', 'sign', 'menu', 'search', 'share', 'read', 'more', 'click', 'page', 'website', 'site', 'rights', 'reserved', 'terms', 'subscribe', 'newsletter', 'email', 'phone', 'call', 'whatsapp', 'facebook', 'instagram', 'twitter', 'linkedin', 'youtube', 'tiktok',
  'حقوق', 'محفوظه', 'الخصوصيه', 'سياسه', 'تواصل', 'اتصل', 'اتصال', 'الرئيسيه', 'رئيسيه', 'القائمه', 'بحث', 'شارك', 'المزيد', 'اقرا', 'اضغط', 'الموقع', 'موقع', 'اشترك', 'البريد', 'هاتف', 'واتساب', 'فيسبوك', 'انستغرام', 'تويتر', 'يوتيوب', 'تيك'].map((w) => stem(norm(w))));
const generic = (key) => key.split(' ').every((p) => GENERIC.has(p) || /^\d+([.,]\d+)*$/.test(p) || isStop(p));

function pageGrams(P) {
  const body = new Map(); const surf = new Map(); const head = new Set();
  for (const b of P.blocks) {
    const texts = b.type === 'h' ? clauses(b.text) : sentences(b.text).flatMap(clauses);
    for (const s of texts) {
      const tr = tokenizeRaw(s).filter((t) => t.n);
      for (const g of ngrams(tr.map((t) => t.n), 3, tr.map((t) => t.raw))) {
        const m = surf.get(g.key) || new Map(); m.set(g.surface, (m.get(g.surface) || 0) + 1); surf.set(g.key, m);
        if (b.type === 'h') { head.add(g.key); continue; }
        body.set(g.key, (body.get(g.key) || 0) + 1);
      }
    }
  }
  return { body, surf, head, words: Math.max(1, P.words || 1) };
}

/**
 * Build the content model.
 * @param {object} o
 * @param {string} o.keyword main keyword (Arabic or English)
 * @param {object[]} o.pages competitor pages from readPage(), best-ranked first
 * @param {string[]} [o.extraQuestions] questions from autocomplete / People Also Ask
 * @param {number} [o.maxTerms]
 */
export function buildModel({ keyword, pages, extraQuestions = [], maxTerms = 60 }) {
  const P = (pages || []).filter((p) => p && p.blocks && p.words >= 80);
  const N = P.length;
  const kwKey = tokenize(keyword).map((t) => (isStop(t) ? t : stem(t))).join(' ');
  const kwStems = new Set(stems(keyword));
  const G = P.map(pageGrams);
  const df = new Map(); const hdf = new Map(); const surfaces = new Map();
  G.forEach((g) => {
    const seen = new Set([...g.body.keys(), ...g.head]);
    for (const k of seen) df.set(k, (df.get(k) || 0) + 1);
    for (const k of g.head) hdf.set(k, (hdf.get(k) || 0) + 1);
    for (const [k, m] of g.surf) { const s = surfaces.get(k) || new Map(); for (const [x, c] of m) s.set(x, (s.get(x) || 0) + c); surfaces.set(k, s); }
  });
  const minDf = N <= 1 ? 1 : Math.max(2, Math.ceil(0.25 * N));
  const cand = [];
  for (const [k, d] of df) {
    if (d < minDf || generic(k)) continue;
    const counts = G.map((g) => g.body.get(k) || 0);
    const used = counts.filter((c) => c > 0);
    if (!used.length) continue;
    const n = k.split(' ').length;
    const total = counts.reduce((a, b) => a + b, 0);
    if (N <= 1 && total < 2) continue;
    const related = k.split(' ').some((p) => kwStems.has(p));
    const imp = Math.pow(d / N, 1.3) * Math.log2(1 + median(used)) * (1 + 0.35 * (n - 1)) * (related ? 1.25 : 1) * (1 + 0.5 * ((hdf.get(k) || 0) / N));
    cand.push({ key: k, n, df: d, hdf: hdf.get(k) || 0, counts, total, imp });
  }
  cand.sort((a, b) => b.imp - a.imp);
  // Drop shorter phrases that live mostly inside a longer kept phrase.
  const kept = [];
  for (const c of cand) {
    if (kept.length >= maxTerms * 2) break;
    const inside = kept.find((k) => k.n > c.n && ` ${k.key} `.includes(` ${c.key} `) && c.total <= 1.25 * k.total);
    if (!inside) kept.push(c);
  }
  // A longer phrase found after its parts were kept can also absorb them.
  const final = kept.filter((c) => !kept.some((k) => k.n > c.n && ` ${k.key} `.includes(` ${c.key} `) && c.total <= 1.25 * k.total)).slice(0, maxTerms);
  const medWords = median(P.map((p) => p.words));
  const terms = final.map((c) => {
    const dens = c.counts.map((x, i) => (x / G[i].words) * 1000);
    const usedDens = dens.filter((x, i) => c.counts[i] > 0);
    return {
      key: c.key, term: displayOf(surfaces.get(c.key), c.key), words: c.n,
      df: c.df, pages: N, hdf: c.hdf, importance: Math.round(c.imp * 1000) / 1000,
      density: { p25used: pct(usedDens, 0.25), p90: pct(dens, 0.9), median: median(dens) },
      tier: c.df / N >= 0.6 ? 'core' : c.df / N >= 0.4 ? 'strong' : 'extra',
    };
  });
  // The main keyword is always a term. Its counts are measured directly (it can be longer than 3 words).
  if (kwKey) {
    const kc = P.map((p) => p.blocks.reduce((a, b) => a + countPhrase(stemSeq(b.text), kwKey), 0));
    const kd = kc.map((x, i) => (x / G[i].words) * 1000); const used = kd.filter((x, i) => kc[i] > 0);
    const hk = P.filter((p) => p.blocks.some((b) => b.type === 'h' && countPhrase(stemSeq(b.text), kwKey) > 0)).length;
    const prim = { key: kwKey, term: String(keyword).trim(), words: kwKey.split(' ').length, df: kc.filter((x) => x > 0).length, pages: N, hdf: hk, importance: terms.length ? terms[0].importance : 1,
      density: { p25used: used.length ? pct(used, 0.25) : 2, p90: Math.max(pct(kd, 0.9), used.length ? pct(used, 0.25) : 4), median: median(kd) }, tier: 'core', primary: true };
    const i = terms.findIndex((t) => t.key === kwKey);
    if (i >= 0) terms.splice(i, 1);
    terms.unshift(prim);
  }

  const range = (arr, lo = 0.4, hi = 0.8, minGap = 1) => { const a = Math.round(pct(arr, lo)); const b = Math.max(a + minGap, Math.round(pct(arr, hi))); return [a, b]; };
  const structure = N ? {
    words: range(P.map((p) => p.words), 0.4, 0.8, 100),
    headings: range(P.map((p) => p.headings.length)),
    paragraphs: range(P.map((p) => p.paragraphs), 0.4, 0.8, 2),
    images: (() => { const [a, b] = range(P.map((p) => p.images)); return [Math.max(median(P.map((p) => p.images)) >= 1 ? 1 : 0, a), b]; })(),
  } : { words: [600, 1200], headings: [4, 10], paragraphs: [8, 20], images: [1, 4] };

  // Heading terms: phrases that 30%+ of pages (at least 2) use in their headings, not just the keyword's own words,
  // and not a shorter phrase already inside a kept longer one.
  const hc = [...hdf.entries()].filter(([k, d]) => d >= Math.max(2, Math.ceil(0.3 * N)) && !generic(k) && !k.split(' ').every((p) => kwStems.has(p) || isStop(p)))
    .sort((a, b) => b[1] - a[1] || b[0].split(' ').length - a[0].split(' ').length);
  const hk = [];
  for (const [k, d] of hc) { if (hk.some(([x]) => ` ${x} `.includes(` ${k} `))) continue; hk.push([k, d]); }
  const headingTerms = hk.filter(([k]) => !hk.some(([x]) => x !== k && ` ${x} `.includes(` ${k} `))).slice(0, 12)
    .map(([k, d]) => ({ key: k, term: displayOf(surfaces.get(k), k), hdf: d }));

  const questions = mergeQuestions([...P.flatMap((p, i) => p.questions.map((q) => ({ q, src: 'competitor', page: i }))), ...extraQuestions.map((q) => ({ q, src: 'search' }))]);
  const factTopics = buildFactTopics(P, terms, kwStems);

  return {
    version: TERMS_VERSION, keyword: String(keyword).trim(), keywordKey: kwKey, lang: langOf(keyword + ' ' + P.map((p) => p.title).join(' ')),
    pages: N, medianWords: Math.round(medWords), structure, terms, headingTerms, questions, factTopics,
    competitors: P.map((p, i) => ({ rank: i + 1, url: p.url, title: p.title, words: p.words, headings: p.headings.length, paragraphs: p.paragraphs, images: p.images, schema: p.schema.slice(0, 6), numbers: p.numbers, sources: p.sources, hasPrice: p.hasPrice, hasDate: p.hasDateText })),
    signals: { priceShare: N ? P.filter((p) => p.hasPrice).length / N : 0, dateShare: N ? P.filter((p) => p.hasDateText).length / N : 0, faqShare: N ? P.filter((p) => p.faq || p.questions.length >= 2).length / N : 0, tableShare: N ? P.filter((p) => p.tables > 0).length / N : 0 },
  };
}

function displayOf(m, key) {
  if (!m || !m.size) return key;
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
}

/** Merge near-duplicate questions (same content stems, Jaccard ≥ 0.6); keep the shortest wording and how many sources asked it. */
export function mergeQuestions(list) {
  const out = [];
  for (const { q, src, page } of list) {
    const text = String(q || '').trim(); if (!text || text.length > 160) continue;
    const s = new Set(stems(text)); if (!s.size) continue;
    const hit = out.find((o) => jaccard(o.stems, s) >= 0.6);
    if (hit) { hit.count++; if (src === 'search') hit.search = true; if (page != null) hit.pages.add(page); if (text.length < hit.q.length) hit.q = text; }
    else out.push({ q: text, stems: s, count: 1, search: src === 'search', pages: new Set(page != null ? [page] : []) });
  }
  return out.sort((a, b) => (b.pages.size + (b.search ? 1 : 0)) - (a.pages.size + (a.search ? 1 : 0)) || b.count - a.count)
    .slice(0, 25).map((o) => ({ q: o.q, pages: o.pages.size, search: o.search, stems: [...o.stems] }));
}
export function jaccard(a, b) { let i = 0; for (const x of a) if (b.has(x)) i++; const u = a.size + b.size - i; return u ? i / u : 0; }

// Fact topics: specific terms (not just the keyword itself) that competitors state with a number or a definition on 2+ pages.
// Numeric topics come first; each keeps up to 3 example sentences so the writer sees the kind of fact (prices, times, counts).
function buildFactTopics(P, terms, kwStems) {
  const out = [];
  const topical = terms.filter((t) => !t.primary && !t.key.split(' ').every((p) => kwStems.has(p) || isStop(p)) && (t.words >= 2 || t.tier !== 'extra'));
  for (const t of topical.slice(0, 50)) {
    const parts = t.key.split(' ').filter((x) => !isStop(x));
    const ex = []; const pagesWith = new Set(); let numeric = 0;
    P.forEach((p, i) => {
      for (const s of p.facts) {
        const st = new Set(stems(s));
        if (parts.every((x) => st.has(x))) { pagesWith.add(i); if (/\d/.test(s)) numeric++; if (ex.length < 3 && s.length <= 220 && !ex.includes(s)) ex.push(s); }
      }
    });
    if (pagesWith.size >= Math.min(2, P.length)) out.push({ key: t.key, term: t.term, pages: pagesWith.size, examples: ex, numeric: numeric >= 2 });
  }
  // Prefer numeric facts, then the ones more pages state; drop a topic whose words are all inside a kept longer topic.
  out.sort((a, b) => (b.numeric - a.numeric) || (b.pages - a.pages) || (b.key.split(' ').length - a.key.split(' ').length));
  const kept = [];
  for (const f of out) { if (!kept.some((k) => ` ${k.key} `.includes(` ${f.key} `) || ` ${f.key} `.includes(` ${k.key} `))) kept.push(f); if (kept.length >= 10) break; }
  return kept;
}

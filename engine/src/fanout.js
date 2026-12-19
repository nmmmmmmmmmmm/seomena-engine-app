// SEO MENA Engine — query fan-out coverage. AI search (Google AI Mode / AI Overviews, ChatGPT, Gemini) splits one question into
// many sub-queries and retrieves passages for each (Google: "query fan-out"; Seer measured ~10.7 sub-queries per Gemini prompt).
// A page is useful to those engines when some passage answers each likely sub-query on its own.
// This module (1) writes rule-based sub-queries in Arabic or English (the app can add AI-written ones and autocomplete questions),
// (2) cuts a page into passages under their headings, and (3) scores, for every sub-query, the best passage by IDF-weighted
// term coverage, with the same test for competitor pages so gaps are visible. Lexical on purpose: it is transparent, fast,
// works offline, and BM25-style lexical retrieval is a strong Arabic baseline (MIRACL Arabic BM25 nDCG@10 ≈ 0.64 on its nano split).
import { stems, sentences, wordCount, langOf, isStop, stem, tokenize, norm } from './text.js';

export const FANOUT_VERSION = '1.0';

const T = {
  ar: [
    ['definition', 'ما هو {k}'], ['price', 'كم سعر {k}'], ['price', 'تكلفة {k} في {loc}'], ['local', '{k} {loc}'], ['best', 'أفضل {k} في {loc}'],
    ['how', 'كيف أختار {k}'], ['time', 'كم تستغرق {k}'], ['when', 'متى أحتاج {k}'], ['compare', '{k} مقارنة بالبدائل'], ['pros', 'مميزات وعيوب {k}'],
    ['steps', 'خطوات {k}'], ['problems', 'مشاكل {k} الشائعة'], ['trust', 'ضمان {k}'], ['faq', 'أسئلة شائعة عن {k}'],
  ],
  en: [
    ['definition', 'what is {k}'], ['price', 'how much does {k} cost'], ['price', '{k} price in {loc}'], ['local', '{k} {loc}'], ['best', 'best {k} in {loc}'],
    ['how', 'how to choose {k}'], ['time', 'how long does {k} take'], ['when', 'when do you need {k}'], ['compare', '{k} vs alternatives'], ['pros', '{k} pros and cons'],
    ['steps', '{k} steps'], ['problems', 'common {k} problems'], ['trust', '{k} warranty'], ['faq', '{k} faq'],
  ],
};
const NUMERIC = /^(price|time)$/;

// Intent words that searchers and writers phrase differently (and Arabic verb forms light stems do not join).
// Each class becomes one matching token, so «تكلفة» in a query matches «سعر» in a passage, «أحتاج» matches «تحتاج».
const SYN = [
  ['§price', 'سعر اسعار أسعار تكلفة تكلفه كلفة كلفه ثمن بكم رسوم دينار price prices pricing cost costs fee fees rate rates'],
  ['§time', 'مدة مده تستغرق يستغرق وقت ساعة ساعه ساعات دقيقة دقيقه دقائق يوم ايام أيام duration long time hours hour minutes days'],
  ['§best', 'أفضل افضل احسن أحسن أنسب انسب best top'],
  ['§choose', 'اختيار أختار اختار تختار يختار اختر نختار choose choosing pick select'],
  ['§need', 'احتاج أحتاج تحتاج يحتاج نحتاج حاجة حاجه need needs'],
  ['§problem', 'مشاكل مشكلة مشكله أعطال اعطال عطل اعطل خلل problems problem issues issue faults fault'],
  ['§steps', 'خطوات مراحل طريقة طريقه خطوة steps step process stages'],
  ['§pros', 'مميزات ميزات فوائد ايجابيات إيجابيات pros benefits advantages'],
  ['§cons', 'عيوب سلبيات مخاطر cons disadvantages risks drawbacks'],
  ['§warranty', 'ضمان كفالة كفاله warranty guarantee'],
  ['§compare', 'مقارنة مقارنه الفرق فرق مقابل بدائل compare comparison versus vs alternatives difference'],
  ['§faq', 'أسئلة اسئلة سؤال شائعة شائعه faq questions'],
];
const SYN_OF = new Map();
for (const [cls, words] of SYN) for (const w of words.split(/\s+/)) SYN_OF.set(stem(norm(w)), cls);
/** Content stems with intent synonyms folded into their class. */
export const matchStems = (text) => [...new Set(stems(text).map((t) => SYN_OF.get(t) || t))];
const NUM_Q = /(كم|سعر|تكلفة|تكلفه|اسعار|أسعار|مدة|مده|how much|how long|how many|price|cost|fee|rate)/i;

/** Rule-based fan-out sub-queries. The keyword's own location words are removed first so "{loc}" can be filled cleanly. */
export function templateQueries(keyword, { lang, location = '' } = {}) {
  const L = lang || langOf(keyword);
  let k = String(keyword || '').trim();
  const loc = String(location || '').trim() || (L === 'ar' ? 'عمان' : 'Amman');
  for (const w of [location, 'في عمان', 'في عمّان', 'عمان', 'عمّان', 'in amman', 'amman'].filter(Boolean)) {
    const re = new RegExp(`\\s*${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'); k = k.replace(re, '').trim();
  }
  return (T[L] || T.en).map(([type, t]) => ({ q: t.replace('{k}', k).replace('{loc}', loc), type, src: 'rules', numeric: NUMERIC.test(type) }));
}

/** Passages: text grouped under its nearest heading, cut into windows of about 40-180 words (sentence boundaries kept). */
export function passagesOf(P, { minWords = 40, maxWords = 180 } = {}) {
  const out = []; let heading = P.h1 || P.title || ''; let buf = [];
  const flush = () => {
    if (!buf.length) return;
    const sents = buf.flatMap((t) => sentences(t)); let cur = [];
    const push = () => { if (cur.length) { const text = cur.join(' '); out.push({ heading, text, words: wordCount(text) }); cur = []; } };
    for (const s of sents) { cur.push(s); if (wordCount(cur.join(' ')) >= maxWords) push(); }
    if (cur.length && out.length && out[out.length - 1].heading === heading && wordCount(cur.join(' ')) < minWords / 2 && out[out.length - 1].words + wordCount(cur.join(' ')) <= maxWords * 1.3) {
      const last = out[out.length - 1]; last.text += ' ' + cur.join(' '); last.words = wordCount(last.text); cur = [];
    }
    push(); buf = [];
  };
  for (const b of P.blocks || []) { if (b.type === 'h') { flush(); heading = b.text; } else buf.push(b.text); }
  flush();
  // The heading is part of what a retriever sees, so it counts for matching.
  return out.map((p, i) => ({ ...p, id: i, stems: new Set(matchStems(`${p.heading} ${p.text}`)), num: /\d/.test(p.text) }));
}

function idfOf(passageSets) {
  const df = new Map(); for (const s of passageSets) for (const t of s) df.set(t, (df.get(t) || 0) + 1);
  const N = passageSets.length || 1;
  return (t) => Math.log(1 + (N - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5));
}
function bestPassage(qStems, passages, idf, numeric) {
  const tot = qStems.reduce((a, t) => a + idf(t), 0) || 1;
  let best = null;
  for (const p of passages) {
    const got = qStems.reduce((a, t) => a + (p.stems.has(t) ? idf(t) : 0), 0) / tot;
    const adj = numeric && !p.num ? got * 0.7 : got; // a price/time question needs a number in the passage
    if (!best || adj > best.share) best = { share: adj, raw: got, p };
  }
  return best;
}
const statusOf = (s) => (s >= 0.75 ? 'covered' : s >= 0.45 ? 'partial' : 'missing');

/**
 * Coverage of sub-queries by a page, compared with competitor pages.
 * @param {object} o
 * @param {{q:string,type?:string,src?:string,numeric?:boolean}[]} o.queries
 * @param {object} o.page page data (readDraft/readPage)
 * @param {object[]} [o.competitors] competitor page data
 */
export function fanoutCoverage({ queries, page, competitors = [] }) {
  const mine = passagesOf(page);
  const comp = competitors.map((c) => passagesOf(c));
  const idf = idfOf([...mine, ...comp.flat()].map((p) => p.stems));
  const seen = new Set();
  const items = [];
  for (const q of queries || []) {
    const text = String(q.q || '').trim(); const key = matchStems(text).sort().join(' ');
    if (!text || !key || seen.has(key)) continue; seen.add(key);
    const qStems = matchStems(text);
    const numeric = q.numeric != null ? !!q.numeric : NUM_Q.test(text);
    const b = mine.length ? bestPassage(qStems, mine, idf, numeric) : null;
    const compCover = comp.filter((ps) => ps.length && bestPassage(qStems, ps, idf, numeric).share >= 0.75).length;
    items.push({ q: text, type: q.type || 'other', src: q.src || 'rules', numeric, status: b ? statusOf(b.share) : 'missing', share: b ? Math.round(b.share * 100) / 100 : 0, heading: b ? b.p.heading : '', passage: b ? b.p.text.slice(0, 220) : '', competitors: compCover, of: comp.length });
  }
  const n = items.length || 1;
  const covered = items.filter((x) => x.status === 'covered').length; const partial = items.filter((x) => x.status === 'partial').length;
  const gaps = items.filter((x) => x.status !== 'covered' && x.of && x.competitors / x.of >= 0.4);
  return { version: FANOUT_VERSION, items, passages: mine.length, coverage: Math.round(((covered + 0.5 * partial) / n) * 100), covered, partial, missing: items.length - covered - partial, gaps: gaps.map((g) => g.q) };
}

/** Keywords of a query worth showing (for the UI): content words only. */
export const queryWords = (q) => tokenize(q).filter((t) => !isStop(t)).map(stem);

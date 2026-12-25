// Keyword quality score, competitor coverage, gaps, internal links and the publishing calendar. Deterministic, no network.
// Winnability is measured when the app has read the real Google top 10 for the keyword (a Serper key), else it is an estimate; every
// row says which (winBasis).
// Score = (0.30 Value + 0.25 Demand + 0.25 Winnability + 0.10 Click safety + 0.10 Relevance) / 5 x 100.
// GO >= 70, MAYBE 50 to 69, NO < 50 (same formula as our keyword-validation playbook). A first page that was read and leaves little room for a
// small business website (winnability under 2: directories, portals, marketplaces, brands and hospitals hold more than 60% of it) is MAYBE at best, whatever the demand.
import { ownWords } from '../../../engine/src/offsite.js';
import { normKey, stems, wordCount } from './normalize.mjs';

export const INTENTS = ['transactional', 'local', 'commercial', 'informational', 'navigational', 'jobs', 'irrelevant'];
// The patterns are written as normKey() writes a search: ئ and ى are ي, ؤ is و, ة is ه, أ is ا.
const RX = {
  // Whole words, as normKey() writes them (وظائف becomes وظايف): «علاج وظيفي» is a treatment, «مراتب طبية» are mattresses, «السعرات» are calories.
  // «مطلوب طبيب» opens a job advert, «الفحوصات المطلوبة» are tests a patient needs.
  jobs: /(^|\s)(ال)?(وظيفه|وظايف|توظيف|راتب|رواتب|شاغر|شواغر)(?=\s|$)|^مطلوبه?(?=\s)|تدريب صيفي|\bjobs?\b|salar|vacanc|hiring|career|internship/,
  definition: /^(ما هو|ما هي|ماهو|ماهي|معني|تعريف)(?=\s|$)|\b(what is|what are|meaning|definition|define)\b/,
  // Not every "number", "order" or «موعد» is a purchase: «رقم الضرس السادس», «مواعيد ظهور الأسنان», "number of sessions", "in order to".
  transactional: /(^|\s)[وبل]?(ال)?(سعر|سعره|سعرها|اسعار|اسعاره|اسعارها|تكلفه|تكاليف|كلفه|حجز|احجز|(?:موعد|مواعيد)(?! (?:ظهور|نزول|سقوط|بزوغ|تبديل|طلوع|تغيير))|عرض(?! اعراض)|عروض|هاتف|تلفون|واتساب|واتس|خصم|خصومات|اشتراك|اشتراكات)(?=\s|$)|(^|\s)(رقم|ارقام) (?:\S+ )?(ال)?(هاتف|تلفون|جوال|موبايل|واتس\S*|عياده|عيادات|دكتور\S*|طبيب\S*|مركز|مستشفي|شركه|مكتب)(?=\s|$)|(^|\s)بكم(?=\s|$)|\b(price|prices|cost|costs|book|booking|appointment|buy|order(?! to\b)|hire|quote|discount|phone|(?:contact|phone|whatsapp|mobile) number|whatsapp)\b/,
  local: /(^|\s)(ال)?قريبه?(?=\s|$)|بالقرب|جنبي|\b(near me|nearby|open now)\b/,
  commercial: /افضل|احسن|اشطر|مقارنه|مقارنة|تقييم|تجربه|تجربة|مراجع|شركه|شركة|شركات|عياده|عيادة|مركز|مكتب|(^|\s)[وبل]?(ال)?خدم(ه|ات)(?=\s|$)|\b(best|top|review|reviews|compare|vs|versus|company|companies|clinic|agency|service|services|provider)\b/,
  // "Before the operation", "after an extraction" ask for advice; «قبل وبعد» asks for pictures.
  informational: /^(كيف|ما|ماذا|لماذا|ليش|هل|متي|وين|اين|شو|كم|قديش|حساب|رقم)(?=\s|$)|(^|\s)(طريقه|طرق|كيفيه|(?:موعد|مواعيد) (?:ظهور|نزول|سقوط|بزوغ|تبديل|طلوع|تغيير))(?=\s|$)|(^|\s)(قبل|بعد)(?= (?!و? ?(?:بعد|قبل)))|\bnumber of\b|نصايح|اسباب|علاج|فوايد|اضرار|اعراض|\b(how|what|why|when|where|is|can|does|guide|tips|ideas|causes)\b/,
  // With a place in the search ("علاج طبيعي عمان", "علاج الديسك بدون جراحة عمان") a treatment is something people look for, not a
  // question. Only these words still make it a question there. "وين" and "where" ask for a place, so they are not in the list.
  asksWithPlace: /^(كيف|ما|ماذا|لماذا|ليش|هل|متي|شو|كم|قديش)(?=\s|$)|(^|\s)(طريقه|طرق|كيفيه)(?=\s|$)|نصايح|اسباب|فوايد|اضرار|اعراض|\b(how|what|why|when|guide|tips|ideas|causes|symptoms)\b/,
  // Services that start with the word "treatment": physiotherapy, occupational therapy, psychotherapy, speech therapy.
  service: /(^|\s)(ال)?علاج (ال)?(طبيعي|وظيفي|نفسي|نطق)(?=\s|$)/,
};

// A search for a competitor by name. With one word of its own ("Smile", «الحياة») the search must be that name and nothing else: "hollywood smile price" is a treatment.
function namesRival(keyword, name, locations) {
  const places = new Set(locations.flatMap((l) => ownWords(l))); const own = ownWords(name); const said = ownWords(keyword).filter((w) => !places.has(w)); if (!own.length) return normKey(keyword) === normKey(name);
  return own.length >= 2 ? own.every((w) => said.includes(w)) : said.length === 1 && said[0] === own[0];
}

// Rule-based intent; the AI step may override it. locations: normalised place names that make a query local.
export function intentOf(keyword, { locations = [], competitorNames = [] } = {}) {
  const k = normKey(keyword);
  if (RX.jobs.test(k)) return 'jobs';
  if (competitorNames.some((c) => c && namesRival(keyword, c, locations))) return 'navigational';
  if (RX.transactional.test(k)) return 'transactional';
  if (RX.local.test(k) || locations.some((l) => l && new RegExp(`(^|\\s)${normKey(l)}(\\s|$)`).test(k))) return RX.asksWithPlace.test(k) && !RX.commercial.test(k) ? 'informational' : 'local';
  if (RX.commercial.test(k) || (RX.service.test(k) && !RX.asksWithPlace.test(k))) return 'commercial';
  if (RX.informational.test(k)) return 'informational';
  return 'commercial';
}

export const VALUE = { transactional: 5, local: 5, commercial: 4, informational: 2, navigational: 0, jobs: 0, irrelevant: 0 };
export function clickSafety(keyword, intent) {
  if (intent === 'jobs' || intent === 'irrelevant' || intent === 'navigational') return 0;
  if (intent === 'informational') return RX.definition.test(normKey(keyword)) ? 1.5 : 3;
  return intent === 'commercial' ? 4 : 5;
}

// Demand 0-5. With Search Console impressions it is real data; otherwise an estimate from autocomplete signals.
export function demandOf(k, gsc = null) {
  if (gsc && gsc.impressions > 0) return { value: Math.min(5, 1 + Math.log10(gsc.impressions + 1) * 1.3), basis: 'search-console' };
  const sources = (k.sources || []).length;
  let d = sources * 0.8 + Math.min(1.5, Math.log2((k.hits || 0) + 1) * 0.5);
  d += k.bestPos <= 1 ? 0.7 : k.bestPos <= 4 ? 0.4 : 0.1;
  d += k.minTyped < 0.5 ? 0.8 : k.minTyped < 0.8 ? 0.4 : 0;
  return { value: Math.max(0.5, Math.min(5, d)), basis: 'autocomplete-estimate' };
}

// Winnability 0-5 without ranking data: long-tail, open topics and an existing page help; crowded topics hurt.
export function winnabilityOf(keyword, { coverage = 0, clientHasPage = false } = {}) {
  const w = wordCount(keyword);
  let v = 2.5 + (w >= 3 ? 0.5 : 0) + (w >= 5 ? 0.5 : 0);
  v += coverage === 0 ? 1 : coverage <= 2 ? 0.5 : -0.5;
  if (clientHasPage) v += 0.5;
  return Math.max(0, Math.min(5, v));
}

/**
 * Winnability 0-5 from Google's real first page: 5 x the share of places that a small business website could take (roomOf in engine/src/serp.js),
 * 0 when directories, portals, marketplaces, brands and hospitals hold them all. A website that already stands in the top 10 has shown that it can. null when the page
 * says nothing. Until 25 Dec 2026 it came from the difficulty; on 40 real searches for clinics in Amman that said GO 40 times, also where no
 * clinic at all stood on the first page.
 */
export function winnabilityFromTop10({ room = null, youRank = null } = {}, { clientHasPage = false } = {}) {
  if (youRank && youRank <= 10) return 5;
  return room == null ? null : Math.max(0, Math.min(5, 5 * room.share + (clientHasPage ? 0.5 : 0)));
}
/** The same in words, for the report and the screen. */
export const WIN_RULES = 'Measured winnability is 5 × the share of the first page that directories, portals, marketplaces, brands, hospitals and other strong websites do not hold; a place higher up counts more. Pages on Facebook, Instagram and other social networks count as open places. A page the client already has about the topic adds 0.5, and a client who already stands in the top 10 gets 5.';
export const VERDICT_RULES = 'GO from a score of 70, MAYBE from 50. With a measured winnability under 2 the verdict is MAYBE at best, whatever the score.';
export const NO_STRENGTH = 'How strong the ranking websites are was not measured (Open PageRank): big websites are recognised by their name or kind only, so one that the app does not know counts as open.';
/** "5 of 8 places open, 2 of them on social networks" */
export const placesText = (room) => (room ? `${room.open} of ${room.of} places open${room.social ? `, ${room.social === room.open ? (room.open === 1 ? 'on a social network' : 'all on social networks') : `${room.social} of them on social networks`}` : ''}` : '');
export const WIN_LABEL = { 'top 10': 'measured', 'top 10, site strength assumed': 'measured, site strength assumed', estimate: 'estimate' };

export const scoreOf = ({ value, demand, win, click, relevance }) => Math.round(((0.30 * value + 0.25 * demand + 0.25 * win + 0.10 * click + 0.10 * relevance) / 5) * 100);
/** win: only a measured winnability, null for an estimate. */
export const verdictOf = (score, intent, relevance, win = null) => (['jobs', 'irrelevant', 'navigational'].includes(intent) || relevance <= 1 ? 'NO' : score >= 70 ? (win != null && win < 2 ? 'MAYBE' : 'GO') : score >= 50 ? 'MAYBE' : 'NO');

// A page covers a topic when it shares enough meaningful words with the topic's key phrase.
export function covers(page, topicStems, extraStop) {
  if (!topicStems.length) return false;
  const T = new Set(stems([page.title, page.h1, ...(page.h2 || []).slice(0, 3)].join(' '), extraStop));
  const hit = topicStems.filter((s) => T.has(s)).length;
  // Short topics need every word; longer ones three quarters (so "whitening prices" is not matched by a "whitening" page).
  return hit >= (topicStems.length <= 3 ? topicStems.length : Math.ceil(topicStems.length * 0.75));
}

// Builds the scored keyword table and the cluster table from the AI map + assignments + crawls.
// top10: Map key → { difficulty, room, youRank, top } for the keywords whose Google top 10 was read (rows of serpCheck).
export function buildTables({ keywords, assignments, map, clientPages = [], competitors = [], gscRows = [], locations = [], competitorNames = [], top10 = new Map() }) {
  const extraStop = new Set(locations.flatMap((l) => stems(l)));
  const gsc = new Map(gscRows.map((r) => [normKey(r.query), r]));
  const asg = new Map((assignments || []).map((a) => [normKey(a.keyword), a]));
  const clusters = [];
  for (const p of map.pillars || []) for (const c of p.clusters || []) clusters.push({ ...c, pillarId: p.id, pillarName: p.name_en, pillarNameAr: p.name_ar, pillarCore: p.core !== false, keywords: [] });
  const byId = new Map(clusters.map((c) => [c.id, c]));

  // Coverage per cluster: by competitor (sites) and by the client's own pages.
  for (const c of clusters) {
    // One stem set per phrasing (key phrase, Arabic name, English name); a page covers the topic if it matches any of them.
    const sets = []; const seenSets = new Set();
    for (const t of [c.primary_hint, c.name_ar, c.name_en]) { const st = stems(t || '', extraStop).slice(0, 6); const k = st.join(' '); if (st.length && !seenSets.has(k)) { seenSets.add(k); sets.push(st); } }
    c.topicStems = sets;
    const any = (pg) => sets.some((st) => covers(pg, st, extraStop));
    c.coveredBy = competitors.filter((s) => (s.pages || []).some(any)).map((s) => s.name || s.origin);
    const own = clientPages.find(any);
    c.clientPage = own ? own.url : null;
  }

  const rows = keywords.map((k) => {
    const a = asg.get(k.key) || {};
    const intent = INTENTS.includes(a.intent) ? a.intent : intentOf(k.keyword, { locations, competitorNames });
    const relevance = Number.isFinite(a.relevance) ? Math.max(0, Math.min(5, a.relevance)) : 2.5;
    const c = a.cluster && byId.get(a.cluster);
    const g = gsc.get(k.key) || null;
    const dem = demandOf(k, g);
    const seen = top10.get(k.key) || null; const D = seen ? seen.difficulty : {}; const clientHasPage = !!(c && c.clientPage);
    const real = seen ? winnabilityFromTop10({ room: seen.room, youRank: seen.youRank }, { clientHasPage }) : null;
    const win = real ?? winnabilityOf(k.keyword, { coverage: c ? c.coveredBy.length : 0, clientHasPage });
    const value = VALUE[intent] ?? 2; const click = clickSafety(k.keyword, intent);
    const score = scoreOf({ value, demand: dem.value, win, click, relevance }); const shownWin = Math.round(win * 10) / 10; const measured = real == null ? null : shownWin; // the verdict goes by the number that is shown
    const row = { keyword: k.keyword, key: k.key, lang: k.lang, cluster: c ? c.id : null, intent, relevance, value, demand: Math.round(dem.value * 10) / 10, demandBasis: dem.basis,
      win: shownWin, winBasis: real == null ? 'estimate' : seen.top.some((t) => t.opr != null) ? 'top 10' : 'top 10, site strength assumed', difficulty: seen ? D.kd : null, room: seen && seen.room ? { open: seen.room.open, of: seen.room.of, social: seen.room.social || 0 } : null, youRank: seen ? seen.youRank : null, ranking: seen ? seen.top.slice(0, 3).map((t) => t.domain) : [], click, score, verdict: verdictOf(score, intent, relevance, measured), held: verdictOf(score, intent, relevance) === 'GO' && verdictOf(score, intent, relevance, measured) === 'MAYBE', sources: k.sources, hits: k.hits, bestPos: k.bestPos,
      gscImpressions: g ? g.impressions : null, gscPosition: g ? g.position : null, note: a.note || '' };
    if (c) c.keywords.push(row);
    return row;
  }).sort((a, b) => b.score - a.score);

  for (const c of clusters) {
    c.keywords.sort((a, b) => b.score - a.score);
    const usable = c.keywords.filter((k) => k.verdict !== 'NO');
    // The primary keyword is in the page's language (the language of the AI's key phrase).
    const lang = /[\u0600-\u06FF]/.test(c.primary_hint || c.name_ar || '') ? 'ar' : 'en';
    const best = usable.find((k) => k.lang === lang) || usable[0];
    c.primary = best ? best.keyword : (c.primary_hint || c.name_ar || c.name_en);
    c.go = c.keywords.filter((k) => k.verdict === 'GO').length;
    c.maybe = c.keywords.filter((k) => k.verdict === 'MAYBE').length;
    c.priority = Math.round(c.keywords.reduce((s, k) => s + (k.verdict === 'GO' ? k.score : k.verdict === 'MAYBE' ? k.score * 0.5 : 0), 0) + (c.page_type === 'service' || c.page_type === 'location' ? 60 : 0));
    c.action = c.clientPage ? 'improve' : 'create';
    c.gap = !c.clientPage && c.coveredBy.length > 0 ? 'competitors-only' : !c.clientPage ? 'open' : null;
  }
  // Two clusters with the same primary keyword would compete with each other (cannibalisation).
  const prim = new Map(); const cannibal = [];
  for (const c of clusters) { const k = normKey(c.primary); if (prim.has(k)) cannibal.push([prim.get(k).id, c.id, c.primary]); else prim.set(k, c); }
  return { rows, clusters, cannibal };
}

// Competitor pages that no cluster covers: topics to review.
export function uncoveredCompetitorTopics(clusters, competitors, locations = []) {
  const extraStop = new Set(locations.flatMap((l) => stems(l)));
  const out = [];
  for (const s of competitors) for (const pg of s.pages || []) {
    if (stems([pg.title, pg.h1].join(' '), extraStop).length < 2) continue;
    const matched = clusters.some((c) => c.topicStems.some((st) => covers(pg, st, extraStop)));
    if (!matched) out.push({ site: s.name || s.origin, url: pg.url, title: pg.h1 || pg.title });
  }
  return out.slice(0, 40);
}

// Internal links: each cluster page links up to its pillar and to its two strongest siblings; the pillar links down to all.
export function internalLinks(clusters) {
  const byPillar = new Map();
  for (const c of clusters) { if (!byPillar.has(c.pillarId)) byPillar.set(c.pillarId, []); byPillar.get(c.pillarId).push(c); }
  const links = [];
  for (const list of byPillar.values()) {
    const sorted = [...list].sort((a, b) => b.priority - a.priority);
    for (const c of list) {
      links.push({ from: c.id, to: 'pillar:' + c.pillarId, anchor: c.pillarNameAr || c.pillarName });
      for (const s of sorted.filter((x) => x.id !== c.id).slice(0, 2)) links.push({ from: c.id, to: s.id, anchor: s.primary });
      links.push({ from: 'pillar:' + c.pillarId, to: c.id, anchor: c.primary });
    }
  }
  return links;
}

// Calendar: core (money) pages first, then by priority; perWeek pages a week.
export function calendar(clusters, perWeek = 2) {
  const order = [...clusters].sort((a, b) => (b.pillarCore - a.pillarCore) || (rank(a) - rank(b)) || (b.priority - a.priority));
  function rank(c) { return { service: 0, location: 1, price: 2, comparison: 3, 'case-study': 4, faq: 5, article: 6 }[c.page_type] ?? 6; }
  return order.filter((c) => c.go + c.maybe > 0 || c.pillarCore).map((c, i) => ({ week: Math.floor(i / Math.max(1, perWeek)) + 1, cluster: c.id, title_ar: c.page_title_ar || c.name_ar, title_en: c.page_title_en || c.name_en,
    page_type: c.page_type, pillar: c.pillarName, primary: c.primary, action: c.action, url: c.clientPage || '', go: c.go, maybe: c.maybe, priority: c.priority }));
}

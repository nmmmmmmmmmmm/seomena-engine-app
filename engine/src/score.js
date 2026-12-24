// SEO MENA Engine — Content Score for a draft against the content model (terms.js). Two halves, like Surfer's 2026 split bar:
//  · SEO score (0-100): terms 50, structure 20, headings 15, placement 15.
//  · AI search score (0-100): upfront answer 35, facts coverage 35, evidence 20, query fan-out coverage 10.
//  · Content Score = 0.6 × SEO + 0.4 × AI. Parts that do not apply (no facts, no fan-out run, no meta description) are left out
//    and the rest is rescaled, so a missing input never counts as a failure.
// Research behind the AI half: answer-first/upfront intent (AutoGEO rules; Surfer "Upfront Intent Alignment"), numbers,
// definitions and comparisons raise citation absorption (geo-citation-lab, arXiv 2604.25707), topical relevance, explicit
// price and a visible date drive first citation (What Gets Cited, SIGIR 2026), sources and quotations (GEO, KDD 2024).
// The score is a writing guide, not a ranking promise: Surfer's own study found rho = 0.28 between its score and Google rank.
import { stems, stemSeq, countPhrase, sentences, wordCount, tokenize, keyOf, readability, langOf } from './text.js';
import { buildModel } from './terms.js';

export const SCORE_VERSION = '1.0';
/** Points of every part, set by hand after the research above. research/measure/calibrate.mjs checks them against real Google positions:
 *  they change only when other weights do better on searches that were not used to find them. */
export const CONTENT_WEIGHTS = { seo: { terms: 50, structure: 20, headings: 15, placement: 15 }, ai: { upfront: 35, facts: 35, evidence: 20, fanout: 10 }, seoShare: 0.6 };
/** The two halves and the score from the share (0 to 1) each part reached. A part that does not apply is missing and the rest is rescaled. */
export function combine(shares, W = CONTENT_WEIGHTS) {
  const half = (w) => { let got = 0; let max = 0; for (const k of Object.keys(w)) if (shares[k] != null) { got += w[k] * shares[k]; max += w[k]; } return max ? (100 * got) / max : 0; };
  const seo = half(W.seo); const ai = half(W.ai); return { seo, ai, score: W.seoShare * seo + (1 - W.seoShare) * ai };
}
const TIER_W = { core: 1, strong: 0.8, extra: 0.5 };

/** Count ranges for each term, scaled to a target length (default: middle of the recommended word range). */
export function termTargets(model, targetWords) {
  const tw = targetWords || Math.round((model.structure.words[0] + model.structure.words[1]) / 2);
  return model.terms.map((t) => {
    let min = Math.max(1, Math.round((t.density.p25used * tw) / 1000));
    if (t.tier === 'extra') min = 1;
    if (t.primary) min = Math.max(2, min);
    const max = Math.max(min + 1, Math.round((t.density.p90 * tw) / 1000));
    return { ...t, min, max };
  });
}

function credit(v, [a, b]) {
  if (v >= a && v <= b) return 1;
  if (v < a) return a > 0 ? Math.max(0, v / a) : 1;
  return Math.max(0.4, 1 - (v - b) / Math.max(1, b));
}
function termCredit(c, min, max) {
  if (c <= 0) return 0;
  if (c < min) return 0.5 + 0.5 * (c / min);
  if (c <= max) return 1;
  return Math.max(0.25, 1 - (c - max) / (max + 1));
}
const share = (need, have) => (need.length ? need.filter((x) => have.has(x)).length / need.length : 1);

/**
 * Score one draft (a page from readDraft() or readPage()).
 * @param {object} model from buildModel()
 * @param {object} D page data
 * @param {object} [o] { aiFacts: [{fact, terms[], numeric}], fanout: { items:[{status}] }, url }
 */
export function scoreDraft(model, D, o = {}) {
  const W = CONTENT_WEIGHTS;
  const targets = termTargets(model);
  const blockSeqs = D.blocks.map((b) => stemSeq(b.text));
  const counts = targets.map((t) => blockSeqs.reduce((a, s) => a + countPhrase(s, t.key), 0));
  const kwStems = stems(model.keyword);
  const allStems = new Set(stems(D.text));

  // ---- SEO half ----
  let wSum = 0; let wGot = 0;
  const termRows = targets.map((t, i) => {
    const w = (t.importance || 0.1) * (TIER_W[t.tier] || 0.5) * (t.primary ? 2 : 1);
    const c = counts[i]; const cr = termCredit(c, t.min, t.max);
    wSum += w; wGot += w * cr;
    return { term: t.term, key: t.key, count: c, min: t.min, max: t.max, tier: t.tier, primary: !!t.primary, inHeadings: t.hdf > 0, status: c === 0 ? 'missing' : c < t.min ? 'low' : c > t.max ? 'over' : 'ok', credit: Math.round(cr * 100) / 100 };
  });
  const termsShare = wSum ? wGot / wSum : 0;

  const S = model.structure;
  const st = { words: D.words, headings: D.headings.length, paragraphs: D.paragraphs, images: D.images };
  const structureShare = (8 * credit(st.words, S.words) + 5 * credit(st.headings, S.headings) + 4 * credit(st.paragraphs, S.paragraphs) + 3 * credit(st.images, S.images)) / 20;

  const h1Stems = new Set(stems(D.h1));
  const subStems = new Set(stems(D.headings.map((h) => h.text).join(' ')));
  const hTop = model.headingTerms.slice(0, 10);
  const headingTermsUsed = hTop.filter((h) => h.key.split(' ').every((p) => subStems.has(p) || h1Stems.has(p)));
  const h1Share = share(kwStems, h1Stems);
  const headingsShare = (5 * (h1Share === 1 ? 1 : h1Share >= 0.5 ? 0.5 : 0) + 3 * (kwStems.some((x) => subStems.has(x)) ? 1 : 0) + 7 * (hTop.length ? headingTermsUsed.length / hTop.length : 1)) / 15;

  const firstWords = D.bodyText.split(/\s+/).slice(0, 100).join(' ');
  const place = [];
  const titleStems = new Set(stems(D.title));
  place.push([4, D.title ? share(kwStems, titleStems) : 0]);
  place.push([2, D.title ? credit(D.title.length, [30, 65]) : 0]);
  place.push([4, share(kwStems, new Set(stems(firstWords)))]);
  if (D.description) place.push([2, credit(D.description.length, [70, 160])]);
  const slug = (() => { try { return decodeURIComponent(new URL(o.url || D.url).pathname).replace(/[-_/]+/g, ' '); } catch { return ''; } })();
  if (slug.trim()) place.push([3, share(kwStems, new Set(stems(slug)))]);
  const placePossible = place.reduce((a, [p]) => a + p, 0);
  const placementShare = placePossible ? place.reduce((a, [p, c]) => a + p * c, 0) / placePossible : 0;
  const shares = { terms: termsShare, structure: structureShare, headings: headingsShare, placement: placementShare };

  // ---- AI search half ----
  const parts = [];
  const introStems = new Set(stems(D.intro));
  const fp = D.firstParagraph; const fpWords = wordCount(fp);
  const answerSignal = /\d/.test(fp) || /\s(هو|هي|يعني|تعني|عبارة عن)\s|\b(is|are|means|costs?|takes?)\b/i.test(` ${fp} `) || (model.signals.priceShare >= 0.4 && D.hasPrice);
  const factTerms = (model.factTopics.length ? model.factTopics : model.headingTerms).slice(0, 5);
  const introFacts = factTerms.length ? factTerms.filter((f) => f.key.split(' ').every((p) => introStems.has(p))).length / factTerms.length : 1;
  parts.push({ id: 'upfront', share: (10 * share(kwStems, introStems) + 5 * (fpWords ? credit(fpWords, [25, 90]) : 0) + 10 * (answerSignal ? 1 : 0) + 10 * introFacts) / 35 });

  const sentStems = sentences(D.bodyText).map((s) => ({ s, st: new Set(stems(s)), num: /\d/.test(s) }));
  const facts = [
    ...model.factTopics.map((f) => ({ fact: f.term, terms: f.key.split(' '), numeric: f.numeric, src: 'competitors', examples: f.examples })),
    ...(o.aiFacts || []).map((f) => ({ fact: f.fact, terms: stems((f.terms || []).join(' ') || f.fact).slice(0, 4), numeric: !!f.numeric, src: 'ai' })),
  ];
  const factRows = facts.map((f) => {
    const need = f.terms.filter(Boolean);
    const hit = sentStems.find((x) => need.length && need.filter((p) => x.st.has(p)).length / need.length >= (need.length <= 2 ? 1 : 0.67) && (!f.numeric || x.num));
    return { ...f, covered: !!hit, where: hit ? hit.s.slice(0, 160) : '' };
  });
  if (factRows.length) parts.push({ id: 'facts', share: factRows.filter((r) => r.covered).length / factRows.length });

  const per150 = D.words ? (D.numbers / D.words) * 150 : 0;
  const ev = [];
  ev.push(['numbers', 5, Math.min(1, per150)]);
  ev.push(['sources', 5, Math.min(1, D.sources / 2)]);
  if (D.words >= 600) ev.push(['quote', 3, D.quotes > 0 ? 1 : 0]);
  ev.push(['date', 3, D.hasDateText ? 1 : 0]);
  if (model.signals.priceShare >= 0.4) ev.push(['price', 4, D.hasPrice ? 1 : 0]);
  else ev.push(['lists', 4, D.lists + D.tables > 0 ? 1 : 0]);
  const evMax = ev.reduce((a, x) => a + x[1], 0);
  parts.push({ id: 'evidence', share: ev.reduce((a, x) => a + x[1] * x[2], 0) / evMax, detail: ev.map(([id, p, c]) => ({ id, ok: c >= 1, credit: Math.round(c * 100) / 100 })) });

  if (o.fanout && o.fanout.items && o.fanout.items.length) {
    const it = o.fanout.items; const got = it.reduce((a, x) => a + (x.status === 'covered' ? 1 : x.status === 'partial' ? 0.5 : 0), 0) / it.length;
    parts.push({ id: 'fanout', share: got });
  }
  for (const p of parts) { p.max = W.ai[p.id]; p.got = p.max * p.share; shares[p.id] = p.share; }
  const aiMax = parts.reduce((a, p) => a + p.max, 0); const { seo, ai, score } = combine(shares, W);

  const R = (x) => Math.round(x);
  const result = {
    version: SCORE_VERSION,
    score: R(score), seo: R(seo), ai: R(ai), shares,
    seoParts: Object.fromEntries(Object.entries(W.seo).flatMap(([k, max]) => [[k, R(max * shares[k])], [`${k}_max`, max]])),
    aiParts: parts.map((p) => ({ id: p.id, got: R(p.got), max: p.max, scaled: R((p.got / aiMax) * 100), detail: p.detail })),
    terms: termRows, structure: { values: st, targets: S },
    headings: { h1Keyword: h1Share, h2Keyword: kwStems.some((x) => subStems.has(x)), used: headingTermsUsed.map((h) => h.term), missing: hTop.filter((h) => !headingTermsUsed.includes(h)).map((h) => h.term) },
    placement: { titleKeyword: share(kwStems, titleStems), titleLength: (D.title || '').length, keywordInFirst100: share(kwStems, new Set(stems(firstWords))), descriptionLength: (D.description || '').length },
    upfront: { firstParagraphWords: fpWords, answerSignal, introKeyword: share(kwStems, introStems), introFacts },
    facts: factRows, evidence: { numbersPer150: Math.round(per150 * 10) / 10, sources: D.sources, quotes: D.quotes, date: D.hasDateText, price: D.hasPrice },
    readability: readability(D.bodyText),
    usedStems: allStems.size,
  };
  result.suggestions = suggestions(model, result);
  return result;
}

function suggestions(model, r) {
  const out = [];
  const add = (points, en) => { if (points > 0.4) out.push({ points: Math.round(points * 10) / 10, en }); };
  const missing = r.terms.filter((t) => t.status === 'missing').sort((a, b) => (b.primary - a.primary) || (TIER_W[b.tier] - TIER_W[a.tier]));
  if (missing.length) add(r.seoParts.terms_max - r.seoParts.terms, `Use these terms: ${missing.slice(0, 8).map((t) => t.term).join(', ')}${missing.length > 8 ? ` (+${missing.length - 8} more)` : ''}.`);
  const over = r.terms.filter((t) => t.status === 'over');
  if (over.length) add(2, `Use these less often (above the competitor range): ${over.slice(0, 5).map((t) => `${t.term} (${t.count}, max ${t.max})`).join(', ')}.`);
  const { values: v, targets: T } = r.structure;
  if (v.words < T.words[0]) add(8 * (1 - v.words / T.words[0]), `Write more: ${v.words} words now, ${T.words[0]}–${T.words[1]} recommended.`);
  if (v.words > T.words[1] * 1.3) add(3, `This is much longer than the pages that rank (${v.words} vs ${T.words[0]}–${T.words[1]} words). Cut repetition.`);
  if (v.headings < T.headings[0]) add(5 * (1 - v.headings / Math.max(1, T.headings[0])), `Add headings: ${v.headings} now, ${T.headings[0]}–${T.headings[1]} recommended.`);
  if (v.images < T.images[0]) add(3, `Add ${T.images[0] - v.images} image(s) with descriptive alt text (real photos of the work).`);
  if (r.headings.h1Keyword < 1) add(5, `Put the keyword "${model.keyword}" in the H1.`);
  if (r.headings.missing.length) add(4, `Cover these in your H2/H3 headings: ${r.headings.missing.slice(0, 5).join(', ')}.`);
  if (r.placement.titleKeyword < 1) add(4, 'Put the main keyword in the page title.');
  if (r.placement.keywordInFirst100 < 1) add(4, 'Mention the main keyword in the first 100 words.');
  if (!r.upfront.answerSignal) add(10, 'Open with a direct answer: 1-2 sentences with a specific fact (a number, a price, a time or a definition).');
  if (r.upfront.firstParagraphWords > 90) add(3, `Shorten the first paragraph (${r.upfront.firstParagraphWords} words); 25-90 words is easier for AI answers to lift.`);
  const nf = r.facts.filter((f) => !f.covered);
  if (nf.length) add(12 * nf.length / Math.max(1, r.facts.length), `State these facts clearly${nf.some((f) => f.numeric) ? ' (with real numbers)' : ''}: ${nf.slice(0, 6).map((f) => f.fact).join(', ')}.`);
  if (r.evidence.numbersPer150 < 1) add(4, 'Add specific numbers (prices, times, quantities, results) about one per 150 words, from your own data.');
  if (r.evidence.sources < 2) add(4, 'Link two or more credible sources and add a short "Sources" line.');
  if (!r.evidence.date) add(3, 'Show a visible "Last updated" date.');
  if (model.signals.priceShare >= 0.4 && !r.evidence.price) add(4, `Most ranking pages show prices (${Math.round(model.signals.priceShare * 100)}%). State your real price or price range.`);
  return out.sort((a, b) => b.points - a.points).slice(0, 12);
}

/** Leave-one-out scores of the competitor pages (each page scored by a model built without it) and how well score tracks rank. */
export function competitorScores(model, pages, { keyword, extraQuestions = [] } = {}) {
  const P = pages.filter((p) => p && p.blocks && p.words >= 80);
  const rows = P.map((p, i) => {
    const others = P.filter((_, j) => j !== i);
    const m = others.length ? buildModel({ keyword: keyword || model.keyword, pages: others, extraQuestions }) : model;
    const s = scoreDraft(m, p);
    return { rank: i + 1, url: p.url, title: p.title, words: p.words, score: s.score, seo: s.seo, ai: s.ai, shares: s.shares };
  });
  const scores = rows.map((r) => r.score);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const top3 = scores.length ? Math.round(scores.slice(0, 3).reduce((a, b) => a + b, 0) / Math.min(3, scores.length)) : null;
  return { rows, avg, top3, rho: rows.length >= 4 ? spearman(rows.map((r) => -r.rank), scores) : null, n: rows.length };
}

/** Spearman rank correlation (average ranks for ties). */
export function spearman(x, y) {
  const rank = (a) => { const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]); const r = new Array(a.length); for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = avg; i = j + 1; } return r; };
  const rx = rank(x); const ry = rank(y); const n = x.length; const mx = rx.reduce((a, b) => a + b, 0) / n; const my = ry.reduce((a, b) => a + b, 0) / n;
  let num = 0; let dx = 0; let dy = 0; for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - my); dx += (rx[i] - mx) ** 2; dy += (ry[i] - my) ** 2; }
  return dx && dy ? Math.round((num / Math.sqrt(dx * dy)) * 100) / 100 : 0;
}

export { langOf, tokenize, keyOf };

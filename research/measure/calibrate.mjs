// Would other weights make the Content Score go better with Google's order? The weights are found on the 28 searches for tuning and judged on
// the 12 that were set aside before any data was collected. New weights are taken only when they are better there beyond chance: the 95% interval of
// the difference in the mean rank correlation has to lie above 0. And they have to be better on many other splits of the same searches too. Else today's
// weights stay. (The real data of 25 Dec 2026 made both rules. A higher mean alone: 0.02 more, better on 4 searches and worse on 4, for weights that count no
// facts at all. One split alone: at the third measurement, after a repair of the page reader, the 10 usable ones of the 12 said 0.27 more, 0.02 to 0.54; on 200 other splits it was 0.07, and that may be chance.)
//   1. Every page of a top 10 has the share (0 to 1) each part of the score reached (engine/src/score.js, competitorScores).
//   2. A search over all weights (fixed seed) looks for the highest mean Spearman rho, minus a price for moving away from today's weights.
//      With 28 searches, free weights would only learn the noise. The price is chosen by leaving out groups of searches (7 groups of 4).
//   3. The weights are rounded to 5 points, as they would stand in the engine, before they are judged.
// Even weights that win here do not predict rankings: 40 searches, one country, one day.
import { combine, CONTENT_WEIGHTS } from '../../engine/src/score.js';
import { seeded, shuffle } from '../lib/sites.mjs';
import { mean, spearman, bootstrap, SEED, round } from '../lib/stats.mjs';

export const PRICES = [0, 0.05, 0.15, 0.5, 1.5]; const KEYS = { seo: ['terms', 'structure', 'headings', 'placement'], ai: ['upfront', 'facts', 'evidence'] };
const flat = (W) => [...KEYS.seo.map((k) => (W.seoShare * W.seo[k]) / 100), ...KEYS.ai.map((k) => ((1 - W.seoShare) * W.ai[k]) / KEYS.ai.reduce((s, x) => s + W.ai[x], 0))];
/** Seven numbers that add up to 1 → the shape the engine uses. Query fan-out keeps its points: it is not measured here. */
export function shape(v, { step = 0, fanout = CONTENT_WEIGHTS.ai.fanout } = {}) {
  const sum = v.reduce((s, x) => s + x, 0) || 1; const p = v.map((x) => x / sum); const seoSum = p.slice(0, 4).reduce((s, x) => s + x, 0); const fit = (list, total) => { const whole = list.reduce((s, x) => s + x, 0) || 1; const raw = list.map((x) => (total * x) / whole); if (!step) return raw; const r = raw.map((x) => Math.round(x / step) * step); const off = total - r.reduce((s, x) => s + x, 0); r[r.indexOf(Math.max(...r))] += off; return r; };
  const seo = fit(p.slice(0, 4), 100); const ai = fit(p.slice(4), 100 - fanout); return { seo: Object.fromEntries(KEYS.seo.map((k, i) => [k, seo[i]])), ai: { ...Object.fromEntries(KEYS.ai.map((k, i) => [k, ai[i]])), fanout }, seoShare: step ? Math.round((seoSum * 100) / step) * step / 100 : seoSum };
}
/** searches: [{ n, set, rows: [{ rank, shares }] }]. rho of one search with these weights; null when it says nothing. */
export const rhoOf = (search, W) => (search.rows.length < 4 ? null : spearman(search.rows.map((r) => -r.rank), search.rows.map((r) => combine(r.shares, W).score)));
export const meanRho = (searches, W) => mean(searches.map((s) => rhoOf(s, W)).filter((x) => x != null));

/** The best weights for these searches at one price. Starts at today's weights and at random points, then small steps. */
export function fit(searches, price, { seed = SEED, starts = 6, steps = 220, from = CONTENT_WEIGHTS } = {}) {
  const rnd = seeded(seed); const old = flat(from); const norm = (v) => { const s = v.reduce((a, x) => a + x, 0) || 1; return v.map((x) => x / s); };
  const worth = (v) => (meanRho(searches, shape(v)) ?? -1) - price * v.reduce((s, x, i) => s + Math.abs(x - old[i]), 0);
  let best = { v: old, w: worth(old) };
  for (let s = 0; s < starts; s++) {
    let v = s === 0 ? old : norm(old.map(() => -Math.log(rnd() + 1e-9))); let w = worth(v);
    for (let i = 0, size = 0.25; i < steps; i++, size *= 0.985) { const t = norm(v.map((x) => Math.max(0, x + (rnd() - 0.5) * size))); const u = worth(t); if (u > w) { v = t; w = u; } }
    if (w > best.w) best = { v, w };
  }
  return best.v;
}

/** Weights from some searches, judged on others. */
function judge(tune, test, { seed = SEED, groups = 7, ...opt } = {}) {
  const mixed = shuffle(tune, seeded(seed)); const part = (g) => mixed.filter((_, i) => i % groups === g); const rest = (g) => mixed.filter((_, i) => i % groups !== g);
  const tried = PRICES.map((price) => ({ price, rho: mean(Array.from({ length: groups }, (_, g) => meanRho(part(g), shape(fit(rest(g), price, { seed, starts: 3, steps: 120, ...opt })))).filter((x) => x != null)) }));
  const { price } = tried.reduce((a, b) => (b.rho > a.rho ? b : a)); // the price that did best on searches it had not seen
  const found = shape(fit(tune, price, { seed, ...opt }), { step: 5 }); return { tried, price, found, pairs: test.map((s) => ({ n: s.n, old: rhoOf(s, CONTENT_WEIGHTS), now: rhoOf(s, found) })).filter((p) => p.now != null) };
}

/**
 * One split can be lucky, and who measures again after every change of the engine looks at the same searches again and again. So the same is done on many random splits of
 * all searches. Every search counts once: with its mean over the splits in which it was set aside. The interval is a little too narrow, because every search also helps to
 * find the weights for the others: on 600 made-up samples without any relation, 0 lay outside it in 19%, not in 5%. Together with the first rule wrong weights were taken in 0.8%.
 */
function manySplits(searches, aside, { runs = 200, seed = SEED, ...opt } = {}) {
  const by = new Map(searches.map((s) => [s.n, []]));
  for (let k = 1; k <= runs; k++) { const mixed = shuffle(searches, seeded(seed + k)); for (const p of judge(mixed.slice(aside), mixed.slice(0, aside), { ...opt, seed: seed + k }).pairs) by.get(p.n).push(p.now - p.old); }
  const each = [...by.values()].filter((d) => d.length).map(mean); return { runs, searches: each.length, gain: bootstrap(each, mean) };
}

export function calibrate(searches, { runs, ...opt } = {}) {
  const usable = searches.filter((s) => s.rows.length >= 4 && rhoOf(s, CONTENT_WEIGHTS) != null); const tune = usable.filter((s) => s.set !== 'test'); const test = usable.filter((s) => s.set === 'test');
  if (tune.length < 14 || test.length < 6) return { enough: false, tune: tune.length, test: test.length };
  const { tried, price, found, pairs } = judge(tune, test, opt); const gain = bootstrap(pairs, (d) => mean(d.map((p) => p.now - p.old))); const same = JSON.stringify(found) === JSON.stringify(CONTENT_WEIGHTS); const splits = manySplits(usable, test.length, { ...opt, ...(runs ? { runs } : {}) });
  return { enough: true, tune: tune.length, test: test.length, tried, price, today: CONTENT_WEIGHTS, found, onTune: { before: meanRho(tune, CONTENT_WEIGHTS), after: meanRho(tune, found) }, onTest: { before: mean(pairs.map((p) => p.old)), after: mean(pairs.map((p) => p.now)), gain, better: pairs.filter((p) => p.now > p.old).length, worse: pairs.filter((p) => p.now < p.old).length }, splits, take: !same && gain.low > 0 && splits.gain.low > 0, pairs };
}

const r2 = (x) => (x == null ? 'not measured' : round(x, 2)); const words = (W) => `terms ${W.seo.terms}, structure ${W.seo.structure}, headings ${W.seo.headings}, placement ${W.seo.placement} | upfront answer ${W.ai.upfront}, facts ${W.ai.facts}, evidence ${W.ai.evidence}, fan-out ${W.ai.fanout} | SEO half ${round(W.seoShare * 100, 0)}%`;
export function calibrationReport(C, { label, engine, date }) {
  if (!C.enough) return [`# Weights of the Content Score: ${label}`, '', `Not measured: ${C.tune} searches for tuning and ${C.test} for testing have enough readable pages. At least 14 and 6 are needed. Today's weights stay.`, ''].join('\n');
  return [`# Weights of the Content Score: ${label}`, '', `Engine ${engine}, Google results of ${date}. Weights found on ${C.tune} searches, judged on ${C.test} others. rho = rank correlation between the score and the place on Google.`, '',
    `**${C.take ? 'The new weights are taken' : "Today's weights stay"}.** Mean rho on the searches set aside: ${r2(C.onTest.before)} with today's weights, ${r2(C.onTest.after)} with the new ones (difference ${r2(C.onTest.gain.value)}, 95% interval ${r2(C.onTest.gain.low)} to ${r2(C.onTest.gain.high)}; better on ${C.onTest.better}, worse on ${C.onTest.worse}).`,
    C.onTest.gain.low > 0 ? 'The interval lies above 0.' : C.onTest.gain.high < 0 ? 'The interval lies below 0: the new weights are worse.' : 'The interval includes 0: this sample does not show a real difference.',
    `One split can be lucky. On ${C.splits.runs} random splits of all ${C.splits.searches} searches, weights found on one part change the mean rho on the other part by ${r2(C.splits.gain.value)} on average (95% interval ${r2(C.splits.gain.low)} to ${r2(C.splits.gain.high)}, a little too narrow). ${C.splits.gain.low > 0 ? 'This lies above 0 as well: the new weights are better beyond chance.' : 'This includes 0 or lies below it: not better beyond chance. That does not make today\'s weights good ones.'}`, 'This is no proof that the score predicts rankings: the sample is too small for that.', '',
    '| | Weights |', '| --- | --- |', `| Today | ${words(C.today)} |`, `| Found | ${words(C.found)} |`, '', `On the searches for tuning the new weights reach ${r2(C.onTune.after)} (today ${r2(C.onTune.before)}). That number always looks good, because the weights were made for them.`, '',
    '| Price for moving away from today\'s weights | Mean rho on searches left out |', '| --- | --- |', ...C.tried.map((t) => `| ${t.price}${t.price === C.price ? ' (chosen)' : ''} | ${r2(t.rho)} |`), ''].join('\n');
}

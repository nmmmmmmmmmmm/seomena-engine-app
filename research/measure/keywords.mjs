// Does the keyword verdict (GO / MAYBE / NO) see who really ranks? Two answers of the app stand side by side: the estimate it gives without a
// Serper key (until 0.6.0 the only one) and the measured one from Google's first page. For every search the engine's own functions are run under
// one stated scenario: a new clinic website of that specialty, no page about the topic yet. Next to it stands what the saved
// top 10 shows. There is no "true" winnability to compare with; the comparison shows whether the estimate moves with the results.
import { intentOf, demandOf, winnabilityOf, winnabilityFromTop10, clickSafety, scoreOf, verdictOf, VALUE } from '../../app/backend/strategy/score.mjs';
import { createCollector } from '../../app/backend/strategy/suggest.mjs';
import { normKey } from '../../app/backend/strategy/normalize.mjs';
import { analyzeSerp, fromSerper } from '../../engine/src/serp.js';
import { hostOf, siteOf } from '../lib/host.mjs';
import { kindOfSite } from '../lib/sites.mjs';
import { spearman, bootstrap } from '../lib/stats.mjs';

export const PLACES = ['عمان', 'الاردن', 'طبربور', 'مرج الحمام', 'خلدا', 'جبل الحسين', 'amman', 'jordan'];

/** Demand signals from the saved Google autocomplete lists (research/autocomplete-jo-*.json), read the way the app reads them. */
export function demandSignals(autocomplete) {
  const c = createCollector();
  for (const l of autocomplete.lookups) c.add(l.suggestions, { source: 'google', query: l.typed, lang: l.hl });
  return new Map(c.list().map((k) => [k.key, k]));
}

/** Today's answer for one search. coverage = how many of the client's competitors already have a page on the topic. */
export function todaysVerdict(q, signals, { coverage = 0 } = {}) {
  const k = signals.get(normKey(q)) || { sources: [], hits: 0, bestPos: 99, minTyped: 1 };
  const intent = intentOf(q, { locations: PLACES }); const demand = demandOf(k).value; const win = winnabilityOf(q, { coverage, clientHasPage: false });
  const score = scoreOf({ value: VALUE[intent], demand, win, click: clickSafety(q, intent), relevance: 5 });
  return { intent, demand: Math.round(demand * 10) / 10, win, score, verdict: verdictOf(score, intent, 5) };
}

/** The app's answer with a Serper key: the same search, but winnability from the first page that Google really shows. */
export function measuredVerdict(serp, signals, { opr = {} } = {}) {
  const e = todaysVerdict(serp.q, signals); const { room } = analyzeSerp(fromSerper(serp.answer), { keyword: serp.q, opr, assume: true }); const exact = winnabilityFromTop10({ room }); if (exact == null) return { ...e, room: null }; const win = Math.round(exact * 10) / 10; // as the app shows it, and its verdict goes by that
  const score = scoreOf({ value: VALUE[e.intent], demand: e.demand, win, click: clickSafety(serp.q, e.intent), relevance: 5 }); return { ...e, win, score, verdict: verdictOf(score, e.intent, 5, win), room };
}

/** What the saved results show. kinds: Map website -> kind (corrected by hand where the first guess was wrong). opr: domain -> 0 to 10. */
export function realTop(serp, { opr = {}, kinds = new Map() } = {}) {
  const a = analyzeSerp(fromSerper(serp.answer), { keyword: serp.q, opr }); const n = a.top.length;
  const kind = (r) => { const h = hostOf(r.url); return kinds.get(siteOf(h)) || kindOfSite({ host: h, groups: [serp.group], places: [{ title: r.title }] }).kind; };
  const count = {}; for (const r of a.top) { const k = kind(r); count[k] = (count[k] || 0) + 1; }
  const known = a.top.map((r) => r.opr).filter((x) => x != null);
  return { results: n, kinds: count, clinics: count.clinic || 0, big: (count.directory || 0) + (count.hospital || 0) + (count.institution || 0) + (count.portal || 0) + (count.reference || 0) + (count.media || 0), social: count.social || 0,
    fullTitle: a.top.filter((r) => r.titleMatch === 'full').length, weakSpots: a.weakSpots.length, localPack: (serp.answer.places || []).length, strengthKnown: known.length, medianStrength: known.length ? [...known].sort((x, y) => x - y)[Math.floor(known.length / 2)] : null, kd: a.difficulty.kd, kdLabel: a.difficulty.label };
}

export function keywords(serps, { autocomplete, opr = {}, kinds = new Map() }) {
  const signals = demandSignals(autocomplete);
  const rows = serps.map((s) => ({ n: s.n, q: s.q, group: s.group, set: s.set, open: todaysVerdict(s.q, signals, { coverage: 0 }), crowded: todaysVerdict(s.q, signals, { coverage: 3 }), real: measuredVerdict(s, signals, { opr }), top: realTop(s, { opr, kinds }) }));
  // Positive rho = the estimate calls a search easier when the results really are weaker.
  const agree = (key, sign, answer = 'open') => { const use = rows.filter((r) => r.top[key] != null); return bootstrap(use, (d) => spearman(d.map((r) => r[answer].win), d.map((r) => sign * r.top[key]))); };
  const tally = (k) => rows.reduce((t, r) => { t[r[k].verdict] = (t[r[k].verdict] || 0) + 1; return t; }, {});
  return { rows, verdicts: { open: tally('open'), crowded: tally('crowded'), real: tally('real') }, winValues: [...new Set(rows.map((r) => r.open.win))].sort((a, b) => a - b), realRange: [Math.min(...rows.map((r) => r.real.win)), Math.max(...rows.map((r) => r.real.win))], agreement: { difficulty: agree('kd', -1), clinicsInTop10: agree('clinics', 1), clinicsReal: agree('clinics', 1, 'real'), weakSpots: agree('weakSpots', 1) } };
}

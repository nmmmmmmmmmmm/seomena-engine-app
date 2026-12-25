// Do the engine's page scores go with Google's order? For every search: Spearman's rho between the place (1 to 10) and
// (a) the leave-one-out Content Score and its two halves, (b) the GEO-16 score. Then the mean rho over all searches with a
// bootstrap interval that draws whole searches, because the pages of one search belong together.
// rho > 0 means: a higher score stands higher on Google. It says nothing about cause, and it is no promise of a ranking.
import { DOMParser } from 'linkedom';
import { readPage } from '../../engine/src/page.js';
import { wholePage } from '../../engine/src/decode.js';
import { buildModel } from '../../engine/src/terms.js';
import { competitorScores } from '../../engine/src/score.js';
import { SeoGeo } from '../../engine/src/geo.js';
import { topOf } from '../lib/serps.mjs';
import { mean, spearman, bootstrap } from '../lib/stats.mjs';

const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html'); // as the app reads a page
const MIN_WORDS = 80; // the content editor leaves shorter pages out
export const SCORES = ['content', 'seo', 'ai', 'geo16', 'words'];

/** One search: a row for every page of the top 10 that could be read, with its scores. pages: Map url -> saved page. */
export function scoreSearch(serp, pages) {
  const top = topOf(serp); const seen = new Set(); const rows = [];
  for (const o of top) {
    const saved = pages.get(o.url); const row = { rank: o.rank, url: o.url };
    if (!saved || !saved.html) { rows.push({ ...row, left: (saved && saved.reason) || 'not saved' }); continue; }
    const page = readPage(parse(saved.html), saved.finalUrl || o.url);
    if (page.words < MIN_WORDS) { rows.push({ ...row, left: `only ${page.words} words of main content` }); continue; }
    if (seen.has(saved.finalUrl)) { rows.push({ ...row, left: 'the same page again' }); continue; } seen.add(saved.finalUrl);
    let geo = null; try { const g = SeoGeo.page(parse(saved.html), saved.finalUrl || o.url, { html: saved.html, now: Date.parse(saved.at) }); geo = g.applicable ? g.G : null; } catch { geo = null; }
    rows.push({ ...row, page, words: page.words, geo16: geo });
  }
  const read = rows.filter((r) => r.page);
  if (read.length >= 3) {
    const model = buildModel({ keyword: serp.q, pages: read.map((r) => r.page) });
    const S = competitorScores(model, read.map((r) => r.page), { keyword: serp.q }).rows; // same pages, same order
    read.forEach((r, i) => { r.content = S[i].score; r.seo = S[i].seo; r.ai = S[i].ai; r.shares = S[i].shares; });
  }
  const rho = Object.fromEntries(SCORES.map((k) => { const use = read.filter((r) => r[k] != null); return [k, use.length >= 4 ? spearman(use.map((r) => -r.rank), use.map((r) => r[k])) : null]; }));
  return { n: serp.n, q: serp.q, group: serp.group, set: serp.set, results: top.length, read: read.length, rho, rows: rows.map(({ page, ...r }) => r) };
}

export function positions(serps, pages) {
  const searches = serps.map((s) => scoreSearch(s, pages));
  const over = (list) => Object.fromEntries(SCORES.map((k) => [k, bootstrap(list.filter((s) => s.rho[k] != null), (d) => mean(d.map((s) => s.rho[k])))]));
  return { searches, mean: over(searches), tune: over(searches.filter((s) => s.set !== 'test')), test: over(searches.filter((s) => s.set === 'test')) };
}

// What a visitor's browser shows: the page after its scripts have run. The engine reads only the HTML the server sends, so a
// page that is built by JavaScript looks empty to it. With both versions saved, that kind of false alarm can be counted.
// The home page and the pages the audit names most often, six at most per website, one after another.
import { fileName } from './store.mjs';
import { pool } from './pages.mjs';
import { NO_INTERNET } from './polite.mjs';
import { isWall } from './wall.mjs';

export const PER_SITE = 6;

/** The pages to open: the home page, then the pages that the most findings name, then the first ones of the crawl. */
export function pagesToOpen(result, max = PER_SITE) {
  const ok = result.pages.filter((p) => p.status === 200 && p.isHtml && !p.dupOf && !p.offsite).map((p) => p.url); const named = new Map(ok.map((u) => [u, 0]));
  for (const i of result.issues) for (const e of i.examples || []) { const u = String(e).split('  ←  ')[0]; if (named.has(u)) named.set(u, named.get(u) + 1); }
  const rest = ok.filter((u) => u !== result.site.final).map((u, i) => [u, i]).sort((a, b) => named.get(b[0]) - named.get(a[0]) || a[1] - b[1]).map(([u]) => u);
  return [...ok.filter((u) => u === result.site.final), ...rest].slice(0, max);
}
/** A page counts when the website answered 200 with the page itself. */
export const isShown = (p) => p.status === 200 && !!p.html && !p.wall;

/**
 * open(url): see browser.mjs. check(url) -> { ok, refused } from the polite fetch; online() says whether this computer has internet.
 * A page that failed is tried once more at the end, and again on the next run, three times in all.
 */
export async function collectRendered({ areas, store, open, check, online = async () => true, atOnce = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), onLine = () => {} }) {
  const jobs = areas.filter((a) => store.has(`${a}/index.json`)).flatMap((area) => store.readJson(`${area}/index.json`).filter((r) => r.ok).map((r) => ({ host: r.host, dir: `${area}/${fileName(r.host)}` })));
  const saved = (j) => (store.has(`${j.dir}/rendered.jsonl.gz`) ? store.readJsonl(`${j.dir}/rendered.jsonl.gz`) : null); const open_ = (j) => { const s = saved(j); return !s || s.some((p) => p.again); };
  const look = async (page) => {
    const may = await check(page); if (!may.ok) return may.refused == null ? { error: 'closed by robots.txt' } : { error: may.refused ? `turned our browser away (HTTP ${may.refused})` : 'the website does not answer', again: true };
    let r; try { r = await open(page); } catch (e) { r = { error: String((e && e.message) || e).slice(0, 200) }; }
    if (r.html && isWall(r.html)) r.wall = true; const passes = (r.error && r.error !== 'closed by robots.txt') || r.wall || r.status === 429 || r.status >= 500; return passes ? { ...r, again: true } : r;
  };
  let done = 0; let gone = false;
  const one = async (j) => {
    const old = new Map((saved(j) || []).map((p) => [p.page, p])); const list = old.size ? [...old.keys()] : pagesToOpen(store.readGz(`${j.dir}/result.json.gz`)); const out = []; let first = true;
    for (const page of list) {
      const before = old.get(page); if (before && !before.again) { out.push(before); continue; } if (gone) { out.push(before || { page, error: NO_INTERNET, again: true }); continue; }
      if (!first) await sleep(2000); first = false; const at = new Date().toISOString(); let r = await look(page);
      if (r.again && !(await online())) { for (let waited = 0; waited < 600000 && !(await online()); waited += 5000) await sleep(5000); if (await online()) r = await look(page); else { gone = true; out.push(before || { page, error: NO_INTERNET, again: true }); continue; } }
      if (r.again) { r.tries = ((before && before.tries) || 0) + 1; if (r.tries >= 3) delete r.again; } out.push({ page, at, ...r });
    }
    store.jsonl(`${j.dir}/rendered.jsonl.gz`, out); done++; onLine(`Website ${done} of ${jobs.length}: ${out.filter(isShown).length} of ${out.length} pages`);
  };
  for (let round = 0; round < 2 && !gone; round++) { const todo = jobs.filter(open_); if (!todo.length) break; if (round) onLine(`Trying ${todo.length} website${todo.length > 1 ? 's' : ''} once more`); done = jobs.length - todo.length; await pool(todo, atOnce, one); }
  if (gone) throw new Error(NO_INTERNET);
  const pages = jobs.flatMap((j) => saved(j)); return { sites: jobs.length, pages: pages.length, opened: pages.filter(isShown).length, waiting: pages.filter((p) => p.again).length };
}

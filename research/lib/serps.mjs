// Google's first results page for every search, from Serper, saved exactly as it came back.
// The request is the one the app sends today (app/backend/content.mjs, serperRaw), so the data shows what the engine gets.
// A few searches are asked a second time with the location set to Amman, to see how much the top 10 changes.
// Free searches are counted on disk before they are sent. A search that got no answer counts too, because Serper may have
// charged it. Planned: 45. Hard limit: 50, so five lost ones can be repeated. A second run asks only for what is missing.
import { langOf } from '../../engine/src/text.js';

export const SERPER_URL = 'https://google.serper.dev/search';
export const PLACES_URL = 'https://google.serper.dev/places';
export const LOCATIONS = ['Amman, Amman Governorate, Jordan', 'Amman, Jordan', 'Jordan']; // first one Serper accepts
export const SPARE = 5;
export const LIMIT_ALL = 50; // every search of this project together: 40 first pages, 5 repeats with a location, and what is left for lost ones and the map results
const NOT_SENT = /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ENETDOWN|CONNECT_TIMEOUT|CERT|SSL|TLS/i; // the request never reached Serper

export const serpFile = (n, repeat = false) => `serps/${String(n).padStart(2, '0')}${repeat ? '-amman' : ''}.json`;
const problem = (message, more = {}) => Object.assign(new Error(message), more);

/** One search. Throws with a short reason; the key is never part of it. sent = Serper may have charged it. */
export async function askSerper(body, { key, fetch: f, timeoutMs = 30000, url = SERPER_URL }) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeoutMs); const hide = (s) => String(s || '').split(key).join('[key]').slice(0, 160);
  let r; let text;
  try { r = await f(url, { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal }); text = await r.text(); }
  catch (e) { const code = String((e.cause && (e.cause.code || e.cause.message)) || ''); throw problem(ctrl.signal.aborted ? 'no answer in 30 seconds' : hide(`${e.message || e}${code ? ` (${code})` : ''}`), { offline: NOT_SENT.test(code), sent: !NOT_SENT.test(code) }); }
  finally { clearTimeout(t); }
  let j = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
  if (r.ok && j && typeof j === 'object' && !Array.isArray(j)) return j; // saved as it is, also when it holds no results
  if (r.ok) throw problem('the answer is not readable', { sent: true });
  const said = hide(j && j.message);
  if (r.status === 401 || r.status === 403) throw problem(`Serper refused the key (HTTP ${r.status}${said ? ': ' + said : ''}). Check it in the app: Settings, Serper, Test.`, { stop: true });
  if (/credit/i.test(said)) throw problem('Serper says there are no free searches left on this key.', { stop: true });
  throw problem(`HTTP ${r.status}${said ? ': ' + said : ''}`, { status: r.status });
}

export async function collectSerps({ plan, key, fetch: f, store, now = () => new Date(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), gapMs = 500, onLine = () => {} }) {
  if (plan.status !== 'approved') throw problem('The list of searches is not approved yet (research/searches.json).');
  if (!key) throw problem('No Serper key in the app. Open SEO MENA Engine, Settings, and save the Serper key first.');
  const jobs = [...plan.searches.map((s) => ({ s, file: serpFile(s.n), repeat: false })),
    ...(plan.repeatWithLocation || []).map((n) => ({ s: plan.searches.find((x) => x.n === n), file: serpFile(n, true), repeat: true }))];
  const limit = jobs.length + SPARE; const usage = { answered: 0, lost: 0, credits: 0, open: null, failedRuns: {}, ...(store.has('serps/usage.json') ? store.readJson('serps/usage.json') : {}) };
  // Never fewer than the answers that are really there, whatever happened to the counter file.
  const saved = () => jobs.filter((j) => store.has(j.file)).length; const keep = () => store.json('serps/usage.json', usage);
  if (usage.open) { if (!store.has(usage.open)) usage.lost++; usage.open = null; } usage.answered = Math.max(usage.answered, saved());
  const failed = []; let place = 0; let offline = 0; // place: index into LOCATIONS
  for (const [i, job] of jobs.entries()) {
    if (store.has(job.file)) continue;
    const params = { q: job.s.q, gl: plan.country || 'jo', hl: langOf(job.s.q), num: 10 };
    for (let attempt = 1; ; attempt++) {
      if (usage.answered + usage.lost >= limit) throw problem(`Stopped: ${usage.answered + usage.lost} free searches used, which is the limit.`);
      const body = job.repeat ? { ...params, location: LOCATIONS[place] } : params;
      usage.open = job.file; keep(); // counted before it is sent
      try {
        const answer = await askSerper(body, { key, fetch: f }); usage.answered++; usage.credits += Number(answer.credits) || 1; usage.open = null; keep(); // paid, whatever happens to the file
        store.json(job.file, { n: job.s.n, q: job.s.q, group: job.s.group, set: job.s.set, repeat: job.repeat, params: body, at: now().toISOString(), source: SERPER_URL, answer });
        offline = 0; onLine(`Search ${i + 1} of ${jobs.length}: ${(answer.organic || []).length} results`);
        break;
      } catch (e) {
        if (usage.open) { usage.open = null; if (e.sent) usage.lost++; keep(); }
        if (e.stop || !('sent' in e || 'status' in e)) throw e; // a refused key, no credits left, or a file that could not be written
        if (e.offline && ++offline >= 3) throw problem(`No internet connection to Serper: ${e.message}`);
        if (job.repeat && e.status === 400 && place < LOCATIONS.length - 1) { place++; continue; } // this place name is not accepted: try the next one
        if (attempt < 3 && e.status !== 400) { await sleep(2000 * attempt); continue; }
        usage.failedRuns[job.file] = (usage.failedRuns[job.file] || 0) + 1; keep();
        failed.push({ n: job.s.n, repeat: job.repeat, reason: e.message }); onLine(`Search ${i + 1} of ${jobs.length}: failed, ${e.message}`);
        break;
      }
    }
    await sleep(gapMs);
  }
  return { asked: jobs.length, saved: saved(), used: usage.answered + usage.lost, lost: usage.lost, credits: usage.credits, failed };
}

/**
 * Three searches at Serper's list of places. Found on 25 Dec 2026: none of our 45 answers of /search holds "places" (Google's map box), "people also
 * ask" or "related searches" any more, so an empty list there says nothing about Google. This shows what the other address sends for Jordan.
 */
export async function collectPlaces({ key, fetch: f, store, now = () => new Date(), onLine = () => {} }) {
  if (!key) throw problem('No Serper key in the app.'); const asks = [{ q: 'دكتور اسنان عمان' }, { q: 'دكتور اسنان عمان', location: LOCATIONS[0] }, { q: 'مركز علاج طبيعي عمان', location: LOCATIONS[0] }];
  const rows = store.has('places.json') ? store.readJson('places.json') : []; const paid = (r) => Number(r.answer.credits) || 1;
  // These searches count against the same limit as the first pages (45 planned, 50 at most). What one of them costs is known only after the first answer.
  const before = store.has('serps/usage.json') ? (({ credits = 0, answered = 0, lost = 0 }) => Math.max(credits, answered + lost))(store.readJson('serps/usage.json')) : 0; const limit = LIMIT_ALL;
  for (const a of asks.slice(rows.length)) {
    const spent = before + rows.reduce((s, r) => s + paid(r), 0); const next = rows.length ? paid(rows[rows.length - 1]) : 1;
    if (spent + next > limit) { onLine(`Stopped before search ${rows.length + 1} of ${asks.length}: ${spent} free searches are used, one more here costs ${next}, and ${limit} is the limit.`); break; }
    const body = { gl: 'jo', hl: 'ar', ...a }; const answer = await askSerper(body, { key, fetch: f, url: PLACES_URL }); rows.push({ params: body, at: now().toISOString(), source: PLACES_URL, answer }); store.json('places.json', rows); onLine(`Places ${rows.length} of ${asks.length}: ${(answer.places || []).length} results, ${paid(rows[rows.length - 1])} free search${paid(rows[rows.length - 1]) === 1 ? '' : 'es'}`);
  }
  return { asked: asks.length, saved: rows.length, credits: rows.reduce((s, r) => s + paid(r), 0), usedInAll: before + rows.reduce((s, r) => s + paid(r), 0) };
}

/** Searches that are still missing, without those that failed in two runs: they will not come. */
export function missingSearches(plan, store) { const failed = store.has('serps/usage.json') ? store.readJson('serps/usage.json').failedRuns || {} : {}; return plan.searches.filter((s) => !store.has(serpFile(s.n)) && !((failed[serpFile(s.n)] || 0) >= 2)).map((s) => s.n); }

/** All saved answers, without the repeats unless asked for. */
export function readSerps(store, { repeats = false } = {}) {
  return store.list('serps').filter((f) => /^\d+(-amman)?\.json$/.test(f) && (/-amman/.test(f) === repeats)).map((f) => store.readJson('serps/' + f)).sort((a, b) => a.n - b.n);
}
/** The top 10 organic results of one saved answer. */
export const topOf = (serp) => (serp.answer.organic || []).map((o, i) => ({ rank: o.position || i + 1, url: o.link || '', title: o.title || '', snippet: o.snippet || '' })).filter((o) => /^https?:/.test(o.url)).sort((a, b) => a.rank - b.rank).slice(0, 10);

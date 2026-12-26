// Runs today's audit, unchanged, on real clinic websites through the app's own audit job (app/backend/audit.mjs) with the
// app's default of 40 pages. Only the speed of the crawl is lower: one page at a time and 1.5 seconds between pages.
// Next to each result it saves every answer the engine got, so the same audit can be played again later (replay.mjs) and a
// finding can be checked against the page the engine saw.
import { readFileSync, rmSync } from 'node:fs';
import { runAuditJob } from '../../app/backend/audit.mjs';
import { pageSpeed } from '../../engine/src/engine.js';
import { UA } from '../../app/backend/content.mjs';
import { createPolite, NO_INTERNET } from './polite.mjs';
import { fileName, readBody } from './store.mjs';
import { hostOf, siteOfUrl } from './host.mjs';
import { pool } from './pages.mjs';
import { isWall } from './wall.mjs';

export const CRAWL = { maxPages: 40, concurrency: 1, delay: 1500 };
const MAX_TEXT = 10 * 1024 * 1024; const BINARY = /^(image|video|audio|font)\/|pdf|zip|octet-stream/;

/** Keeps every answer of one website, and every reply of PageSpeed about it. Give .onAnswer and .onApi to the polite fetch. */
export function createRecorder({ now = () => performance.now() } = {}) {
  const answers = []; const psi = []; const pending = [];
  return {
    answers, psi, done: () => Promise.allSettled(pending),
    onAnswer(ask, res, error) {
      const a = { url: ask.url, method: ask.method, redirect: ask.redirect, at: ask.at, own: ask.own, total: Math.round(now() - ask.asked) }; answers.push(a);
      if (error) { if (error.closedByRobots) Object.assign(a, { closed: true, refused: error.refused }); else Object.assign(a, { status: 0, error: error.name === 'AbortError' ? 'timeout' : String((error.cause && error.cause.code) || error.message || error).slice(0, 200) }); return; }
      Object.assign(a, { status: res.status, finalUrl: res.url || ask.url, redirected: !!res.redirected, headers: Object.fromEntries([...res.headers].filter(([k]) => k !== 'set-cookie')) });
      if (ask.method !== 'GET' || BINARY.test((res.headers.get('content-type') || '').toLowerCase())) return;
      pending.push(readBody(res.clone(), MAX_TEXT).then((body) => Object.assign(a, body, { total: Math.round(now() - ask.asked) })).catch((e) => Object.assign(a, { status: 0, error: e.name === 'AbortError' ? 'timeout' : String(e.message || e).slice(0, 200), total: Math.round(now() - ask.asked) }))); // it broke off in the middle
    },
    onApi(res, { url, error }) {
      if (!/runPagespeed$/.test(new URL(url).pathname)) return; const i = psi.push(null) - 1;
      if (error) { psi[i] = { failed: error.name === 'AbortError' ? 'timeout' : String(error.message || error).slice(0, 200) }; return; }
      pending.push(res.clone().json().then((j) => { psi[i] = slimPsi(j); }).catch((e) => { psi[i] = { failed: String(e.message || e).slice(0, 200) }; })); // not JSON: the engine gets the same message
    },
  };
}

/** PageSpeed's answer without its long tables (most of its size). The picture of the finished page stays: it shows what a visitor sees. */
export function slimPsi(j) {
  const L = j.lighthouseResult || {}; const all = L.audits || {}; const shot = (all['final-screenshot'] || {}).details;
  const audits = Object.fromEntries(Object.entries(all).filter(([, a]) => a && (a.numericValue != null || a.score != null)).map(([k, a]) => [k, { score: a.score, numericValue: a.numericValue ?? null, displayValue: a.displayValue || '' }]));
  return { id: j.id, analysisUTCTimestamp: j.analysisUTCTimestamp, error: j.error || null, loadingExperience: j.loadingExperience || null, originLoadingExperience: j.originLoadingExperience || null,
    lighthouse: { version: L.lighthouseVersion, fetchTime: L.fetchTime, finalUrl: L.finalDisplayedUrl || L.finalUrl, formFactor: (L.configSettings || {}).formFactor, runtimeError: L.runtimeError || null, runWarnings: L.runWarnings || [], categories: Object.fromEntries(Object.entries(L.categories || {}).map(([k, c]) => [k, c.score])), audits, screenshot: (shot && shot.data) || null } };
}

/** Findings this run cannot judge, because robots.txt closed the address the engine needed or our own pause fell into a page time. */
export function notMeasured(answers, result) {
  const shut = answers.filter((a) => a.closed && a.refused == null).map((a) => new URL(a.url).pathname); const out = [];
  if (shut.some((p) => /\.xml(\.gz)?$/i.test(p) || /sitemap/i.test(p))) out.push('sitemap_missing', 'sitemap_not_in_robots', 'orphan_pages');
  if (shut.some((p) => /^\/seomena-check-/.test(p))) out.push('soft_404');
  if (shut.includes('/llms.txt')) out.push('no_llms');
  const never = new Set(answers.filter((a) => a.closed).map((a) => a.url)); const fired = (id) => result.issues.find((i) => i.id === id);
  if (result.pages.some((p) => !p.status && never.has(p.url))) out.push(fired('pages_unchecked') ? 'pages_unchecked' : 'pages_error'); // the crawl was led to a closed page
  // Since engine 2.2.0 the rule looks at the middle one of at least 5 pages (1.8 seconds); before, it counted every page over 1.5 seconds.
  const own = new Map(answers.map((a) => [a.url, a.own || 0])); const real = (p) => p.ms - (own.get(p.url) || 0); const slow = fired('slow_server');
  if (slow && slow.scope === 'site') { const t = result.pages.filter((p) => p.status === 200).map(real).sort((a, b) => a - b); if (t[Math.floor(t.length / 2)] <= 1800) out.push('slow_server'); } else if (result.pages.some((p) => p.ms > 1500 && real(p) <= 1500)) out.push('slow_server');
  return out;
}

/** PageSpeed again, until it works: 'ok' or the reason, one for every try. */
async function trySpeed(url, { psiKey, times, sleep, clean }) {
  const tries = []; while (tries.length < times && tries[tries.length - 1] !== 'ok') { await sleep(5000); const p = await pageSpeed(url, psiKey); tries.push(p.error ? clean(p.error) : p.performance == null ? 'no speed score' : 'ok'); } return tries;
}

/** Addresses that failed for a reason that can pass: no answer, "too many requests", a server error. */
const mayPass = (a) => a.redirect === 'follow' && !a.closed && (a.status === 0 || a.status === 408 || a.status === 425 || a.status === 429 || a.status >= 500);

const seconds = (from) => Math.round((Date.now() - from) / 1000);

/**
 * Audit one website. Returns a short row; the result, the answers and the PageSpeed reply go to the store. row.again = try it once
 * more later. tries = how often it was tried before; each new try goes slower.
 */
export async function auditSite(site, { fetch: realFetch, store, area = 'audits', psiKey = '', crawl = CRAWL, gapMs = 1000, limitMs = 25 * 60000, tries: before = 0, leadsTo = [], online = null, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), onLog = () => {}, onOffline = null }) {
  const host = hostOf(site.origin); const name = fileName(host); const home = new URL('/', site.origin); const started = Date.now();
  const head = { host, origin: site.origin, level: site.level, best: site.best, groups: site.groups, startedAt: new Date(started).toISOString() }; const no = (reason, again = false) => ({ ...head, ok: false, ...(again ? { again } : {}), reason: store.clean(reason) });
  const recorder = createRecorder(); const halt = new AbortController(); let turnedAway = 0;
  const gap = gapMs * (1 + before); const polite = createPolite({ fetch: realFetch, gapMs: gap, onOffline, headers: { 'user-agent': UA }, onAnswer: recorder.onAnswer, onApi: recorder.onApi, online, sleep, mask: store.clean, onShut: (status) => { turnedAway = status; halt.abort(); } });
  const old = globalThis.fetch; globalThis.fetch = polite.fetch; // the engine uses the global fetch
  try {
    // robots.txt comes first. The engine opens the home page before it reads robots.txt, so this check is ours.
    const R = await polite.robots(home.origin); const other = home.host.startsWith('www.') ? home.host.slice(4) : 'www.' + home.host;
    if (R.refuse) return no(R.status ? `robots.txt answered HTTP ${R.status}: left alone` : `the website does not answer (${R.error})`, true);
    if (!(await polite.allowed(home.href))) return no('closed by robots.txt');
    // The same for every other form of the address the engine opens (http, with or without www, a new domain), so that our reading
    // of a robots.txt never falls into a page time the engine measures. The last pause is there for the same reason.
    for (const o of new Set([`https://${home.host}`, `http://${home.host}`, `${home.protocol}//${other}`, ...leadsTo])) await polite.robots(o);
    const pause = polite.pauseOf(home.hostname); await sleep(pause + 200); const outages = polite.state.outages;
    let job = null; let error = '';
    try {
      job = await runAuditJob({ url: home.href, maxPages: crawl.maxPages, psi: !!psiKey, psiKey, whatsapp: '', outDir: store.path(area, name), signal: AbortSignal.any([AbortSignal.timeout(limitMs), halt.signal]), engineOpts: { concurrency: crawl.concurrency, delay: Math.max(crawl.delay * (1 + before), pause > gap ? pause + 500 : 0) }, onProgress: () => {} });
    } catch (e) { error = turnedAway ? `the website turned our crawler away (HTTP ${turnedAway})` : e.name === 'AbortError' ? `stopped after ${Math.round(limitMs / 60000)} minutes` : String(e.message || e).slice(0, 200); }
    await recorder.done(); const answers = recorder.answers; const speedOwn = recorder.psi.length; // PageSpeed answers the engine asked for itself: two when the first brought nothing
    const result = job && JSON.parse(store.clean(readFileSync(job.files.json, 'utf8')));
    if (job) for (const f of Object.values(job.files)) rmSync(f, { force: true }); // the app's own report files; the result is kept below, under one name
    if (result) {
      // The page times as the engine measured them, so a replay gives exactly the same findings.
      const ms = new Map(result.pages.map((p) => [p.url, p.ms])); if (result.pages[0]) ms.set(answers[0].url, result.pages[0].ms); // the home page is listed under the address it led to
      for (const a of answers) if (a.method === 'GET' && a.redirect === 'follow' && ms.has(a.url)) { a.total = ms.get(a.url); ms.delete(a.url); }
      // The slow pages the engine asked a second time are the last answer of their address.
      const again = result.slowAgain || { urls: [], times: [] }; again.urls.forEach((u, i) => { const list = answers.filter((a) => a.method === 'GET' && a.redirect === 'follow' && a.url === u); if (list.length > 1) list[list.length - 1].total = again.times[i]; });
    }
    store.jsonl(`${area}/${name}/answers.jsonl.gz`, answers); const asked = answers.length;
    if (!result) return no(error, !/refused our checker \(answer (401|403|405|451)\)/.test(error)); // a firewall does not change its mind in an hour
    if (polite.state.outages > outages) return no('our internet connection was down during this audit', true);
    const away = answers.find((a) => a.closed && a.refused != null && a.redirect === 'follow'); if (away) return no(`robots.txt of ${new URL(away.url).host} answered ${away.refused ? 'HTTP ' + away.refused : 'nothing'}: left alone`, true);
    const first = answers[0]; if (isWall(first.text)) return no('the home page is a bot check, not the website', true);
    // A failure can be a moment's trouble. Every address that failed is asked once more; if one of them works now, the findings of
    // this audit are not safe and it is done again. After the third time it stands, without the findings about failing addresses.
    let healed = 0; for (const a of answers.filter(mayPass).slice(0, 10)) { try { const r = await polite.fetch(a.url, { method: a.method, headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) }); if (r.status !== a.status && r.status < 500 && r.status !== 429) healed++; } catch { /* it still fails, so the finding is true */ } }
    if (healed && before < 2) return no(`${healed} address${healed > 1 ? 'es' : ''} failed during the audit and work${healed > 1 ? '' : 's'} now`, true);
    answers.length = asked; // the second look is not part of the recording
    if (polite.state.outages > outages) return no('our internet connection was down during this audit', true);
    store.gz(`${area}/${name}/result.json.gz`, result);
    // PageSpeed fails now and then, and the engine asks a second time by itself. Two more tries show how often a later one helps; the engine's own result stays as it is.
    const tries = result.psi ? [result.psi.error || (result.scores.speed == null ? 'no speed score' : 'ok')] : [];
    if (tries.length && tries[0] !== 'ok') tries.push(...await trySpeed(result.site.final, { psiKey, times: 2, sleep, clean: store.clean })); await recorder.done();
    if (recorder.psi.length) store.gz(`${area}/${name}/pagespeed.json.gz`, recorder.psi); // all tries, in order
    const isPage = first.status === 200 && /html/.test((first.headers || {})['content-type'] || ''); const unsafe = healed ? ['pages_error', 'broken_links'] : [];
    const row = { ...head, ok: isPage, ...(isPage ? {} : { reason: `the home page answered HTTP ${first.status}${first.status === 200 ? ', but not with a web page' : ''}`, ...(mayPass(first) ? { again: true } : {}) }), seconds: seconds(started), finalUrl: result.site.final, engine: result.version, pages: result.crawl.fetched, complete: result.crawl.complete, scores: result.scores, grade: result.grade, issues: result.issues.length,
      speed: !result.psi ? 'not measured (no PageSpeed key)' : tries[0] === 'ok' ? 'measured' : 'failed: ' + tries[0], speedTries: tries, speedOwn, notMeasured: [...new Set([...notMeasured(answers, result), ...unsafe])], closedByRobots: answers.filter((a) => a.closed).length };
    return row;
  } catch (e) { if (e.message !== NO_INTERNET) throw e; return { ...no(NO_INTERNET, true), noInternet: true }; } finally { globalThis.fetch = old; onLog(polite.log); }
}

/**
 * All sites, a few at once; run(site, tries) does one audit. A site that failed for a reason that can pass (no answer, our own
 * connection, a bot check, the time limit) is tried once more at the end, and again on the next run, three times in all. When the
 * internet connection stays away for 10 minutes, the step ends.
 */
export async function collectAudits({ sites, run, store, area = 'audits', atOnce = 3, onLine = () => {} }) {
  const rowFile = (s) => `${area}/${fileName(hostOf(s.origin))}/row.json`; const saved = (s) => (store.has(rowFile(s)) ? store.readJson(rowFile(s)) : null); let done = 0;
  let gone = false; const one = async (s) => {
    if (gone) return; const before = saved(s); let row; try { row = await run(s, (before && before.tries) || 0); } catch (e) { row = { host: hostOf(s.origin), origin: s.origin, level: s.level, best: s.best, groups: s.groups, ok: false, again: true, reason: store.clean(String((e && e.message) || e)).slice(0, 200) }; }
    if (row.noInternet) { gone = true; return; } // says nothing about the website, so it does not count as a try
    if (row.again) { row.tries = ((before && before.tries) || 0) + 1; if (row.tries >= 3) delete row.again; }
    store.json(rowFile(s), row); done++;
    onLine(`Clinic ${done} of ${sites.length}: ${row.ok ? `${row.pages} pages, ${row.issues} findings, ${row.seconds} seconds` : `skipped, ${row.reason}`}`);
  };
  const todo = () => sites.filter((s) => { const r = saved(s); return !r || r.again; });
  const first = todo(); done = sites.length - first.length; await pool(first, atOnce, one);
  const second = todo(); if (second.length) { onLine(`Trying ${second.length} website${second.length > 1 ? 's' : ''} once more`); done = sites.length - second.length; await pool(second, atOnce, one); }
  const rows = sites.map((s) => saved(s) || { host: hostOf(s.origin), origin: s.origin, level: s.level, best: s.best, groups: s.groups, ok: false, again: true, reason: NO_INTERNET }); store.json(`${area}/index.json`, rows); if (gone) throw new Error(NO_INTERNET); const ok = rows.filter((r) => r.ok);
  return { sites: rows.length, audited: ok.length, skipped: rows.filter((r) => !r.ok).map((r) => ({ host: r.host, reason: r.reason })), waiting: rows.filter((r) => r.again).length, onePage: ok.filter((r) => r.pages < 2).length, speedMeasured: ok.filter((r) => r.scores.speed != null).length, speedLater: ok.filter((r) => r.scores.speed == null && (r.speedTries || []).includes('ok')).length };
}

/**
 * PageSpeed once more on a later run, for audited websites that have no speed yet: it failed every time, or the key was saved in
 * the app only now. The audit's own result stays as it is.
 */
export async function collectSpeed({ store, area = 'audits', psiKey, fetch: realFetch, before, atOnce = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), onLine = () => {} }) {
  const rows = store.readJson(`${area}/index.json`); const todo = rows.filter((r) => r.ok && r.startedAt < before && !r.speedTries.includes('ok') && (r.speedRuns || 0) < 2); if (!todo.length) return 0;
  onLine(`Asking PageSpeed again for ${todo.length} website${todo.length > 1 ? 's' : ''}`); const replies = new Map(todo.map((r) => [r.finalUrl, createRecorder()])); const old = globalThis.fetch;
  globalThis.fetch = createPolite({ fetch: realFetch, mask: store.clean, onApi: (res, o) => { const r = replies.get(new URL(o.url).searchParams.get('url')); if (r) r.onApi(res, o); } }).fetch;
  try {
    await pool(todo, atOnce, async (row) => {
      const tries = await trySpeed(row.finalUrl, { psiKey, times: 3, sleep, clean: store.clean }); const got = replies.get(row.finalUrl); await got.done(); const file = `${area}/${fileName(row.host)}/pagespeed.json.gz`;
      store.gz(file, [...(store.has(file) ? store.readGz(file) : []), ...got.psi]); row.speedTries.push(...tries); row.speedRuns = (row.speedRuns || 0) + 1; store.json(`${area}/${fileName(row.host)}/row.json`, row);
    });
  } finally { globalThis.fetch = old; }
  store.json(`${area}/index.json`, rows); return todo.filter((r) => r.speedTries.includes('ok')).length;
}

/** Two addresses of one website (a second domain that leads to the first) are audited once. leads: host -> where its pages led to; taken = sites of another list. */
export function withoutTwins(sites, leads = new Map(), taken = []) {
  const all = (s) => [siteOfUrl(s.origin), ...[...(leads.get(hostOf(s.origin)) || [])].map(siteOfUrl)]; const seen = new Set(taken.flatMap(all)); const out = [];
  for (const s of sites) { if (all(s).some((x) => seen.has(x))) continue; all(s).forEach((x) => seen.add(x)); out.push(s); }
  return out;
}

/** What replay.mjs needs to play a saved audit again. The PageSpeed replies come in the order they were given: an engine that asks once takes the first, one that asks again takes the next. */
export function recordingOf(store, file, row) {
  const psi = store.has(file('pagespeed.json.gz')) ? store.readGz(file('pagespeed.json.gz')) : [];
  const turns = store.has(file('result.json.gz')) && !!(store.readGz(file('result.json.gz')).crawl || {}).turns; // which pages it holds depends on the order of the engine that made it
  return { url: new URL('/', row.origin).href, turns, records: store.readJsonl(file('answers.jsonl.gz')), psi: /^not measured/.test(row.speed) ? [] : psi };
}

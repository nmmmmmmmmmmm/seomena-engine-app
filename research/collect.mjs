// Collects the real data for the accuracy project (Phase 1). It runs inside Electron for one reason: the API keys are encrypted
// for the SEO MENA Engine app and only Electron on this computer can read them. Keys are never printed and never written: every
// file is checked against them first (lib/store.mjs). The app's own folder is only read.
// Start it with research/collect.cmd (Windows) or `npm run research`. It can be stopped and started again: it keeps what it has.
//   --only=serps,strength,searchconsole,pages,audits,later,rendered   run some steps only
//   --only=places       three searches at Serper's list of places (Google's map results), not part of a normal run
//   --status            show which keys are saved and what is already collected, then stop
//   --plan              what start.mjs asks the user about before a run: missing keys and the price of the paid part
//   --plan --quiet      the same without a word: start.mjs looks again whether a key was saved in the meantime
//   --pay-up-to=<USD>   also run the paid AI visibility test, and stop before it costs more than this
//   --list              audit the clinic websites of research/checks/clinics.json (found without Google, so without positions); no key is needed
import { app, safeStorage, powerSaveBlocker } from 'electron';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { readFileSync, existsSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { createSettings } from '../app/backend/settings.mjs';
import { UA } from '../app/backend/content.mjs';
import { openPageRank } from '../app/backend/strategy/wiki.mjs';
import { VERSION as ENGINE } from '../engine/src/engine.js';
import { createStore } from './lib/store.mjs';
import { createPolite, isOnline, NO_INTERNET } from './lib/polite.mjs';
import { collectPlaces, collectSerps, missingSearches, readSerps, serpFile, topOf } from './lib/serps.mjs';
import { collectPages, readPages, countOf } from './lib/pages.mjs';
import { hostOf } from './lib/host.mjs';
import { siteTable, pickSites, drawList } from './lib/sites.mjs';
import { collectAudits, collectSpeed, withoutTwins } from './lib/audits.mjs';
import { collectRendered } from './lib/rendered.mjs';
import { createBrowser } from './lib/browser.mjs';
import { collectSearchConsole } from './lib/searchconsole.mjs';
import { aiCost, aiFile, collectAi, readAi, ENGINE_KEYS } from './lib/aivis.mjs';
import { takeLock, isAlive } from './lib/lock.mjs';
import { createLog } from './lib/log.mjs';

const here = dirname(fileURLToPath(import.meta.url)); process.noDeprecation = true; // Electron's notes for developers do not belong on this screen
const OUT = process.env.SEOMENA_RESEARCH_OUT || join(here, 'data'); const WORK = process.env.SEOMENA_RESEARCH_WORK || join(OUT, 'work');
// The app's settings folder. Its name comes from the product name; the second one is the package name, as a fallback.
const folders = ['SEO MENA Engine', 'seomena-engine-app'].map((n) => join(app.getPath('appData'), n));
const appDir = process.env.SEOMENA_USER_DATA || folders.find((f) => existsSync(join(f, 'keys.bin'))) || folders[0];
// This program gets a profile of its own, so it never touches the app's and the app may stay open. On Windows the key that opens
// the saved keys is in "Local State" (itself locked to this Windows user), so a copy of that file goes with it.
const profile = join(WORK, 'profile'); mkdirSync(profile, { recursive: true }); if (existsSync(join(appDir, 'Local State'))) copyFileSync(join(appDir, 'Local State'), join(profile, 'Local State'));
app.setPath('userData', profile); app.disableHardwareAcceleration(); // nothing is shown, so the graphics card is not needed

const args = process.argv.slice(1); const flag = (n) => args.find((a) => a === '--' + n || a.startsWith('--' + n + '=')); const valueOf = (n) => (flag(n) || '').split('=')[1] || '';
const STEPS = ['serps', 'strength', 'searchconsole', 'pages', 'audits', 'later', 'rendered'];
const LIST = !!flag('list'); const only = flag('only') ? valueOf('only').split(',').map((s) => s.trim()) : LIST ? ['audits', 'later', 'rendered'] : STEPS; const budget = Number(valueOf('pay-up-to')) || 0; const NEEDED = 25;
const fast = process.env.SEOMENA_RESEARCH_FAST === '1'; const pauses = fast ? { sleep: async () => {} } : {}; // tests only: no pauses
const note = createLog(join(OUT, 'log.txt')); const say = flag('quiet') ? () => {} : (s) => { console.log(s); note(s); }; const line = (s) => say('  ' + s); const yes = (b) => (b ? 'yes' : 'no');
/** The reason that is named most often. counts: { reason: how often } */
const mostly = (counts) => { const [top] = Object.entries(counts).sort((a, b) => b[1] - a[1]); return top ? `mostly: ${top[0]}` : ''; };

let unlock = () => {}; let hide = (s) => s; // hide removes the keys, once they are known
// A short wait before the end: Windows prints the last lines late, and Electron cuts a program off that ends while it is still starting.
const end = (code) => { unlock(); setTimeout(() => app.exit(code), 300); };
const stopped = (e) => { const why = 'Stopped by an error: ' + hide(String((e && e.message) || e)).slice(0, 300); console.error(why); note(why); end(1); };
process.on('uncaughtException', stopped);
app.on('window-all-closed', () => {}); // hidden windows come and go; the program ends when the work is done
// When the black window is closed, this program must not go on unseen. It watches the two programs that started it.
const parents = [process.ppid, Number(process.env.SEOMENA_RESEARCH_PARENT)].filter((p) => p > 1); setInterval(() => { if (parents.some((p) => !isAlive(p))) { unlock(); app.exit(1); } }, 4000).unref();

async function main() {
  const unknown = only.filter((s) => ![...STEPS, 'places'].includes(s)); if (unknown.length) { say(`Unknown step: ${unknown.join(', ')}. Steps: ${STEPS.join(', ')}.`); return 2; }
  if (!existsSync(join(appDir, 'settings.json')) && !existsSync(join(appDir, 'keys.bin'))) { say('No settings of SEO MENA Engine on this computer. Install and open the app once, save the keys, then run this again.'); return 1; }
  const settings = createSettings({ dir: appDir, documents: app.getPath('documents'), safeStorage });
  const key = (n) => settings.getKey(n); const refresh = settings.getSecret('gscRefresh'); const clientId = settings.get().gscClientId || ''; const models = settings.get().models || {};
  const names = ['serper', 'psi', 'opr', 'openai', 'gemini', 'perplexity', 'anthropic', 'places']; const secrets = [...names.map(key), key('kg'), key('gsc'), refresh].filter(Boolean);
  const have = Object.fromEntries(names.map((n) => [n, !!key(n)])); have.searchConsole = !!(clientId && refresh);
  const work = createStore(WORK, { secrets }); const out = createStore(OUT, { secrets }); hide = work.clean;
  const plan = JSON.parse(readFileSync(join(here, 'searches.json'), 'utf8')); const aiPlan = JSON.parse(readFileSync(join(here, 'ai-questions.json'), 'utf8'));
  const aiKeys = Object.fromEntries(Object.entries(ENGINE_KEYS).map(([e, n]) => [e, key(n)])); const realFetch = globalThis.fetch;

  // Answers that used up free searches or money are also in research/data. If the private folder was deleted, they are not asked for again.
  const restore = (file, use) => { try { if (out.has(file)) use(); } catch (e) { say(`Note: research/data/${file} could not be read (${work.clean(String(e.message || e)).slice(0, 100)}).`); } };
  restore('serps.json', () => { for (const s of out.readJson('serps.json')) if (!work.has(serpFile(s.n, s.repeat))) work.json(serpFile(s.n, s.repeat), s); });
  restore('serper-usage.json', () => { if (!work.has('serps/usage.json')) work.json('serps/usage.json', out.readJson('serper-usage.json')); });
  restore('ai.jsonl.gz', () => { for (const a of out.readJsonl('ai.jsonl.gz')) if (!work.has(aiFile(a.engine, a.n, a.run))) work.json(aiFile(a.engine, a.n, a.run), a); });

  say(LIST ? `SEO MENA Engine ${ENGINE}: auditing the clinic websites of our own list (no Google positions, no key needed)` : `SEO MENA Engine ${ENGINE}: collecting real data (${plan.searches.length} searches, approved ${plan.approvedOn || 'not yet'})`);
  say(`Saved in the app: Serper ${yes(have.serper)}, PageSpeed ${yes(have.psi)}, Open PageRank ${yes(have.opr)}, Search Console ${yes(have.searchConsole)}, OpenAI ${yes(have.openai)}, Gemini ${yes(have.gemini)}, Perplexity ${yes(have.perplexity)}, Anthropic ${yes(have.anthropic)}, Places ${yes(have.places)}`);
  if (existsSync(join(appDir, 'keys.bin')) && !Object.values(have).some(Boolean)) say('Note: the app has a key file, but no key could be read from it. If you did save keys, tell Claude this line.');
  const missing = [!have.serper && ['Serper', 'the Google results. Nothing else can start without it'], !have.psi && ['PageSpeed', 'the speed of the clinic websites'], !have.opr && ['Open PageRank', 'how strong the ranking websites are'], !have.searchConsole && ['Search Console', 'your real Google clicks and searches']].filter(Boolean);
  if (flag('status')) { say(`Collected so far: ${readSerps(work).length} of ${plan.searches.length} searches, ${work.list('pages').length} pages, ${work.has('audits/index.json') ? work.readJson('audits/index.json').filter((r) => r.ok).length : 0} clinic websites, ${readAi(work).length} AI answers`); return 0; }
  if (flag('plan')) {
    for (const [name, what] of missing) say(`Missing: ${name} (${what}).`);
    const C = aiCost({ plan: aiPlan, keys: aiKeys, models, store: work });
    if (C.calls) {
      say(''); say(`Paid part, optional: the AI visibility test. ${aiPlan.questions.length} questions (research/ai-questions.json), ${aiPlan.runs} times each, with the models the app uses today.`);
      for (const r of C.rows) line(`${r.name}, ${r.model}: ${r.calls} answers, about $${r.low.toFixed(2)} to $${r.high.toFixed(2)}`);
      line(`Together about $${C.low.toFixed(2)} to $${C.high.toFixed(2)} on your own keys (list prices of 23 December 2026; the length of the answers is an estimate). No question is sent that could pass $${C.high.toFixed(2)}.`);
    }
    if (C.noPrice.length) line(`Left out, because the price of the model is not known here: ${C.noPrice.join(', ')}.`);
    work.json('plan.json', { missing: missing.map(([name]) => name), ai: { calls: C.calls, low: C.low, high: C.high } }); return 0;
  }
  const lockFile = join(WORK, 'collect.lock'); unlock = takeLock(lockFile); if (!unlock) { unlock = () => {}; say(`The collector is already running in another window. If you are sure it is not, wait two minutes and start again (${lockFile}).`); return 1; }

  powerSaveBlocker.start('prevent-app-suspension'); // the laptop stays awake until the collector ends
  const report = { startedAt: new Date().toISOString(), engine: ENGINE, electron: process.versions.electron, keysSaved: have, steps: {}, problems: [] };
  const log = []; const steps = [...only, ...(budget > 0 ? ['ai'] : [])]; let count = 0; const unsaved = new Set(); let gaps = 0; let cutOff = false; const online = () => isOnline(realFetch);
  const onOffline = () => line('No internet connection. Waiting until it is back, 10 minutes at most ...');
  const step = async (name, title, run, problemOf = () => '') => {
    if (!steps.includes(name)) return;
    say(''); say(`Step ${++count} of ${steps.length}: ${title}`);
    try {
      if (cutOff) { cutOff = !(await online()); if (cutOff) throw new Error(NO_INTERNET); line('The internet connection is back.'); }
      const r = await run(); report.steps[name] = r; gaps += r.waiting || 0; const p = problemOf(r); if (p) report.problems.push(`${name}: ${p}`);
    } catch (e) { const why = work.clean(String(e.message || e)).slice(0, 300); if (why === NO_INTERNET) cutOff = true; report.steps[name] = { failed: why }; report.problems.push(`${name}: ${why}`); line('Not done: ' + why); }
    saveAll(); // whatever is there is saved after every step
  };
  const newer = (from, to) => work.has(from) && (!out.has(to) || statSync(work.path(from)).mtimeMs > statSync(out.path(to)).mtimeMs);
  // A file that cannot be written now (OneDrive or a virus scanner holds it) is tried again after the next step.
  const put = (name, write) => { try { write(); unsaved.delete(name); } catch (e) { unsaved.add(name); report.lastWriteError = work.clean(String(e.message || e)).slice(0, 200); } };
  function saveAll() {
    const serps = [...readSerps(work), ...readSerps(work, { repeats: true })]; if (serps.length) put('serps.json', () => out.json('serps.json', serps));
    if (newer('serps/usage.json', 'serper-usage.json')) put('serper-usage.json', () => out.json('serper-usage.json', work.readJson('serps/usage.json')));
    for (const f of ['strength.json', 'searchconsole.json', 'sites.json']) if (newer(f, f)) put(f, () => out.json(f, work.readJson(f)));
    const pages = work.list('pages'); if (pages.length && (!out.has('pages.jsonl.gz') || pages.some((p) => newer('pages/' + p, 'pages.jsonl.gz')))) put('pages.jsonl.gz', () => out.jsonl('pages.jsonl.gz', readPages(work)));
    for (const area of ['audits', 'later']) {
      for (const n of work.list(area).filter((d) => work.has(`${area}/${d}/row.json`))) for (const f of ['result.json.gz', 'pagespeed.json.gz', 'answers.jsonl.gz', 'rendered.jsonl.gz']) {
        const from = `${area}/${n}/${f}`; const to = `${area}/${n}.${f}`; if (newer(from, to)) put(to, () => (/jsonl/.test(f) ? out.jsonl(to, work.readJsonl(from)) : out.gz(to, work.readGz(from))));
      }
      if (newer(`${area}/index.json`, `${area}/index.json`)) put(`${area}/index.json`, () => out.json(`${area}/index.json`, work.readJson(`${area}/index.json`)));
    }
    const ai = readAi(work); if (ai.length) put('ai.jsonl.gz', () => out.jsonl('ai.jsonl.gz', ai));
    if (log.length) { work.jsonl(`requests/${report.startedAt.replace(/[:.]/g, '-')}.jsonl.gz`, log); put('requests.jsonl.gz', () => out.jsonl('requests.jsonl.gz', work.list('requests').flatMap((f) => work.readJsonl('requests/' + f)))); } // how every website was visited
    put('summary.json', () => out.json('summary.json', { ...report, unsaved: [...unsaved], savedAt: new Date().toISOString() }));
  }
  const headers = { 'user-agent': UA };

  await step('serps', 'Google top 10 for every search (free Serper searches)', () => collectSerps({ plan, key: key('serper'), fetch: realFetch, store: work, gapMs: fast ? 0 : 500, onLine: line, ...pauses }), (r) => (r.failed.length ? `${r.failed.length} of ${r.asked} searches failed (${r.failed[0].reason})` : ''));

  await step('places', 'Google\'s map results for three searches (free Serper searches)', async () => { const r = await collectPlaces({ key: key('serper'), fetch: realFetch, store: work, onLine: line }); put('places.json', () => out.json('places.json', work.readJson('places.json'))); return r; });

  await step('strength', 'how strong the ranking domains are (Open PageRank, free)', async () => {
    if (!key('opr')) { line('No Open PageRank key in the app: not measured.'); return { measured: false }; }
    const domains = [...new Set(readSerps(work).flatMap((s) => topOf(s).map((o) => hostOf(o.url))))].filter(Boolean).sort();
    const had = work.has('strength.json') ? work.readJson('strength.json').rows : []; const known = new Set(had.map((r) => r.domain)); const rows = [...had]; const todo = domains.filter((d) => !known.has(d));
    for (let i = 0; i < todo.length; i += 100) rows.push(...await openPageRank(todo.slice(i, i + 100), { key: key('opr'), fetch: realFetch }));
    if (todo.length) work.json('strength.json', { source: 'Open PageRank (openpagerank.keywordseverywhere.com)', at: new Date().toISOString(), rows });
    line(`${rows.filter((r) => r.found).length} of ${domains.length} domains have a value`); return { measured: true, domains: domains.length, found: rows.filter((r) => r.found).length };
  });

  await step('searchconsole', 'Search Console, last 90 days (read-only)', async () => {
    const had = work.has('searchconsole.json') ? work.readJson('searchconsole.json') : []; const read = had.filter((r) => r.tables);
    if (read.length && read.every((r) => !r.errors.length)) { line(`Already read on ${read[0].at.slice(0, 10)}`); return { connected: true, range: read[0].range, properties: had.map((r) => ({ siteUrl: r.siteUrl, queries: r.tables ? (r.tables.query || []).length : 0, errors: 0 })) }; }
    const r = await collectSearchConsole({ clientId, clientSecret: key('gsc'), refreshToken: refresh, fetch: realFetch, store: work, onLine: line }); if (!r.connected) line(r.note); return r;
  }, (r) => ((r.properties || []).some((p) => p.errors) ? 'some Search Console tables could not be read' : ''));

  await step('pages', 'opening the pages that rank (about 10 minutes)', async () => {
    const urls = readSerps(work).flatMap((s) => topOf(s).map((o) => o.url)); if (!urls.length) throw new Error('no saved searches yet, so there are no pages to open');
    const polite = createPolite({ fetch: realFetch, gapMs: fast ? 0 : 2000, headers, online, onOffline, ...pauses });
    try { return await collectPages({ urls, polite, store: work, headers: { ...headers, 'accept-language': 'ar,en;q=0.8', accept: 'text/html,application/xhtml+xml' }, onLine: line }); } finally { log.push(...polite.log); }
  }, (r) => (r.noAnswer > 0.15 * r.pages ? `${r.noAnswer} of ${r.pages} pages gave no good answer (${mostly(r.failed)})` : '')); // a few always fail

  /** Where the pages of a host led to, from the step before: a site can have moved to another address. */
  const leads = () => { const m = new Map(); for (const p of readPages(work)) if (p.finalUrl && hostOf(p.finalUrl)) { const h = hostOf(p.url); if (!m.has(h)) m.set(h, new Set()); m.get(h).add(new URL(p.finalUrl).origin); } return m; };
  /** One audit in its own thread. A thread that does not end by itself is ended after half an hour. */
  const inThread = (area, lead) => (site, tries) => new Promise((ok, no) => {
    const w = new Worker(new URL('./lib/audit-worker.mjs', import.meta.url), { execArgv: process.env.SEOMENA_RESEARCH_PRELOAD ? ['-r', process.env.SEOMENA_RESEARCH_PRELOAD] : [], workerData: { site, tries, area, dir: WORK, secrets, psiKey: key('psi'), gapMs: fast ? 0 : 1000, leadsTo: [...(lead.get(hostOf(site.origin)) || [])], fast } });
    const limit = setTimeout(() => { no(new Error('the audit did not end')); w.terminate(); }, 30 * 60000);
    w.on('message', (m) => { if (m.offline) { onOffline(); return; } log.push(...m.log); ok(m.row); w.terminate(); }); w.once('error', no); w.once('exit', () => { clearTimeout(limit); no(new Error('the audit ended without a result')); });
  });
  const crawl = async (area) => {
    if (LIST && !work.has('sites.json')) { const L = JSON.parse(readFileSync(process.env.SEOMENA_RESEARCH_LIST || join(here, 'checks', 'clinics.json'), 'utf8')); work.json('sites.json', { chosenAt: new Date().toISOString(), rule: L.rule, foundOn: L.foundOn, seed: L.seed, ...drawList(L.clinics, L) }); }
    if (!work.has('sites.json')) {
      const serps = readSerps(work); const left = missingSearches(plan, work); // chosen once, from the whole list, so a half-finished first step never decides it
      if (left.length || !serps.length) throw new Error(`only ${serps.length} of ${plan.searches.length} searches are saved, and the clinics are chosen from all of them`);
      const table = siteTable(serps); work.json('sites.json', { chosenAt: new Date().toISOString(), rule: 'best place 1-3 = high, 7-10 = low, spread over the four groups, seed 20261223', ...pickSites(table), table });
    }
    const lead = leads(); const pick = work.readJson('sites.json'); const main = withoutTwins(pick.audit, lead); const sites = area === 'audits' ? main : withoutTwins(pick.holdout, lead, main); line(`${sites.length} clinic websites${key('psi') ? '' : '. No PageSpeed key in the app, so their speed is not measured'}`);
    const r = await collectAudits({ sites, area, store: work, run: inThread(area, lead), onLine: line });
    if (key('psi')) r.speedLater += await collectSpeed({ store: work, area, psiKey: key('psi'), fetch: realFetch, before: report.startedAt, onLine: line, ...pauses }); return r;
  };
  await step('audits', 'auditing clinic websites, slowly (about 45 minutes)', () => crawl('audits'), (r) => {
    if (r.audited < NEEDED) return `only ${r.audited} clinic websites could be audited, ${NEEDED} are needed (${mostly(countOf(r.skipped.map((s) => s.reason))) || 'too few in the results'})`;
    return key('psi') && r.speedMeasured + r.speedLater < 0.5 * r.audited ? `PageSpeed worked on only ${r.speedMeasured + r.speedLater} of ${r.audited} websites` : '';
  });
  // Five clinics for the last phase are recorded now with the same crawl, so no second hour is needed later. Their files go to a
  // folder of their own that nobody looks at and no measurement reads before Phase 4.
  await step('later', 'recording the clinics for the last phase (about 7 minutes)', () => crawl('later'), (r) => (r.audited < Math.min(3, r.sites) ? `only ${r.audited} of ${r.sites} worked` : ''));
  await step('rendered', 'the same pages in a browser, after their scripts have run (about 15 minutes)', () => {
    const polite = createPolite({ fetch: realFetch, headers, online, onOffline, ...pauses }); const browser = createBrowser({ allowed: polite.allowed, ...(fast ? { settleMs: 0 } : {}) }); // the polite fetch only asks robots.txt
    return collectRendered({ areas: ['audits', 'later'], store: work, open: browser.open, check: polite.check, online, onLine: line, ...pauses });
  }, (r) => (r.pages && r.opened < 0.7 * r.pages ? `only ${r.opened} of ${r.pages} pages opened in the browser` : ''));
  await step('ai', `the paid AI visibility test, up to $${budget.toFixed(2)} (about 20 minutes)`, () => collectAi({ plan: aiPlan, keys: aiKeys, models, maxUsd: budget, fetch: realFetch, store: work, onLine: line, ...pauses }), (r) => Object.entries(r.stopped).map(([e, why]) => `${e} stopped: ${why}`).join('; '));

  report.finishedAt = new Date().toISOString(); saveAll(); if (unsaved.size) { report.problems.push(`${unsaved.size} files could not be saved to ${OUT} (${report.lastWriteError})`); saveAll(); }
  const S = report.steps; const did = (n, k) => S[n] && S[n][k] != null; say(''); say('Finished.');
  if (did('serps', 'used')) say(`Free Serper searches used: ${S.serps.used} of 2,500${S.serps.lost ? ` (${S.serps.lost} got no answer)` : ''}.`);
  if (did('pages', 'pages')) say(`Pages read: ${S.pages.read} of ${S.pages.pages} (${S.pages.social} are social network or video pages, which are not opened; ${S.pages.noAnswer} gave no good answer).`);
  if (did('audits', 'sites')) say(`Clinic websites audited: ${S.audits.audited} of ${S.audits.sites}${S.audits.onePage ? ` (${S.audits.onePage} with one page only, to be checked by hand)` : ''}. Speed measured on ${S.audits.speedMeasured}${S.audits.speedLater ? `, on ${S.audits.speedLater} more after a second try` : ''}.`);
  if (did('rendered', 'pages')) say(`Pages opened in the browser: ${S.rendered.opened} of ${S.rendered.pages}.`);
  if (did('ai', 'usd')) say(`AI answers: ${S.ai.saved} of ${S.ai.asked}, about $${S.ai.usd.toFixed(2)}.`);
  const without = missing.map(([name]) => name).filter((n) => n !== 'Serper'); if (without.length && only.length === STEPS.length) say(`Not measured, because the app has no key or sign-in for it: ${without.join(', ')}.`);
  say(report.problems.length ? 'Not everything worked:\n  ' + report.problems.join('\n  ') + '\nRun it again to fill the gaps (it keeps what it has), or tell Claude what it says here.' : `${gaps ? `It worked. ${gaps === 1 ? '1 website or page' : `${gaps} websites or pages`} gave no good answer. ${gaps > 20 ? 'Please start it once more: it keeps what it has and tries only those again.' : 'You can start it once more to try again, but you do not have to.'}` : `${without.length ? 'Everything else' : 'Everything'} worked.`} Go back to Claude and write: done`);
  return report.problems.length ? 1 : 0;
}

app.whenReady().then(() => {
  // Linux test runs have no keyring: use Chromium's built-in key, like the app's own tests. Windows uses its own user encryption.
  if (process.platform === 'linux' && process.env.SEOMENA_TEST_KEYSTORE === 'basic' && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  return main();
}).then((code) => end(code || 0), stopped);

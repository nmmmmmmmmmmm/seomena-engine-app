// The data collector of the accuracy project (research/), against a made-up internet (test/helpers/research-web.cjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DOMParser } from 'linkedom';
import W from '../helpers/research-web.cjs';
import { createStore, readBody } from '../../research/lib/store.mjs';
import { siteOf } from '../../research/lib/host.mjs';
import { createPolite, readRules, plainPath } from '../../research/lib/polite.mjs';
import { collectSerps, collectPlaces, missingSearches, readSerps, topOf, PLACES_URL } from '../../research/lib/serps.mjs';
import { collectPages, readPages } from '../../research/lib/pages.mjs';
import { siteTable, pickSites, kindOfSite, drawList } from '../../research/lib/sites.mjs';
import { auditSite, collectAudits, collectSpeed, withoutTwins, recordingOf, CRAWL } from '../../research/lib/audits.mjs';
import { replayAudit } from '../../research/lib/replay.mjs';
import { pagesToOpen, collectRendered } from '../../research/lib/rendered.mjs';
import { takeLock, lockedBy } from '../../research/lib/lock.mjs';
import { privateTokens, findPrivate, readPrivate } from '../../research/privacy.mjs';
import { collectSearchConsole } from '../../research/lib/searchconsole.mjs';
import { serperRaw } from '../../app/backend/content.mjs';
import { runAudit, robotsAllowed } from '../../engine/src/engine.js';

const KEY = 'SERPER-secret-key-1234567890'; const PSI = 'PSI-secret-key-0987654321';
const tmp = () => mkdtempSync(join(tmpdir(), 'seomena-research-'));
const quiet = { sleep: async () => {} }; const text = (t, type = 'text/html', status = 200, more = {}) => new Response(t, { status, headers: { 'content-type': type, ...more } });
const plan = JSON.parse(readFileSync(new URL('../../research/searches.json', import.meta.url), 'utf8'));
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const textOf = (f) => { const b = readFileSync(f); return f.endsWith('.gz') ? gunzipSync(b).toString('utf8') : b.toString('utf8'); };
const noKeys = (dir, ...keys) => { for (const f of walk(dir)) { const t = textOf(f); for (const k of keys) assert.ok(!t.includes(k), `a key is in ${f}`); } };
const isClosed = (e) => e.name === 'AbortError' && e.closedByRobots === true;

test('the search list: 40 searches, 28 Arabic and 12 English, 12 held out, approved', () => {
  assert.equal(plan.searches.length, 40); assert.equal(plan.status, 'approved');
  assert.equal(plan.searches.filter((s) => s.lang === 'ar').length, 28);
  assert.equal(plan.searches.filter((s) => s.set === 'test').length, 12);
  assert.equal(new Set(plan.searches.map((s) => s.q)).size, 40);
  for (const s of plan.searches) assert.equal(/[\u0600-\u06FF]/.test(s.q) ? 'ar' : 'en', s.lang);
  assert.equal(plan.repeatWithLocation.length, 5);
});

test('store: a key never reaches a file, also not URL-encoded', () => {
  const S = createStore(tmp(), { secrets: ['abc+key/123', ''] });
  S.json('a.json', { note: 'x abc+key/123 y', url: 'https://x/?key=abc%2Bkey%2F123' }); S.gz('b.gz', { v: 'abc+key/123' }); S.jsonl('c.gz', [{ v: 1 }, { v: 'abc+key/123' }]);
  assert.deepEqual(S.readJson('a.json'), { note: 'x [key] y', url: 'https://x/?key=[key]' });
  assert.deepEqual(S.readGz('b.gz'), { v: '[key]' }); assert.deepEqual(S.readJsonl('c.gz'), [{ v: 1 }, { v: '[key]' }]);
  assert.ok(S.scrubbed >= 4);
});

test('a page in an old Arabic encoding is kept as bytes too, so its letters are not lost', async () => {
  const bytes = Buffer.concat([Buffer.from('<p>'), Buffer.from([0xc7, 0xe1, 0xda, 0xed, 0xc7, 0xcf, 0xc9]), Buffer.from('</p>')]); // العيادة in windows-1256
  const old = await readBody(new Response(bytes), 1000); assert.ok(old.text.includes('\uFFFD')); assert.equal(new TextDecoder('windows-1256').decode(Buffer.from(old.base64, 'base64')), '<p>العيادة</p>');
  assert.deepEqual(await readBody(new Response('<p>العيادة</p>'), 1000), { text: '<p>العيادة</p>' }); assert.deepEqual(await readBody(new Response('abcdef'), 3), { text: 'abc', cut: true });
});

test('websites: subdomains belong together, customers of a website service do not', () => {
  for (const [h, s] of [['ar.clinic.com', 'clinic.com'], ['www.clinic.com.jo', 'clinic.com.jo'], ['en.clinic.com.jo', 'clinic.com.jo'], ['clinic.jo', 'clinic.jo'], ['a.wixsite.com', 'a.wixsite.com'], ['b.a.wixsite.com', 'a.wixsite.com'], ['moh.gov.jo', 'moh.gov.jo'], ['10.0.0.1', '10.0.0.1']]) assert.equal(siteOf(h), s, h);
});

test('polite fetch: robots.txt is read first and a closed address is never requested', async () => {
  const w = W.makeResearchWeb(); const P = createPolite({ fetch: w.fetch, gapMs: 0 });
  assert.equal((await P.fetch('https://clinic01.example/services/')).status, 200);
  assert.equal(new URL(w.requests[0].url).pathname, '/robots.txt');
  await assert.rejects(P.fetch('https://clinic01.example' + w.PRIVATE), isClosed);
  await assert.rejects(P.fetch('https://clinic05.example/'), (e) => isClosed(e) && e.refused === undefined); // Disallow: /
  await assert.rejects(P.fetch('https://clinic06.example/'), (e) => isClosed(e) && e.refused === 503); // robots.txt answers 503: leave the site alone
  assert.deepEqual(w.requests.filter((r) => /private|clinic0[56]\.example\/$/.test(r.url)), []);
  assert.equal(w.requests.filter((r) => r.url.endsWith('robots.txt')).length, 3, 'robots.txt once per site');
  assert.equal(P.log.filter((l) => l.by === 'closed').length, 3);
});

test('polite fetch: a redirect is followed by hand, and robots.txt of the next address counts too', async () => {
  const seen = []; const move = (to) => new Response('', { status: 301, headers: { location: to } });
  const f = async (u) => { seen.push(u); const x = new URL(u); if (x.pathname === '/robots.txt') return text(x.host === 'b.example' ? 'User-agent: *\nDisallow: /secret\n' : 'User-agent: *\nDisallow:\n', 'text/plain');
    return { 'https://a.example/1': () => move('https://b.example/open'), 'https://a.example/2': () => move('https://b.example/secret'), 'https://a.example/3': () => move('/3'), 'https://a.example/4': () => move('https://www.a.example/5') }[u]?.() || text('<p>ok</p>'); };
  const got = []; const P = createPolite({ fetch: f, gapMs: 0, onAnswer: (ask, res, error) => got.push([ask.url, res ? res.status : error.message.slice(0, 12)]) });
  const r = await P.fetch('https://a.example/1'); assert.equal(r.redirected, true); assert.equal(await r.text(), '<p>ok</p>'); assert.ok(seen.indexOf('https://b.example/robots.txt') < seen.indexOf('https://b.example/open'));
  await assert.rejects(P.fetch('https://a.example/2'), isClosed); assert.ok(!seen.includes('https://b.example/secret'));
  await assert.rejects(P.fetch('https://a.example/3'), /too many redirects/); assert.equal((await P.fetch('https://a.example/4')).status, 200);
  const m = await P.fetch('https://a.example/1', { redirect: 'manual' }); assert.equal(m.status, 301); assert.equal(m.headers.get('location'), 'https://b.example/open');
  assert.deepEqual(got.map((g) => g[1]), [200, 'closed by ro', 'too many red', 200, 301], 'one record for each request of the engine');
});

test('robots.txt: every spelling of an Arabic path, rules sent as a web page, and Crawl-delay', () => {
  const closes = (rule, path) => !robotsAllowed(readRules(`User-agent: *\nDisallow: ${rule}\n`).rules, plainPath(path));
  for (const rule of ['/عروض/', '/%D8%B9%D8%B1%D9%88%D8%B6/', '/%d8%b9%d8%b1%d9%88%d8%b6/']) for (const path of ['/عروض/1', '/%D8%B9%D8%B1%D9%88%D8%B6/1', '/%d8%b9%d8%b1%d9%88%d8%b6/1']) assert.ok(closes(rule, path), `${rule} ${path}`);
  assert.ok(closes('/a%7Eb', '/a~b')); assert.ok(!closes('/a%2Fb', '/a/b')); assert.ok(closes('/*.pdf$', '/x.pdf')); assert.ok(!closes('/عروض/', '/خدمات/'));
  assert.equal(readRules('<!doctype html><p>Disallow: /</p>').rules.length, 0); assert.equal(readRules('<!-- cache -->\nUser-agent: *\nDisallow: /').rules.length, 1); assert.equal(readRules('<pre>User-agent: *\nDisallow: /</pre>').rules.length, 1); assert.equal(readRules('User-agent: *\rDisallow: /').rules.length, 1, 'old Mac line ends'); assert.equal(readRules('\uFEFFUser-agent: *\nDisallow: /').rules.length, 1);
  assert.equal(readRules('User-agent: *\nCrawl-delay: 5\nDisallow: /x\n').delay, 5000); assert.equal(readRules('User-agent: *\nCrawl-delay: 600').delay, 10000); assert.equal(readRules('User-agent: bingbot\nCrawl-delay: 5\n\nUser-agent: *\nDisallow:').delay, 0); assert.equal(readRules('User-agent: *\nCrawl-delay: 5\n\nUser-agent: SEOMENAEngine\nCrawl-delay: 2').delay, 2000);
});

test('polite fetch: robots.txt without an answer leaves the site alone; rules labelled as HTML are followed', async () => {
  const seen = []; const f = async (u) => { seen.push(u); const h = new URL(u).host; if (!u.endsWith('/robots.txt')) return text('ok'); if (h === 'dead.example') throw new TypeError('fetch failed'); return text(h === 'odd.example' ? 'User-agent: *\nDisallow: /' : '<!doctype html><p>Disallow: /</p>'); };
  const P = createPolite({ fetch: f, gapMs: 0 }); await assert.rejects(P.fetch('https://dead.example/'), (e) => isClosed(e) && e.refused === 0); await assert.rejects(P.fetch('https://odd.example/'), isClosed); assert.equal((await P.fetch('https://page.example/')).status, 200);
  assert.deepEqual(seen.filter((u) => !u.endsWith('/robots.txt')), ['https://page.example/']); assert.equal(seen.filter((u) => u.includes('dead')).length, 2, 'asked twice before giving up');
});

test('polite fetch: one request at a time per site, a pause between them, none for our own services', async () => {
  let clock = 0; const slept = []; let open = 0; let most = 0;
  const f = async (u) => { open++; most = Math.max(most, open); clock += 50; await null; await null; open--; return text(u.endsWith('robots.txt') ? 'User-agent: *\nDisallow:\n' : 'ok', 'text/plain'); };
  const own = []; const P = createPolite({ fetch: f, gapMs: 1000, now: () => clock, sleep: async (ms) => { slept.push(ms); clock += ms; }, onAnswer: (a) => own.push(a.own) });
  await P.robots('https://one.example'); await P.robots('https://ar.one.example'); slept.length = 0;
  await Promise.all(['https://one.example/a', 'https://ar.one.example/b', 'https://www.one.example/c'].map((u) => P.fetch(u, { method: 'HEAD' })));
  assert.equal(most, 1, 'www, ar and the bare name are one site'); assert.ok(slept.every((ms) => ms === 950)); assert.ok(own[0] >= 950, 'our own waiting is written down');
  clock += 1500; slept.length = 0; await P.fetch('https://one.example/d'); // the audit crawl waits 1.5 s by itself
  assert.deepEqual(slept, [], 'no waiting is added to a page the crawl already paced'); assert.equal(own.at(-1), 0);
  await P.fetch('https://google.serper.dev/search'); await P.fetch('https://www.googleapis.com/x'); assert.deepEqual(slept, []);
});

test('polite fetch: a site that says "too many requests" gets a longer pause and is left alone after the third time', async () => {
  let clock = 0; const slept = []; let n = 0; let told = 0; const f = async (u) => (u.endsWith('robots.txt') ? text('', 'text/plain') : (n++, text('slow down', 'text/html', 429, { 'retry-after': '20' })));
  const P = createPolite({ fetch: f, gapMs: 0, now: () => clock, sleep: async (ms) => { slept.push(ms); clock += ms; }, onShut: () => { told++; } });
  for (let i = 0; i < 3; i++) assert.equal((await P.fetch(`https://busy.example/${i}`)).status, 429);
  assert.deepEqual(slept, [20000, 20000]); for (let i = 0; i < 5; i++) await assert.rejects(P.fetch(`https://busy.example/x${i}`), (e) => isClosed(e) && e.refused === 429); assert.equal(n, 3); assert.equal(told, 1);
});

test('polite fetch: when our own connection was down, it waits and asks again; a dead website is believed', async () => {
  let down = false; let checks = 0; const f = async (u) => { if (u.endsWith('robots.txt')) return text('', 'text/plain'); if (down || /broken/.test(u)) throw new TypeError('fetch failed'); return text('ok'); };
  const P = createPolite({ fetch: f, gapMs: 0, online: async () => { checks++; if (checks >= 4) down = false; return !down; }, ...quiet });
  await P.fetch('https://a.example/1'); down = true; assert.equal((await P.fetch('https://a.example/2')).status, 200); assert.equal(P.state.outages, 1); assert.equal(checks, 4);
  await assert.rejects(P.fetch('https://a.example/broken'), /fetch failed/); assert.equal(P.state.outages, 1);
});

test('polite fetch: a website that answers proves the connection, also when the check addresses are blocked', async () => {
  let waited = 0; const f = async (u) => { if (u.endsWith('robots.txt')) return text('', 'text/plain'); if (/dead/.test(u)) throw new TypeError('fetch failed'); return text('ok'); };
  const P = createPolite({ fetch: f, gapMs: 0, online: async () => false, sleep: async (ms) => { waited += ms; if (waited === 5000) await P.fetch('https://b.example/'); } });
  await assert.rejects(P.fetch('https://a.example/dead'), /fetch failed/); assert.ok(waited < 20000, String(waited)); assert.equal(P.state.dead, false);
});

test('polite fetch: a key that Google repeats in an error text never reaches the engine', async () => {
  const P = createPolite({ fetch: async () => text(JSON.stringify({ error: { message: `Consumer 'api_key:${PSI}' has been suspended.` } }), 'application/json', 403), mask: (s) => s.split(PSI).join('[key]') });
  const j = await (await P.fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?key=' + PSI)).json(); assert.equal(j.error.message, "Consumer 'api_key:[key]' has been suspended.");
});

test('searches: the same request as the app, 45 in all, resumable, with a hard ceiling', async () => {
  const w = W.makeResearchWeb({ serperKey: KEY }); const dir = tmp(); const S = createStore(dir, { secrets: [KEY] });
  await serperRaw({ q: plan.searches[0].q, key: KEY, fetch: w.fetch }); const appBody = w.requests.pop().body;
  const r = await collectSerps({ plan, key: KEY, fetch: w.fetch, store: S, gapMs: 0, ...quiet });
  assert.deepEqual(w.requests[0].body, appBody, 'the request is the one the app sends');
  assert.equal(r.used, 45); assert.equal(r.credits, 45); assert.equal(r.saved, 45); assert.deepEqual(r.failed, []);
  assert.equal(readSerps(S).length, 40); const again = readSerps(S, { repeats: true }); assert.equal(again.length, 5);
  assert.equal(again[0].params.location, 'Amman, Jordan', 'a place name Serper refuses is replaced by the next one');
  assert.equal(topOf(readSerps(S)[0]).length, 10); assert.ok(readSerps(S)[0].at && readSerps(S)[0].source.includes('serper'));
  const before = w.requests.length; const second = await collectSerps({ plan, key: KEY, fetch: w.fetch, store: S, gapMs: 0, ...quiet });
  assert.equal(w.requests.length, before, 'a second run asks nothing'); assert.equal(second.used, 45);
  // Even if saved answers disappear, the limit is never passed.
  const S2 = createStore(tmp()); S2.json('serps/usage.json', { answered: 45, lost: 0, credits: 45 }); const n = w.requests.length;
  await assert.rejects(collectSerps({ plan, key: KEY, fetch: w.fetch, store: S2, gapMs: 0, ...quiet }), /is the limit/); assert.equal(w.requests.length - n, 5);
  noKeys(dir, KEY);
});

test('before a push: the websites of clinics, the names of their pages and their numbers are found in what would be published', () => {
  const tokens = privateTokens({ clinics: ['https://www.clinic-one.example', 'ar.clinic-two.example/', 'https://www.tebcan.com', 'https://jordan.vezeeta.com'], links: ['https://www.facebook.com/p/Some-Clinic-61500000000000/?locale=ar_AR', 'https://www.facebook.com/SomeClinic.JO/posts/1', 'https://www.instagram.com/someclinic/reel/Cx1/',
    'https://www.nathealth.net/ar/Details?PARENT_HCP_ID=10001&HCP_ID=10001&city=Amman', 'https://jordan.vezeeta.com/ar/dr/x', 'https://third-clinic.example/ar/prices', 'https://www.facebook.com/groups/', 'https://www.reddit.com/r/jordan/comments/abc123/best_dentist/', 'https://medicine.ju.edu.jo/x', 'not an address'] });
  assert.deepEqual([...tokens.keys()].sort(), ['10001', '61500000000000', 'clinic-one.example', 'clinic-two.example', 'some-clinic-61500000000000', 'someclinic', 'someclinic.jo', 'third-clinic.example'].sort(), 'facebook.com, a directory (also one that a first guess took for a clinic), a talk in a forum and a university name nobody');
  const diff = "+const id = 'profile.php?id=61500000000000'; // from https://Clinic-One.example/ar\n+natheal(10001), natheal(110001), 2026-12-25, myclinic-one.example\n+https://www.facebook.com/SomeClinic.JO";
  assert.deepEqual(findPrivate(diff, tokens).map((f) => [f.token, f.times]).sort(), [['10001', 1], ['61500000000000', 1], ['clinic-one.example', 1], ['someclinic', 1], ['someclinic.jo', 1]], 'a longer number and a longer name are something else');
  assert.deepEqual(findPrivate('const clinic = "https://clinic.example"; // facebook.com/ClinicName, 0790000000', tokens), []); assert.deepEqual(readPrivate(tmp()), { clinics: [], links: [] });
  const dir = tmp(); writeFileSync(join(dir, 'sites.json'), JSON.stringify({ audit: [{ origin: 'https://a.example' }], holdout: [{ origin: 'https://b.example' }] })); writeFileSync(join(dir, 'serps.json'), JSON.stringify([{ answer: { organic: [{ link: 'https://c.example/x' }] } }]));
  assert.deepEqual(readPrivate(dir), { clinics: ['https://a.example', 'https://b.example'], links: ['https://c.example/x'] });
});

test('the map results: three searches at the list of places, counted with the others, never past 50 in all, and not asked twice', async () => {
  const asked = []; const answer = (credits) => async (url, o) => { asked.push([url, JSON.parse(o.body), o.headers['x-api-key']]); return new Response(JSON.stringify({ places: [{ title: 'A' }, { title: 'B' }], credits }), { status: 200 }); };
  const S = createStore(tmp(), { secrets: [KEY] }); S.json('serps/usage.json', { answered: 45, lost: 0, credits: 45 }); const said = [];
  const r = await collectPlaces({ key: KEY, fetch: answer(1), store: S, onLine: (l) => said.push(l) }); assert.deepEqual([r.saved, r.credits, r.usedInAll], [3, 3, 48]); assert.equal(asked.length, 3); assert.ok(asked.every(([url, body, key]) => url === PLACES_URL && body.gl === 'jo' && key === KEY)); assert.equal(asked.filter(([, b]) => b.location).length, 2);
  await collectPlaces({ key: KEY, fetch: answer(1), store: S }); assert.equal(asked.length, 3, 'a second run asks nothing'); noKeys(S.path(), KEY);
  // A dearer kind of search: after the first answer it is known, and the run stops before the limit is passed.
  const D = createStore(tmp(), { secrets: [KEY] }); D.json('serps/usage.json', { answered: 45, lost: 0, credits: 45 }); const lines = []; const d = await collectPlaces({ key: KEY, fetch: answer(3), store: D, onLine: (l) => lines.push(l) });
  assert.deepEqual([d.saved, d.usedInAll], [1, 48]); assert.match(lines.at(-1), /Stopped before search 2 of 3: 48 free searches are used, one more here costs 3, and 50 is the limit/);
  const full = createStore(tmp(), { secrets: [KEY] }); full.json('serps/usage.json', { answered: 48, lost: 2, credits: 48 }); const n = asked.length; assert.equal((await collectPlaces({ key: KEY, fetch: answer(1), store: full })).saved, 0); assert.equal(asked.length, n, 'lost searches count too');
  await assert.rejects(collectPlaces({ key: '', fetch: answer(1), store: S }), /No Serper key/);
});

test('searches: a search that was sent counts, also when no answer came, the file could not be saved or the program was killed', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); let calls = 0; const small = { ...plan, searches: plan.searches.slice(0, 3), repeatWithLocation: [] };
  const lose = (n, error) => async (u, i) => { calls++; if (calls <= n) throw error; return w.fetch(u, i); };
  const r = await collectSerps({ plan: small, key: KEY, fetch: lose(2, new TypeError('fetch failed', { cause: { code: 'UND_ERR_SOCKET' } })), store: S, gapMs: 0, ...quiet });
  assert.equal(r.saved, 3); assert.equal(r.lost, 2); assert.equal(r.used, 5);
  const K = createStore(tmp()); K.json('serps/usage.json', { answered: 0, lost: 0, credits: 0, open: 'serps/01.json' }); assert.equal((await collectSerps({ plan: small, key: KEY, fetch: w.fetch, store: K, gapMs: 0, ...quiet })).lost, 1, 'killed after sending');
  const F = createStore(tmp()); const full = { ...F, json: (rel, v) => { if (/\/01\.json/.test(rel)) throw new Error('disk is full'); return F.json(rel, v); } }; await assert.rejects(collectSerps({ plan: small, key: KEY, fetch: w.fetch, store: full, gapMs: 0, ...quiet }), /disk is full/); assert.equal(F.readJson('serps/usage.json').answered, 1);
  const E = createStore(tmp()); const odd = await collectSerps({ plan: small, key: KEY, fetch: async () => new Response('{"searchParameters":{},"credits":1}'), store: E, gapMs: 0, ...quiet }); assert.equal(odd.used, 3); assert.deepEqual(topOf(readSerps(E)[0]), [], 'an answer without results is saved once and not asked again');
});

test('searches: one that fails in two runs no longer holds up the rest', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); const small = { ...plan, searches: plan.searches.slice(0, 3), repeatWithLocation: [] }; const f = async (u, i) => (JSON.parse(i.body).q === small.searches[1].q ? text('{"message":"bad query"}', 'application/json', 400) : w.fetch(u, i));
  assert.deepEqual(missingSearches(small, S), [1, 2, 3]); const go = () => collectSerps({ plan: small, key: KEY, fetch: f, store: S, gapMs: 0, ...quiet }); await go(); assert.deepEqual(missingSearches(small, S), [2]); await go(); assert.deepEqual(missingSearches(small, S), []);
});

test('searches: without internet it stops after three tries and counts nothing', async () => {
  let calls = 0; const S = createStore(tmp()); await assert.rejects(collectSerps({ plan, key: KEY, fetch: async () => { calls++; throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } }); }, store: S, gapMs: 0, ...quiet }), /No internet/);
  assert.equal(calls, 3); assert.equal(S.readJson('serps/usage.json').lost, 0);
});

test('searches: stops at once, without showing the key, when Serper refuses it; needs an approved list and a key', async () => {
  const w = W.makeResearchWeb({ refuseSerper: true }); const S = createStore(tmp(), { secrets: [KEY] });
  await assert.rejects(collectSerps({ plan, key: KEY, fetch: w.fetch, store: S, gapMs: 0, ...quiet }), (e) => /refused the key/.test(e.message) && !e.message.includes(KEY));
  assert.equal(w.requests.length, 1);
  await assert.rejects(collectSerps({ plan: { ...plan, status: 'proposed' }, key: KEY, fetch: w.fetch, store: S }), /not approved/);
  await assert.rejects(collectSerps({ plan, key: '', fetch: w.fetch, store: S }), /No Serper key/);
  assert.equal(w.requests.length, 1);
});

test('pages: each one opened once; social networks and closed pages are listed, not opened; no answer is tried three times in all', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); const go = () => collectPages({ urls, polite: createPolite({ fetch: w.fetch, gapMs: 0, ...quiet }), store: S, headers: {} });
  const urls = ['https://clinic01.example/', 'https://clinic01.example/', 'https://clinic01.example/gone/', 'https://clinic05.example/', 'https://www.facebook.com/x/posts/1', 'https://nowhere.example/', 'https://clinic02.example/guide/'];
  const r = await go(); assert.equal(r.pages, 6); assert.equal(r.read, 2); assert.equal(r.social, 1); assert.equal(r.noAnswer, 1);
  assert.deepEqual(Object.keys(r.notRead).sort(), ['HTTP 404', 'closed by robots.txt', 'social network or video site: not opened', 'the website does not answer']);
  assert.equal(w.requests.filter((x) => x.url === 'https://clinic01.example/').length, 1); assert.equal(w.requests.some((x) => x.url.includes('facebook')), false);
  const home = readPages(S).find((p) => p.url === 'https://clinic01.example/'); assert.equal(home.html, w.sites['clinic01.example']['/'].body); assert.ok(home.at && home.headers['content-type']);
  const n = w.requests.length; await go(); assert.deepEqual([...new Set(w.requests.slice(n).map((x) => new URL(x.url).host))], ['nowhere.example']); const m = w.requests.length; await go(); assert.equal(w.requests.length, m);
});

test('clinics to audit: high and low places, all four groups, repeatable, five set aside, one per website', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); await collectSerps({ plan, key: KEY, fetch: w.fetch, store: S, gapMs: 0, ...quiet });
  const table = siteTable(readSerps(S)); const kind = (s) => table.find((x) => x.site === s).kind;
  assert.equal(kind('vezeeta.com'), 'directory'); assert.equal(kind('tebcan.com'), 'directory'); assert.equal(kind('big-hospital.example'), 'hospital'); assert.equal(kind('facebook.com'), 'social');
  assert.equal(kindOfSite({ host: 'moh.gov.jo', places: [], groups: ['dental'] }).kind, 'institution');
  assert.equal(kindOfSite({ host: 'all-doctors.example', places: [{ title: 'x' }], groups: ['dental', 'derm', 'other'] }).kind, 'portal');
  const a = pickSites(table); assert.deepEqual(a, pickSites(table)); assert.ok(a.audit.every((s) => /^clinic\d\d\.example$/.test(s.host))); assert.ok(a.audit.length >= 30 && a.holdout.length === 5);
  assert.ok(a.audit.filter((s) => s.level === 'high').every((s) => s.best <= 3)); assert.ok(a.audit.filter((s) => s.level === 'low').every((s) => s.best >= 7)); assert.ok(a.audit.filter((s) => s.level === 'low').length >= 10);
  assert.equal(new Set(a.audit.map((s) => s.groups[0])).size, 4); assert.ok(a.holdout.every((h) => !a.audit.some((s) => s.site === h.site)), 'a clinic set aside is not audited');
  const serp = (n, urls) => ({ n, q: 'q', group: 'dental', answer: { organic: urls.map((link, i) => ({ link, title: 't', position: i + 1 })) } });
  const t = siteTable([serp(1, ['https://x.com.jo/', 'https://ar.x.com.jo/a']), serp(2, ['https://y.example/', 'https://www.x.com.jo/b'])]); assert.equal(t.length, 2); assert.equal(t.find((x) => x.site === 'x.com.jo').places.length, 3);
  const sites = [{ origin: 'https://old.example' }, { origin: 'https://new.example' }, { origin: 'https://z.example' }]; const lead = new Map([['old.example', new Set(['https://www.new.example'])]]); assert.deepEqual(withoutTwins(sites, lead).map((s) => s.origin), ['https://old.example', 'https://z.example']); assert.deepEqual(withoutTwins(sites.slice(1), lead, sites.slice(0, 1)).map((s) => s.origin), ['https://z.example'], 'also across the two lists');
});

test('sites from our own list: drawn with a seed, all four groups, a few set aside, no place claimed', () => {
  const clinics = Array.from({ length: 51 }, (_, i) => ({ origin: `https://${i % 3 ? '' : 'www.'}c${i}.test/ar/`, group: ['dental', 'physio', 'derm', 'other'][i < 13 ? 0 : i < 19 ? 1 : i < 30 ? 2 : 3] }));
  const a = drawList(clinics, { seed: 7 }); assert.deepEqual(a, drawList(clinics, { seed: 7 })); assert.notDeepEqual(a.audit, drawList(clinics, { seed: 8 }).audit); assert.equal(a.audit.length, 34); assert.equal(a.holdout.length, 5);
  assert.equal(new Set([...a.audit, ...a.holdout].map((s) => s.host)).size, 39); assert.ok(a.audit.every((s) => s.best === null && s.level === 'place not known' && s.origin.endsWith('.test') && !s.host.startsWith('www.')));
  const n = (g) => a.audit.filter((s) => s.groups[0] === g).length; assert.ok(n('dental') >= 8 && n('derm') >= 8 && n('other') >= 8 && n('physio') >= 3); assert.equal(drawList(clinics.slice(0, 6)).holdout.length, 1);
});

const plain = ({ startedAt, durationSec, ...r }) => JSON.parse(JSON.stringify(r)); const site = (o, more = {}) => ({ origin: o, level: 'high', best: 2, groups: ['dental'], ...more });
const slowly = { crawl: { ...CRAWL, delay: 0 }, gapMs: 0, psiKey: PSI, ...quiet };
const audit = (S, f, sites, more = {}) => collectAudits({ sites, store: S, atOnce: 1, area: more.area || 'audits', run: (s, tries) => auditSite(s, { fetch: f, store: S, tries, ...slowly, ...more }) });

test('audits: the collector does not change what the engine finds, keeps the pages it read and follows robots.txt', async () => {
  const w = W.makeResearchWeb(); const dir = tmp(); const S = createStore(dir, { secrets: [PSI] }); const real = globalThis.fetch;
  const r = await audit(S, w.fetch, [2, 5, 6, 7].map((i) => site('https://' + w.clinicHost(i)))); assert.equal(globalThis.fetch, real);
  assert.equal(r.audited, 2); assert.deepEqual(r.skipped.map((x) => x.reason), ['closed by robots.txt', 'robots.txt answered HTTP 503: left alone']);
  assert.equal(w.requests.some((x) => x.url.includes('/private/')), false, 'the link check does not open a closed page either');
  globalThis.fetch = w.fetch; let direct; // the same site audited directly, the way the app does it
  try { direct = await runAudit({ url: 'https://clinic02.example/', maxPages: 40, psi: true, psiKey: PSI, delay: 0 }, { runtime: 'node', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), headers: {} }); } finally { globalThis.fetch = real; }
  const mine = S.readGz('audits/clinic02.example/result.json.gz');
  assert.deepEqual(mine.issues.map((i) => [i.id, i.count]), direct.issues.map((i) => [i.id, i.count])); assert.deepEqual(mine.scores, direct.scores);
  assert.ok(mine.issues.some((i) => i.id === 'broken_links' && i.count === 1), 'the closed page is not counted as broken');
  const answers = S.readJsonl('audits/clinic02.example/answers.jsonl.gz');
  assert.equal(answers.find((p) => p.url === 'https://clinic02.example/guide/').text, w.sites['clinic02.example']['/guide/'].body); assert.ok(answers.some((p) => p.url.endsWith('/robots.txt')) && answers.some((p) => p.redirect === 'manual' && p.headers.location)); assert.equal(answers.some((p) => p.closed), false, 'since engine 2.2 the link check follows robots.txt by itself, so the collector has nothing to hold back');
  const [psi] = S.readGz('audits/clinic02.example/pagespeed.json.gz'); assert.equal(psi.lighthouse.categories.performance, 0.62); assert.equal(psi.loadingExperience.metrics.LARGEST_CONTENTFUL_PAINT_MS.percentile, 3100); assert.match(psi.lighthouse.screenshot, /^data:image/); assert.ok(!JSON.stringify(psi).includes('xxxx'), 'without the long tables');
  assert.ok(S.readJsonl('audits/clinic07.example/answers.jsonl.gz').some((p) => p.url === 'https://clinic07-new.example/guide/'), 'a site that moved to another domain');
  assert.equal(walk(dir).filter((f) => /report\.html$|mini\.html$/.test(f)).length, 0); noKeys(dir, PSI);
});

test('audits: the recording plays the audit again with exactly the same result', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); let n = 0; const f = (u, i) => (/runPagespeed/.test(u) && /clinic01/.test(u) && ++n < 3 ? Promise.resolve(text(JSON.stringify({ error: { code: 500, message: 'Lighthouse returned error: NO_FCP' } }), 'application/json', 500)) : w.fetch(u, i));
  await audit(S, f, [1, 7].map((i) => site('https://' + w.clinicHost(i))), { area: 'later' }); const now = Date.now; const real = globalThis.fetch;
  const timeless = (R) => JSON.parse(JSON.stringify(R, (k, v) => (k === 'ms' || k === 'avgMs' || k === 'startedAt' ? null : v))); // a millisecond more or less on a busy computer is no other result
  const same = async (S, area, row) => { const { result, missing } = await replayAudit(recordingOf(S, (f) => `${area}/${row.host}/${f}`, row)); const first = S.readGz(`${area}/${row.host}/result.json.gz`); assert.deepEqual(timeless(result), timeless(first), row.host); assert.ok(Math.abs(Date.parse(result.startedAt) - Date.parse(first.startedAt)) < 1000, 'the same moment'); assert.deepEqual(missing, []); };
  for (const row of S.readJson('later/index.json')) await same(S, 'later', row);
  // Difficult ones: robots.txt without a content type, a page that leads to a closed one, a strange status, no PageSpeed key, PageSpeed answering with a web page.
  const D = createStore(tmp()); const bare = (body) => { const r = new Response(Buffer.from(body)); return r; };
  const odd = async (u, i) => { const p = new URL(u); if (/clinic02/.test(p.host) && p.pathname === '/robots.txt') return bare('User-agent: *\nDisallow: /private/\n'); if (/clinic03/.test(p.host) && p.pathname === '/guide/') return new Response('', { status: 302, headers: { location: w.PRIVATE } });
    if (/clinic04/.test(p.host) && p.pathname === '/gone/') return Object.defineProperty(new Response(null), 'status', { value: 999 }); if (/runPagespeed/.test(u) && /clinic08/.test(u)) return text('<html>502 Bad Gateway</html>', 'text/html', 502); return w.fetch(u, i); };
  await audit(D, odd, [2, 3, 4, 8].map((i) => site('https://' + w.clinicHost(i)))); for (const row of D.readJson('audits/index.json')) { assert.ok(row.ok, row.host); await same(D, 'audits', row); }
  const N = createStore(tmp()); await audit(N, w.fetch, [site('https://' + w.clinicHost(1))], { psiKey: '' }); await collectSpeed({ store: N, psiKey: PSI, fetch: w.fetch, before: '2099', ...quiet }); await same(N, 'audits', N.readJson('audits/index.json')[0]);
  assert.equal(globalThis.fetch, real); assert.equal(Date.now, now);
});

test('audits: slow pages are asked a second time, and the recording plays both answers again', async () => {
  // A clock that moves only when a page is answered: 2.2 seconds the first time, and `second` when the same page is asked once more.
  // The made-up clinic gets two more pages, so that six can be timed (under five the engine says nothing about slow answers).
  const w = W.makeResearchWeb(); const real = globalThis.performance; let clock = 0; let second = 100; let seen = new Map(); const home = w.sites['clinic01.example']['/'].body; const more = (n) => w.sites['clinic01.example']['/contact/'].body.replace(/<title>[^<]*/, `<title>فرع العيادة رقم ${n} في عمان`).replace(/content="[^"]*"><\/head>/, `content="فرع العيادة رقم ${n}: العنوان وساعات العمل وطريقة الوصول إلى العيادة في عمان، مع رقم الهاتف وواتساب للحجز."></head>`);
  const f = async (u, i = {}) => { const p = new URL(u); const mine = p.host === 'clinic01.example' && (i.method || 'GET') === 'GET'; const res = mine && /^\/branch-[12]\/$/.test(p.pathname) ? text(more(p.pathname[8])) : mine && p.pathname === '/' ? text(home.replace('</nav>', ' <a href="/branch-1/">الفرع الأول</a> <a href="/branch-2/">الفرع الثاني</a></nav>')) : await w.fetch(u, i);
    const html = /text\/html/.test(res.headers.get('content-type') || ''); if (html && (i.method || 'GET') === 'GET') { const n = (seen.get(u) || 0) + 1; seen.set(u, n); clock += n === 1 ? 2200 : second; } return res; };
  Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: { now: () => clock } });
  const run = async (ms) => { const S = createStore(tmp()); clock = 0; second = ms; seen = new Map(); await audit(S, f, [site('https://' + w.clinicHost(1))], { psiKey: '' }); const row = S.readJson('audits/index.json')[0]; assert.ok(row.ok, row.reason); return { S, row, first: S.readGz('audits/clinic01.example/result.json.gz'), answers: S.readJsonl('audits/clinic01.example/answers.jsonl.gz') }; };
  try {
    const cache = await run(100); assert.equal(cache.first.issues.find((x) => x.id === 'slow_server'), undefined, 'quick the second time: not called slow'); assert.deepEqual([cache.first.pages.filter((p) => p.status === 200).length, cache.first.slowAgain.times], [6, [100, 100, 100, 100, 100]], 'five of the six pages were asked once more');
    for (const u of cache.first.slowAgain.urls) assert.deepEqual(cache.answers.filter((a) => a.url === u && a.method === 'GET' && a.redirect === 'follow').map((a) => a.total), [2200, 100], 'both answers are kept, each with its time');
    const slow = await run(2000); const told = slow.first.issues.find((x) => x.id === 'slow_server'); assert.equal(told.variant, 'again'); assert.match(told.en, /2\.2 seconds for the middle one of \d+; \d of them, asked a second time one after the other: 2\.0 seconds/);
    for (const x of [cache, slow]) { const { result, missing } = await replayAudit(recordingOf(x.S, (file) => `audits/${x.row.host}/${file}`, x.row)); assert.deepEqual(missing, []); assert.deepEqual([result.slowAgain, result.issues.map((i) => [i.id, i.count, i.en])], [x.first.slowAgain, x.first.issues.map((i) => [i.id, i.count, i.en])], 'the same result from the recording'); }
    // A recording from before the second look holds each page once: nothing is made up for the second look, and the finding is told the way it was then.
    const rec = recordingOf(slow.S, (file) => `audits/${slow.row.host}/${file}`, slow.row); const once = new Set(); const old = { ...rec, records: rec.records.filter((a) => { const k = `${a.method} ${a.redirect} ${a.url}`; const twice = once.has(k) && slow.first.slowAgain.urls.includes(a.url); once.add(k); return !twice; }) };
    const before = await replayAudit(old); const b = before.result.issues.find((i) => i.id === 'slow_server'); assert.deepEqual([b.variant, before.result.slowAgain.times, before.missing.length], [undefined, [], 5]); assert.match(b.en, /^Pages answer slowly \(2\.2 seconds for the middle one of \d+, measured from our computer\)$/); assert.match(before.missing[0], /the second look at a slow page/);
  } finally { Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: real }); }
});

test('audits: PageSpeed is tried again when it fails; a site without an answer is tried again, a finished one is not', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp(), { secrets: [PSI] }); let psi = 0; let dead = true;
  const f = async (u, i) => { if (/runPagespeed/.test(u) && ++psi < 3) return text(JSON.stringify({ error: { code: 500, message: 'Lighthouse returned error: NO_FCP ' + PSI } }), 'application/json', 500); if (dead && /clinic02/.test(u)) throw new TypeError('fetch failed'); return w.fetch(u, i); };
  const sites = [1, 2].map((i) => site('https://' + w.clinicHost(i))); const a = await audit(S, f, sites); assert.equal(a.audited, 1); assert.match(a.skipped[0].reason, /does not answer/); assert.equal(a.speedMeasured, 0); assert.equal(a.speedLater, 1);
  const row = S.readJson('audits/clinic01.example/row.json'); assert.deepEqual([row.speedTries.map((t) => t.slice(0, 10)), row.speedOwn], [['Lighthouse', 'ok'], 2], 'the engine asked twice by itself, the third try was ours'); assert.match(row.speed, /^failed/); assert.ok(!JSON.stringify(row).includes(PSI));
  assert.equal(S.readGz('audits/clinic01.example/pagespeed.json.gz').at(-1).lighthouse.categories.performance, 0.62, 'the good answer is kept');
  dead = false; const n = w.requests.filter((r) => /clinic01/.test(r.url)).length; const b = await audit(S, f, sites); assert.equal(b.audited, 2); assert.equal(w.requests.filter((r) => /clinic01/.test(r.url)).length, n);
});

test('audits: when the first PageSpeed test brings nothing, the engine asks once more, and the recording plays both answers again', async () => {
  const w = W.makeResearchWeb(); const one = async (first) => { const S = createStore(tmp(), { secrets: [PSI] }); let n = 0; const f = async (u, i) => { if (/runPagespeed/.test(u) && ++n === 1) return first(); return w.fetch(u, i); }; await audit(S, f, [site('https://' + w.clinicHost(1))]); return { S, calls: n, row: S.readJson('audits/clinic01.example/row.json'), R: S.readGz('audits/clinic01.example/result.json.gz') }; };
  const again = await one(() => text('<html>502 Bad Gateway</html>', 'text/html', 502)); assert.deepEqual([again.calls, again.row.speed, again.row.speedTries, again.row.speedOwn, again.R.psi.performance], [2, 'measured', ['ok'], 2, 62]); assert.equal(again.R.issues.some((i) => i.id === 'psi_failed'), false);
  const broke = await one(() => { throw new TypeError('fetch failed'); }); assert.deepEqual([broke.calls, broke.row.speed, broke.R.psi.performance], [2, 'measured', 62], 'a broken connection is asked again too');
  const refused = await one(() => text(JSON.stringify({ error: { code: 429, message: 'Quota exceeded' } }), 'application/json', 429)); assert.equal(refused.row.speedOwn, 1, 'a refusal is not asked again by the engine'); assert.match(refused.R.issues.find((i) => i.id === 'psi_failed').en, /Quota exceeded/);
  for (const x of [again, broke, refused]) { const { result, missing } = await replayAudit(recordingOf(x.S, (file) => `audits/${x.row.host}/${file}`, x.row)); assert.deepEqual(missing, []); assert.deepEqual([result.psi, result.scores, result.issues.map((i) => [i.id, i.en])], [x.R.psi, x.R.scores, x.R.issues.map((i) => [i.id, i.en])]); }
});

test('audits: PageSpeed is asked again on a later run when it never worked, or when the key was saved only then', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp(), { secrets: [PSI] }); let works = false; let calls = 0; const f = async (u, i) => { if (/runPagespeed/.test(u)) { calls++; if (!works) return text('{"error":{"code":500,"message":"no"}}', 'application/json', 500); } return w.fetch(u, i); };
  await audit(S, f, [site('https://' + w.clinicHost(1))]); await audit(S, f, [site('https://' + w.clinicHost(1)), site('https://' + w.clinicHost(2))], { psiKey: '' }); assert.equal(calls, 4, 'two by the engine, two by us'); const old = plain(S.readGz('audits/clinic01.example/result.json.gz')); const real = globalThis.fetch;
  const again = (before) => collectSpeed({ store: S, psiKey: PSI, fetch: f, before, ...quiet }); assert.equal(await again('2020-01-01'), 0); assert.equal(calls, 4, 'not twice in the same run'); works = true; assert.equal(await again('2099-01-01'), 2); assert.equal(calls, 6); assert.equal(await again('2099-01-01'), 0); assert.equal(calls, 6);
  assert.deepEqual(S.readJson('audits/index.json').map((r) => r.speedTries), [['no', 'no', 'no', 'ok'], ['ok']]); assert.equal(S.readGz('audits/clinic02.example/pagespeed.json.gz').at(-1).lighthouse.categories.performance, 0.62); assert.deepEqual(plain(S.readGz('audits/clinic01.example/result.json.gz')), old, 'the audit itself does not change'); assert.equal(globalThis.fetch, real);
});

test('audits: a lost connection, a bot wall or a site that turns us away never becomes a result', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); let asked = 0; let down = false;
  const flaky = async (u, i) => { if (/clinic01.*guide/.test(u) && ++asked === 1) down = true; if (down) throw new TypeError('fetch failed'); return w.fetch(u, i); };
  const r = await audit(S, flaky, [site('https://' + w.clinicHost(1))], { online: async () => { const was = down; down = false; return !was; } }); assert.equal(r.audited, 1); const row = S.readJson('audits/clinic01.example/row.json'); assert.equal(row.ok, true);
  assert.equal(S.readGz('audits/clinic01.example/result.json.gz').issues.find((i) => i.id === 'broken_links').count, 1, 'audited again after the connection was back, so only the really broken link is left');
  const shut = await audit(S, async (u, i) => (/runPagespeed|robots/.test(u) ? w.fetch(u, i) : text('<h1>Forbidden</h1>', 'text/html', 403)), [site('https://' + w.clinicHost(2))]); assert.equal(shut.audited, 0); assert.match(shut.skipped[0].reason, /refused our checker \(answer 403\)/); assert.equal(shut.waiting, 0);
  const wall = await audit(S, async (u, i) => (/runPagespeed|robots/.test(u) ? w.fetch(u, i) : text('<title>One moment, please...</title><p>Checking your browser</p>')), [site('https://' + w.clinicHost(9))]); assert.equal(wall.audited, 0); assert.match(wall.skipped[0].reason, /check for robots/); assert.equal(wall.waiting, 1, 'asked twice, a third time on the next run');
  let n = 0; const limit = await audit(S, async (u, i) => (/runPagespeed|robots|\.example\/$/.test(u) ? w.fetch(u, i) : (n++, text('', 'text/html', 429))), [site('https://' + w.clinicHost(3))]); assert.match(limit.skipped[0].reason, /turned our crawler away \(HTTP 429\)/); assert.ok(n <= 9, `${n} requests in three tries`);
});

test('audits: a moment\'s trouble never becomes a finding: a broken connection, one "too many requests", a server error on the home page', async () => {
  const w = W.makeResearchWeb(); const want = createStore(tmp()); await audit(want, w.fetch, [site('https://' + w.clinicHost(1))]); const good = want.readGz('audits/clinic01.example/result.json.gz').issues.map((i) => [i.id, i.count]);
  const once = (rx, answer) => { let n = 0; return async (u, i) => { if (rx.test(u) && ++n === 1) return answer(i); return w.fetch(u, i); }; };
  for (const [what, f] of [['one reset', once(/clinic01.*guide/, () => { throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }); })], ['no answer once', once(/clinic01.*guide/, () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); })],
    ['429 once', once(/clinic01.*guide/, () => text('slow down', 'text/html', 429))], ['502 on the home page', once(/clinic01\.example\/$/, () => text('bad gateway', 'text/html', 502))]]) {
    const S = createStore(tmp()); const r = await audit(S, f, [site('https://' + w.clinicHost(1))]); assert.equal(r.audited, 1, what); assert.deepEqual(S.readGz('audits/clinic01.example/result.json.gz').issues.map((i) => [i.id, i.count]), good, what); assert.ok(!S.readJson('audits/clinic01.example/row.json').again, what);
  }
  // An address that keeps changing its mind: after three tries the audit stands, but without the findings about failing addresses.
  // The engine asks twice and gets two errors, the collector's own check then gets the page.
  let n = 0; const S = createStore(tmp()); const moody = async (u, i) => { if (/clinic01\.example\/$/.test(u)) n = 0; return /clinic01.*guide/.test(u) && ++n <= 2 ? text('busy', 'text/html', 500) : w.fetch(u, i); }; await audit(S, moody, [site('https://' + w.clinicHost(1))]); await audit(S, moody, [site('https://' + w.clinicHost(1))]);
  const row = S.readJson('audits/clinic01.example/row.json'); assert.equal(row.ok, true); assert.deepEqual(row.notMeasured, ['pages_error', 'broken_links']);
  // A page that really is broken is believed.
  w.sites['clinic02.example']['/guide/'].status = 500; const T = createStore(tmp()); const t = await audit(T, w.fetch, [site('https://' + w.clinicHost(2))]); assert.equal(t.audited, 1); assert.deepEqual(T.readJson('audits/clinic02.example/row.json').notMeasured, []); assert.ok(T.readGz('audits/clinic02.example/result.json.gz').issues.some((i) => i.id === 'pages_error' || i.id === 'broken_links'));
});

test('a redirect with raw Arabic letters leads to the right page, and robots.txt is asked for it', async () => {
  const raw = Buffer.from('/عروض/').toString('latin1'); const seen = []; const f = async (u) => { seen.push(u); if (u.endsWith('robots.txt')) return text('User-agent: *\nDisallow: /عروض/سري', 'text/plain'); if (u.endsWith('/a')) return new Response('', { status: 302, headers: { location: raw } }); if (u.endsWith('/b')) return new Response('', { status: 302, headers: { location: raw + Buffer.from('سري').toString('latin1') } }); return text('ok'); };
  const P = createPolite({ fetch: f, gapMs: 0 }); assert.equal((await P.fetch('https://x.example/a')).status, 200); assert.equal(decodeURIComponent(seen.at(-1)), 'https://x.example/عروض/'); await assert.rejects(P.fetch('https://x.example/b'), isClosed);
});

test('a connection that stays away for 10 minutes ends the step, and nothing counts as a try', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); let waited = 0; let told = 0; const more = { online: async () => false, sleep: async (ms) => { waited += ms; }, onOffline: () => { told++; } }; const f = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(audit(S, f, [1, 2, 3].map((i) => site('https://' + w.clinicHost(i))), more), /no internet connection for 10 minutes/); assert.ok(waited >= 600000 && waited < 700000, String(waited)); assert.equal(told, 1); assert.equal(S.readJson('audits/index.json').length, 3); assert.equal(S.has('audits/clinic01.example/row.json'), false);
  const P = createStore(tmp()); await assert.rejects(collectPages({ urls: ['https://clinic01.example/', 'https://clinic02.example/'], polite: createPolite({ fetch: f, gapMs: 0, online: async () => false, ...quiet }), store: P, headers: {} }), /no internet connection/); assert.equal(P.list('pages').length, 0);
});

test('audits: findings that robots.txt or our own pause makes impossible to judge are marked', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); w.sites['clinic04.example']['/robots.txt'].body = 'User-agent: *\nDisallow: /*.xml$\nDisallow: /seomena-check\nDisallow: /llms.txt\n';
  await audit(S, w.fetch, [site('https://' + w.clinicHost(4)), site('https://' + w.clinicHost(8))]);
  assert.deepEqual(S.readJson('audits/clinic04.example/row.json').notMeasured, ['sitemap_missing', 'sitemap_not_in_robots', 'orphan_pages', 'soft_404', 'no_llms']); assert.deepEqual(S.readJson('audits/clinic08.example/row.json').notMeasured, []);
  const move = async (u, i) => (/clinic10.*guide/.test(u) ? Object.defineProperty(new Response('', { status: 302, headers: { location: w.PRIVATE } }), 'url', { value: u }) : w.fetch(u, i)); await audit(S, move, [site('https://' + w.clinicHost(10))]);
  assert.deepEqual(S.readJson('audits/clinic10.example/row.json').notMeasured, ['pages_unchecked'], 'the crawl was led to a page that robots.txt closes');
});

test('audits: our pause is never counted as a slow server', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); await audit(S, w.fetch, [site('https://clinic03.example', { level: 'low', best: 8 })], { gapMs: 120, crawl: { ...CRAWL, delay: 180 }, psiKey: '', sleep: undefined });
  const R = S.readGz('audits/clinic03.example/result.json.gz'); assert.ok(R.pages.length >= 4); for (const p of R.pages) assert.ok(p.ms < 100, `${p.url} took ${p.ms} ms in the engine's own timing`);
  assert.match(S.readJson('audits/clinic03.example/row.json').speed, /not measured/);
  const gaps = w.requests.filter((r) => /clinic03/.test(r.url)).map((r) => r.at).map((t, i, a) => (i ? t - a[i - 1] : 999)); assert.ok(gaps.every((g) => g >= 115), 'at least the pause between two requests');
});

test('browser view: the home page and the pages most findings name; closed pages are not opened', async () => {
  const w = W.makeResearchWeb(); const S = createStore(tmp()); await audit(S, w.fetch, [site('https://' + w.clinicHost(1))]); const R = S.readGz('audits/clinic01.example/result.json.gz');
  const list = pagesToOpen(R, 3); assert.equal(list.length, 3); assert.equal(list[0], 'https://clinic01.example/'); assert.ok(!list.some((u) => /gone|private/.test(u)));
  const opened = []; let broken = true; const open = async (u) => { opened.push(u); if (/guide/.test(u) && broken) throw new Error('crashed'); return { status: 200, url: u, html: '<p>x</p>', text: 'x' }; }; const check = async (u) => ({ ok: !/contact/.test(u) });
  const go = (more = {}) => collectRendered({ areas: ['audits', 'later'], store: S, open, check, ...quiet, ...more }); const r = await go(); assert.ok(!opened.some((u) => /contact/.test(u))); assert.deepEqual([r.pages, r.opened, r.waiting], [4, 2, 1]); assert.equal(opened.filter((u) => /guide/.test(u)).length, 2, 'tried twice');
  const saved = () => S.readJsonl('audits/clinic01.example/rendered.jsonl.gz'); assert.equal(saved()[0].text, 'x'); assert.equal(saved().find((p) => /guide/.test(p.page)).error, 'crashed'); assert.equal(saved().find((p) => /contact/.test(p.page)).error, 'closed by robots.txt');
  broken = false; const n = opened.length; const again = await go(); assert.deepEqual([again.opened, again.waiting], [3, 0]); assert.deepEqual(opened.slice(n), ['https://clinic01.example/guide/'], 'the next run opens only what failed');
});

test('browser view: a block page, a bot check, a site that turns us away and a lost connection are not a page', async () => {
  const w = W.makeResearchWeb(); const base = createStore(tmp()); await audit(base, w.fetch, [site('https://' + w.clinicHost(1))]); const fresh = () => { const S = createStore(tmp()); S.json('audits/index.json', base.readJson('audits/index.json')); S.gz('audits/clinic01.example/result.json.gz', base.readGz('audits/clinic01.example/result.json.gz')); return S; };
  const go = (S, open, more = {}) => collectRendered({ areas: ['audits'], store: S, open, check: async () => ({ ok: true }), ...quiet, ...more }); const page = (status, html) => async (u) => ({ status, url: u, html, text: 'x' });
  const a = await go(fresh(), page(403, '<h1>Forbidden</h1>')); assert.deepEqual([a.opened, a.waiting], [0, 0]); const b = await go(fresh(), page(200, '<title>Just a moment...</title>')); assert.deepEqual([b.opened, b.waiting], [0, 4]); const c = await go(fresh(), page(503, 'x')); assert.deepEqual([c.opened, c.waiting], [0, 4]);
  const S = fresh(); const d = await go(S, page(200, 'x'), { check: async () => ({ ok: false, refused: 503 }) }); assert.equal(d.waiting, 4); assert.match(S.readJsonl('audits/clinic01.example/rendered.jsonl.gz')[0].error, /turned our browser away \(HTTP 503\)/);
  let off = 3; const e = await go(fresh(), async (u) => (off > 0 ? { error: 'ERR_INTERNET_DISCONNECTED' } : { status: 200, url: u, html: '<p>x</p>', text: 'x' }), { online: async () => { off--; return off <= 0; } }); assert.deepEqual([e.opened, e.waiting], [4, 0], 'it waits for the connection and opens the page again');
  await assert.rejects(go(fresh(), async () => ({ error: 'ERR_INTERNET_DISCONNECTED' }), { online: async () => false }), /no internet connection/);
});

test('lock: one collector at a time; a lock left by a program that has ended does not count', () => {
  const f = join(tmp(), 'x', 'collect.lock'); const free = takeLock(f); assert.ok(free); assert.equal(JSON.parse(readFileSync(f, 'utf8')).pid, process.pid); free(); assert.equal(lockedBy(f), 0);
  const yes = { alive: () => true }; writeFileSync(f, JSON.stringify({ pid: 4242 })); assert.equal(takeLock(f, yes), null); assert.equal(lockedBy(f, yes), 4242); const again = takeLock(f, { alive: () => false }); assert.ok(again); again();
  // The number is in use again, but nobody has touched the lock for five minutes: it is left over.
  writeFileSync(f, JSON.stringify({ pid: 4242 })); const old = new Date(Date.now() - 5 * 60000); utimesSync(f, old, old); assert.equal(lockedBy(f, yes), 0); assert.equal(lockedBy(f, { ...yes, freshMs: 30 * 60000 }), 4242); const free2 = takeLock(f, yes); assert.ok(free2); free2();
});

test('Search Console: every property the sign-in can open, with source and dates; a clear note when it is not connected', async () => {
  const w = W.makeResearchWeb(); const dir = tmp(); const S = createStore(dir, { secrets: ['E2E-REFRESH'] });
  const r = await collectSearchConsole({ clientId: 'x.apps.googleusercontent.com', clientSecret: '', refreshToken: 'E2E-REFRESH', fetch: w.fetch, store: S, now: new Date('2026-12-23T12:00:00Z') });
  assert.equal(r.connected, true); assert.deepEqual(r.range, { start: '2026-09-22', end: '2026-12-20' });
  const [a] = S.readJson('searchconsole.json').filter((x) => x.siteUrl === 'sc-domain:seo-mena.com'); assert.ok(a.tables.query.length >= 3 && a.tables.query[0].position > 0); assert.ok(a.ai.page.length && !('position' in a.ai.page[0])); assert.deepEqual(a.errors, []);
  const none = await collectSearchConsole({ clientId: 'x.apps.googleusercontent.com', clientSecret: '', refreshToken: 'E2E-REFRESH', store: S, fetch: async (u, i) => { const x = await w.fetch(u, i); if (!/\/sites$/.test(new URL(u).pathname)) return x; const j = await x.json(); j.siteEntry[0].permissionLevel = 'siteUnverifiedUser'; return text(JSON.stringify(j), 'application/json'); } });
  const own = none.properties.find((p) => p.siteUrl === 'sc-domain:seo-mena.com'); assert.equal(own.errors, 0); assert.equal(own.noAccess, true, 'a property without access is not an error');
  const no = await collectSearchConsole({ clientId: '', refreshToken: '', fetch: w.fetch, store: S }); assert.equal(no.connected, false); assert.match(no.note, /not connected/);
  noKeys(dir, 'E2E-REFRESH');
});

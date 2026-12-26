// Tests for problems found in the accuracy project (research/PHASE-0.md, section 7). No network: pages and answers are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { decodeBytes, declaredCharset, bodyText, wholePage, readableHost, readableAddress } from '../src/decode.js';
import { runAudit, parseRobots, rulesFor, robotsAllowed, pageSpeed } from '../src/engine.js';
import { robotsTest } from '../src/tools.js';
import { comparable, overallOf, finalize, gradeOf, SCORING } from '../src/scoring.js';
import { renderReport } from '../src/report.js';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const letters = new Map(Array.from({ length: 256 }, (_, i) => [new TextDecoder('windows-1256').decode(Uint8Array.of(i)), i]));
const to1256 = (s) => Uint8Array.from([...s].map((c) => letters.get(c))); const utf8 = (s) => new TextEncoder().encode(s); const AR = 'عيادة العلاج الطبيعي في عمان';

test('decode: header, page, byte order mark, nothing declared', () => {
  assert.deepEqual(decodeBytes(to1256(AR), 'text/html; charset=windows-1256'), { text: AR, charset: 'windows-1256' });
  assert.equal(decodeBytes(to1256(`<meta charset="windows-1256"><p>${AR}`)).text.includes(AR), true);
  assert.equal(decodeBytes(to1256(`<meta http-equiv="Content-Type" content="text/html; charset=windows-1256"><p>${AR}`), 'text/html').text.includes(AR), true);
  assert.equal(decodeBytes(utf8(`<meta charset="utf-8"><p>${AR}`), 'text/html').text.includes(AR), true);
  assert.equal(decodeBytes(utf8('\ufeff' + AR), 'text/html; charset=windows-1256').text, AR); // a byte order mark wins, as in browsers
  assert.equal(decodeBytes(utf8(AR)).charset, 'utf-8'); // nothing declared, valid UTF-8
  assert.deepEqual(decodeBytes(to1256(AR)), { text: AR, charset: 'windows-1256' }); // nothing declared, not UTF-8, Arabic letters
  assert.equal(decodeBytes(Uint8Array.of(0x43, 0x61, 0x66, 0xE9)).text, 'Café'); // the same for a Latin page
  assert.equal(declaredCharset(utf8('<meta charset="no-such-thing">'), 'text/html; charset=also-wrong'), null);
  assert.equal(declaredCharset(utf8('<!-- <meta charset="windows-1256"> --><p>x'), 'text/html'), null); // in a comment
});

test('bodyText: a fetch answer, and one that only has text()', async () => {
  assert.equal(await bodyText(new Response(to1256(AR), { headers: { 'content-type': 'text/html; charset=windows-1256' } })), AR);
  assert.equal(await bodyText({ text: async () => 'x' }), 'x');
});

test('outer tags: an ordinary page stays as it is, a page without them is read as a browser reads it', () => {
  const same = ['<!doctype html><html lang="ar"><head><title>T</title></head><body><h1>H</h1></body></html>', '<!-- cache --><!DOCTYPE HTML><HTML><HEAD></HEAD><BODY><P>x</P></BODY></HTML><!-- served -->',
    '<!doctype html><!--[if IE 7]><html class="ie7"><![endif]--><!--[if !IE]><!--><html lang="ar"><!--<![endif]--><head><script>document.write("<body>")</script></head><body><p>x</p></body><script>1</script></html>', '<html><head></head><body><!-- never closed <p>x</p></body></html>', 'no tags at all', ''];
  for (const h of same) assert.equal(wholePage(h), h);
  const read = (h) => { const d = new DOMParser().parseFromString(wholePage(h), 'text/html'); return { lang: d.documentElement.getAttribute('lang'), title: d.querySelector('head title') && d.querySelector('head title').textContent, metas: d.querySelectorAll('head meta').length, text: d.body.textContent.replace(/\s+/g, ' ').trim() }; };
  const want = { lang: 'ar', title: 'T', metas: 1, text: 'H one two' }; const top = '<title>T</title><meta name="description" content="d">'; const main = '<h1>H</h1> <p>one <a href="/x">two</a></p>';
  for (const h of [`<!doctype html><html lang="ar">${top}${main}</html>`, `<!doctype html><html lang="ar"><head>${top}</head>${main}`, `<html lang="ar">${top}<body>${main}`, `<script></script>\n<!doctype html><html lang="ar"><head>${top}</head><body>${main}</body></html>`, `<!doctype html><html lang="ar"><head>${top}</head><body><h1>H</h1> </body><body><p>one two</p></body></html>`]) assert.deepEqual(read(h), want, h.slice(0, 60));
  assert.equal(read(`<!doctype html>${top}${main}`).text, 'H one two'); assert.equal(read(`<br><b>Warning</b> <html lang="ar"><head>${top}</head><body>${main}</body></html>`).text, 'Warning H one two');
  assert.equal(read(`<html lang="ar"><head>${top}</head><body>${main}</body> <div>Call us</div></html>`).text, 'H one two Call us');
  // Something between <head> and <body>, and an end tag in the middle: a browser reads on.
  for (const h of [`<html lang="ar"><head>${top}</head><script>var a="<b C=1>"</script><body>${main}</body></html>`, `<html lang="ar"><head>${top}</head><noscript><iframe src="/x"></iframe></noscript><body>${main}</body></html>`, `<html lang="ar"><style>a{}</style><head>${top}</head><body>${main}</body></html>`, `<html lang="ar"><head>${top}</head><body><h1>H</h1> </body></html><p>one two</p></body></html>`]) assert.deepEqual(read(h), want, h.slice(0, 80));
  assert.equal(read(`<html lang="ar"><head>${top}</head><div>Call us</div> <body>${main}</body></html>`).text, 'Call us H one two');
  assert.equal(wholePage(wholePage(top + main)), wholePage(top + main)); const t = Date.now(); for (const bad of ['<!-- ', '<script>', '<html ', '<title>', '<noscript>']) wholePage('<p>' + bad.repeat(30000)); assert.ok(Date.now() - t < 2000, 'a broken page costs no extra time');
});

test('names of attributes: capitals make no difference, values stay as they are', () => {
  const d = new DOMParser().parseFromString(wholePage(`<!doctype html><HTML LANG="ar"><HEAD><TITLE>T</TITLE><META NAME="viewport" CONTENT="width=device-width"><link rel="alternate" hrefLang="en" href="/En"/></HEAD><BODY CLASS="Home"><A HREF="/Doctors/Lina?A=B" Title='Dr "Lina" X=Y > Z'>x</A><IMG SRC=/Logo.PNG ALT=Logo><time dateTime="2026-12-24">t</time></BODY></HTML>`), 'text/html');
  assert.equal(d.documentElement.getAttribute('lang'), 'ar'); assert.equal(d.querySelector('meta[name=viewport]').getAttribute('content'), 'width=device-width'); assert.equal(d.querySelector('link[hreflang]').getAttribute('href'), '/En'); assert.equal(d.querySelector('a').getAttribute('href'), '/Doctors/Lina?A=B'); assert.equal(d.querySelector('a').getAttribute('title'), 'Dr "Lina" X=Y > Z');
  assert.equal(d.querySelector('img').getAttribute('src'), '/Logo.PNG'); assert.equal(d.querySelector('time').getAttribute('datetime'), '2026-12-24'); assert.equal(d.body.getAttribute('class'), 'Home');
});

test('audit: a page in windows-1256 gives the same findings as in UTF-8', async () => {
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html'); const real = globalThis.fetch;
  const page = (cs) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="${cs}"><meta name="viewport" content="width=device-width"><title>${AR}</title></head><body><main><h1>${AR}</h1><p>${(AR + ' مع شرح خطوات العلاج ومدة الجلسة. ').repeat(40)}</p></main></body></html>`;
  const run = async (cs) => {
    globalThis.fetch = async (u) => (new URL(u).pathname === '/' ? new Response(cs === 'utf-8' ? page(cs) : to1256(page(cs)), { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404, headers: { 'content-type': 'text/html' } }));
    try { return await runAudit({ url: 'https://clinic.example/', psi: false, delay: 0, maxPages: 3 }, { runtime: 'node', parse }); } finally { globalThis.fetch = real; }
  };
  const a = await run('utf-8'); const b = await run('windows-1256'); assert.ok(a.pages[0].words > 300);
  assert.equal(b.pages[0].words, a.pages[0].words); assert.deepEqual(b.issues.map((i) => i.id), a.issues.map((i) => i.id)); assert.deepEqual(b.scores, a.scores);
});

test('a website that does not open: the reason in plain words, and no https is a finding', async () => {
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html'); const real = globalThis.fetch; const fail = (code) => Object.assign(new TypeError('fetch failed'), { cause: { code } });
  const html = `<!doctype html><html lang="ar"><head><title>${AR}</title><meta name="viewport" content="width=device-width"></head><body><h1>${AR}</h1><p>${(AR + ' ').repeat(80)}</p></body></html>`;
  const run = async (answer) => { globalThis.fetch = async (u) => answer(new URL(u)); try { return await runAudit({ url: 'https://clinic.example/', psi: false, delay: 0, maxPages: 3 }, { runtime: 'node', parse }); } finally { globalThis.fetch = real; } };
  await assert.rejects(run(() => { throw fail('UNABLE_TO_GET_ISSUER_CERT_LOCALLY'); }), /cannot be checked: .*filter on this internet connection.*UNABLE_TO_GET_ISSUER_CERT_LOCALLY/);
  await assert.rejects(run(() => { throw fail('CERT_HAS_EXPIRED'); }), /certificate has expired/); await assert.rejects(run(() => { throw fail('ENOTFOUND'); }), /no website exists at this address/);
  const R = await run((u) => { if (u.protocol === 'https:') throw fail('ECONNREFUSED'); return u.pathname === '/' ? Object.defineProperty(new Response(html, { headers: { 'content-type': 'text/html' } }), 'url', { value: u.href }) : new Response('no', { status: 404 }); });
  assert.ok(R.issues.every((i) => !/\{\w\}/.test(i.en + i.ar + i.fixEn + i.fixAr)), 'no gap left in a text');
  assert.equal(R.site.https, false); assert.ok(R.issues.some((i) => i.id === 'not_https' && i.sev === 'critical')); assert.ok(R.scores.overall <= 40);
  // The certificate is only good for the name without www, and http leads there.
  const at = (u, body, type = 'text/html', status = 200) => Object.defineProperty(new Response(body, { status, headers: { 'content-type': type } }), 'url', { value: u }); globalThis.fetch = async (x) => { const u = new URL(x); if (u.host === 'www.clinic.example' && u.protocol === 'https:') throw fail('ERR_TLS_CERT_ALTNAME_INVALID'); return u.pathname === '/' ? at('https://clinic.example/', html) : at(u.href, 'no', 'text/html', 404); };
  try { const W = await runAudit({ url: 'https://www.clinic.example/', psi: false, delay: 0, maxPages: 3 }, { runtime: 'node', parse }); assert.equal(W.site.final, 'https://clinic.example/'); assert.ok(!W.issues.some((i) => i.id === 'not_https')); const w = W.issues.find((i) => i.id === 'host_certificate'); assert.equal(w.sev, 'medium'); assert.match(w.en, /www\.clinic\.example/); assert.match(w.fixEn, /redirect it to clinic\.example/); } finally { globalThis.fetch = real; }
});

test('robots.txt: a rule about an Arabic address holds in every spelling', async () => {
  const path = new URL('https://clinic.example/عروض/1').pathname; const other = new URL('https://clinic.example/خدمات/').pathname;
  for (const rule of ['/عروض/', encodeURI('/عروض/'), encodeURI('/عروض/').toLowerCase()]) { const rules = rulesFor(parseRobots(`User-agent: *\nDisallow: ${rule}`), 'seomenaengine'); assert.equal(robotsAllowed(rules, path), false, rule); assert.equal(robotsAllowed(rules, other), true, rule); }
  const mixed = rulesFor(parseRobots('User-agent: *\nDisallow: /%7Ejoe/\nAllow: /~joe/open%2ehtml\nDisallow: /*.pdf$\nDisallow: /a%2Fb'), 'x');
  assert.equal(robotsAllowed(mixed, '/~joe/x'), false); assert.equal(robotsAllowed(mixed, '/~joe/open.html'), true); assert.equal(robotsAllowed(mixed, '/file.pdf'), false); assert.equal(robotsAllowed(mixed, '/file.pdfx'), true);
  assert.equal(robotsAllowed(mixed, '/a/b'), true); assert.equal(robotsAllowed(mixed, '/a%2fb'), false); // an encoded slash is not a slash
  const R = await robotsTest('https://clinic.example/عروض/1', { robotsTxt: 'User-agent: *\nDisallow: /عروض/' }); assert.equal(R.allowed, false); assert.match(R.rule, /^Disallow: /);
});

test('PageSpeed: a key that Google repeats never stays in the error text', async () => {
  const real = globalThis.fetch; const key = 'MADE-UP+KEY/123';
  try {
    for (const text of [`Consumer 'api_key:${key}' has been suspended.`, `bad request https://x/?a=1&key=${encodeURIComponent(key)}&b=2`]) {
      globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: text } }), { status: 403 }); const r = await pageSpeed('https://clinic.example/', key); assert.ok(r.error); assert.ok(!r.error.includes(key) && !r.error.includes(encodeURIComponent(key)), r.error);
      globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: text } }), { status: 200 }); assert.ok(!(await pageSpeed('https://clinic.example/', key)).error.includes(key));
      globalThis.fetch = async () => { throw new Error(text); }; assert.ok(!(await pageSpeed('https://clinic.example/', key)).error.includes(key));
    }
  } finally { globalThis.fetch = real; }
});

// ---- scores that may be compared ----
const parts = (speed, tech = 80) => { const points = { tech: 100 - tech, onpage: 8, content: 0, local: 4, ai: 0, geo: 4, speed: speed == null ? null : (100 - speed) / 10 }; return { points, scores: { tech, onpage: 92, content: null, local: 96, ai: 100, geo: 96, speed, overall: overallOf(points) } }; };
test('scores: a part that was not measured is left out of every score before they are compared', () => {
  const list = [{ date: 'a', ...parts(20), scoring: SCORING }, { date: 'b', ...parts(null), scoring: SCORING }, { date: 'c', ...parts(90, 40), scoring: SCORING }];
  assert.notEqual(list[0].scores.overall, list[1].scores.overall, 'the same website looks different only because speed is missing');
  const C = comparable(list); assert.deepEqual(C.without, ['speed']); assert.equal(C.left, 0); assert.equal(C.rows[0].value, C.rows[1].value); assert.equal(C.rows[1].value, list[1].scores.overall); assert.ok(C.rows[2].value < C.rows[1].value, 'the real change stays');
  assert.deepEqual(comparable(list.slice(0, 1)), { rows: [{ ...list[0], value: list[0].scores.overall }], without: [], left: 0 });
});
test('scores: results of another rule set, or without their parts, are never in the same line', () => {
  const old = (speed) => ({ scores: parts(speed).scores, scoring: '1.9' }); const now = { ...parts(50), scoring: SCORING }; const imported = { score: 99 };
  assert.deepEqual([comparable([old(50), imported, now])].map((c) => [c.rows.length, c.left]), [[1, 2]]);
  assert.deepEqual([comparable([old(null), old(50), imported])].map((c) => [c.rows.length, c.left, c.without.length]), [[1, 2, 0]], 'an old result does not say how many points each part took, so nothing is counted again');
  assert.equal(comparable([now, { scores: { ...now.scores, overall: null }, scoring: SCORING }]).rows.length, 1, 'a website that could not be read has no score');
  assert.equal(comparable([imported]).left, 1); assert.deepEqual(comparable([]), { rows: [], without: [], left: 0 });
});
test('an Arabic domain name is shown in Arabic letters', () => {
  for (const h of ['عيادة-الياسمين.الاردن', 'نور.example', 'bücher.example', 'clinic.example']) assert.equal(readableHost(new URL('https://' + h).host), h); assert.equal(readableAddress(new URL('https://نور.example/زراعة/?x=1').href), 'https://نور.example/زراعة/?x=1'); assert.equal(readableHost('xn--$$.example'), 'xn--$$.example'); assert.equal(readableAddress('no address'), 'no address');
});
test('scores: an audit of 10 pages and one of 40 are not in one line, unless both read the whole website', () => {
  const at = (limit, all) => ({ ...parts(50), scoring: SCORING, reach: { limit, all } }); assert.deepEqual([comparable([at(10, false), at(40, false)])].map((c) => [c.rows.length, c.left]), [[1, 1]]); assert.equal(comparable([at(10, true), at(40, true)]).rows.length, 2); assert.equal(comparable([at(40, true), at(40, false)]).rows.length, 2);
});
test('scores: finalize names the rule set, and a part without a weight has no score', () => {
  const R = finalize({ issues: [{ id: 'x', cat: 'tech', sev: 'high', scope: 'site', share: 1, count: 1, effort: 1 }], psi: { performance: 40 }, geo: { avg: 0.9 } });
  assert.equal(R.scoring, SCORING); assert.equal(R.scores.tech, 74, 'a part with a serious problem has the same limit as the whole'); assert.equal(R.scores.speed, 40); assert.equal(R.scores.content, null); assert.deepEqual([R.points.tech, R.points.speed, R.scores.overall, R.cap, R.grade], [18, 0, 74, 74, 'C']);
});
test('scores: every finding takes its points from the whole, and an unread website has no score', () => {
  const issue = (cat, sev, share = 1, scope = 'page') => ({ id: cat + sev, cat, sev, scope, share, count: 1, effort: 1 }); const run = (issues, more = {}) => finalize({ issues, psi: null, geo: { pages: 1 }, ...more });
  assert.equal(run([]).scores.overall, 100); assert.equal(run([issue('geo', 'high')]).scores.overall, 74, 'a serious problem on every page'); assert.equal(run([issue('geo', 'high', 0.01)]).scores.overall, 94, 'on one page of a hundred');
  assert.equal(run([issue('tech', 'low', 1, 'site'), issue('onpage', 'low', 1, 'site'), issue('ai', 'info', 1, 'site')]).scores.overall, 92); assert.equal(run(Array.from({ length: 9 }, () => issue('tech', 'high'))).scores.overall, 0);
  const dark = run([issue('tech', 'high')], { coverage: { known: false } }); assert.deepEqual([dark.scores.overall, dark.grade, dark.scores.onpage, dark.scores.tech], [null, null, null, 74]); assert.deepEqual([90, 75, 60, 40, 39, null].map(gradeOf), ['A', 'B', 'C', 'D', 'F', null]);
});
test('scores: a critical finding is not hidden behind the parts that are fine', () => {
  const issue = (sev) => ({ id: 'x', cat: 'tech', sev, scope: 'site', share: 1, count: 1, effort: 1 }); const run = (sev) => finalize({ issues: [issue(sev)], psi: { performance: 90 }, geo: { pages: 1 } });
  assert.deepEqual([run('high').critical, run('critical').critical], [false, true]); assert.equal(run('high').scores.overall, 74); assert.equal(run('critical').scores.overall, 40); assert.equal(run('critical').grade, 'D');
  const item = (R, speed) => ({ scores: { ...R.scores, speed }, points: { ...R.points, speed: speed == null ? null : 0 }, small: R.small, cap: R.cap, scoring: R.scoring }); assert.deepEqual(comparable([item(run('critical'), null), item(run('high'), 90)]).rows.map((r) => r.value).map((v) => v > 40), [false, true]);
});
test('scores: a heap of small notes is never worse than one serious problem, and a slow home page takes points only', () => {
  const issue = (id, cat, sev, share = 1, scope = 'page') => ({ id, cat, sev, scope, share, count: 1, effort: 1 }); const run = (issues) => finalize({ issues, psi: { performance: 30 }, geo: { pages: 1 } }).scores.overall;
  const notes = run(Array.from({ length: 12 }, (_, i) => issue('n' + i, i % 2 ? 'tech' : 'onpage', 'low'))); assert.equal(notes, 85); for (const share of [1, 0.25]) assert.ok(run([issue('no_viewport', 'tech', 'high', share)]) <= 74 && notes > 74, 'a quarter of the pages or more');
  assert.equal(run([issue('pages_error', 'tech', 'high', 0.1)]), 92, 'on a few pages it takes its points and no more'); assert.equal(run([issue('lcp_slow', 'speed', 'high', 1, 'site')]), 82);
  const at = (speed, more) => { const R = finalize({ issues: [issue('x', 'tech', 'high'), ...more], psi: speed == null ? null : { performance: speed }, geo: { pages: 1 } }); return { scores: R.scores, points: R.points, small: R.small, cap: R.cap, scoring: R.scoring }; };
  assert.deepEqual(comparable([at(20, [issue('lcp_slow', 'speed', 'high', 1, 'site')]), at(null, [])]).rows.map((r) => r.value), [74, 74], 'counted again without speed, the limit stays');
});
test('report: says when speed is not in the score', async () => {
  const real = globalThis.fetch; const parse = (h) => new DOMParser().parseFromString(h, 'text/html');
  globalThis.fetch = async (u) => (/runPagespeed/.test(u) ? new Response(JSON.stringify({ lighthouseResult: { categories: { performance: { score: 0.5 } }, audits: {} } })) : new URL(u).pathname === '/' ? new Response('<html lang="en"><body><h1>Clinic</h1></body></html>', { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404, headers: { 'content-type': 'text/html' } }));
  try {
    const run = (psi) => runAudit({ url: 'https://clinic.example/', psi, psiKey: 'k', delay: 0, maxPages: 3 }, { runtime: 'node', parse }); const note = 'Speed was not measured and is not in the score';
    const without = await run(false); const with_ = await run(true); assert.equal(without.scores.speed, null); assert.equal(with_.scores.speed, 50);
    for (const mini of [true, false]) { const said = mini ? 'Speed was not measured and is not part of this score' : note; assert.ok(renderReport(without, { mini }).includes(said)); assert.ok(!renderReport(with_, { mini }).includes(said)); }
  } finally { globalThis.fetch = real; }
});
test('speed: when the first test brings no answer, it is asked once more; a refusal is not', async () => {
  const real = globalThis.fetch; const parse = (h) => new DOMParser().parseFromString(h, 'text/html'); const good = () => new Response(JSON.stringify({ lighthouseResult: { categories: { performance: { score: 0.5 } }, audits: {} } }));
  const run = async (first) => { let asked = 0; const said = []; globalThis.fetch = async (u) => (/runPagespeed/.test(u) ? (++asked === 1 ? first() : good()) : new URL(u).pathname === '/' ? new Response('<html lang="en"><body><h1>Clinic</h1></body></html>', { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404, headers: { 'content-type': 'text/html' } }));
    const R = await runAudit({ url: 'https://clinic.example/', psi: true, psiKey: 'made-up-key-123', delay: 0, maxPages: 3 }, { runtime: 'node', parse, log: (m) => said.push(m) }); return { R, asked, said: said.filter((m) => /once more/.test(m)) }; };
  try {
    for (const [first, why] of [[() => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }, 'timeout'], [() => { throw new TypeError('fetch failed'); }, 'fetch failed'], [() => new Response('{"error":{"code":500,"message":"Lighthouse returned error: NO_FCP"}}', { status: 500 }), 'Lighthouse returned error: NO_FCP'], [() => new Response('<html>502 Bad Gateway</html>', { status: 502 }), null]]) {
      const x = await run(first); assert.deepEqual([x.asked, x.R.scores.speed, x.R.psi.passing, x.said.length], [2, 50, undefined, 1], String(why)); if (why) assert.equal(x.said[0], `PageSpeed gave no answer (${why}), asking once more`);
    }
    const no = await run(() => new Response('{"error":{"code":400,"message":"API key not valid."}}', { status: 400 })); assert.deepEqual([no.asked, no.R.scores.speed, no.R.psi, no.said], [1, null, { strategy: 'mobile', error: 'API key not valid.' }, []], 'a wrong key stays wrong');
    let asked = 0; globalThis.fetch = async (u) => (/runPagespeed/.test(u) ? (asked++, new Response('{"error":{"code":500,"message":"no"}}', { status: 500 })) : new Response('<html lang="en"><body><h1>Clinic</h1></body></html>', { headers: { 'content-type': 'text/html' } }));
    const twice = await runAudit({ url: 'https://clinic.example/', psi: true, psiKey: 'made-up-key-123', delay: 0, maxPages: 1 }, { runtime: 'node', parse }); assert.deepEqual([asked, twice.psi], [2, { strategy: 'mobile', error: 'no' }], 'never a third time');
    assert.deepEqual(await pageSpeed('https://clinic.example/', 'made-up-key-123'), { strategy: 'mobile', error: 'no' }, 'asked directly, it is one test, as before'); assert.equal(asked, 3);
  } finally { globalThis.fetch = real; }
});
test('browser build: the one-file engine starts and audits a page', async () => {
  const dir = fileURLToPath(new URL('..', import.meta.url)); execFileSync(process.execPath, ['build.mjs'], { cwd: dir, stdio: 'ignore' });
  for (const file of ['seomena-browser.js', 'seomena-core.min.js']) {
    const window = {}; const site = async (u) => (new URL(u).pathname === '/' ? new Response(to1256(`<!doctype html><html lang="ar"><head><meta charset="windows-1256"><title>${AR}</title></head><body><h1>${AR}</h1><p>${(AR + ' ').repeat(80)}</p></body></html>`), { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404, headers: { 'content-type': 'text/html' } }));
    class Parser { parseFromString(h, t) { return new DOMParser().parseFromString(h, t); } }
    new Function('window', 'location', 'DOMParser', 'fetch', 'document', 'console', readFileSync(`${dir}/dist/${file}`, 'utf8'))(window, { origin: 'https://clinic.example' }, Parser, site, {}, { log() {} });
    window.SeoMenaStart({ psi: false, delay: 0, overlay: false }); for (let i = 0; i < 200 && !/done|error/.test(window.__bs || window.__bayyenStatus); i++) await new Promise((r) => setTimeout(r, 20));
    const R = window.__bayyen; assert.ok(R, `${file}: ${window.__bs || window.__bayyenStatus}`); assert.ok(R.pages[0].words > 300, file); assert.ok(R.scores.overall > 0);
    if (!window.SeoMenaExport) continue;
    // The short export becomes the full report again.
    const out = mkdtempSync(join(tmpdir(), 'seomena-export-')); writeFileSync(join(out, 'e.json'), JSON.stringify(window.SeoMenaExport())); execFileSync(process.execPath, ['report-from-export.mjs', join(out, 'e.json'), '--out', out, '--name', 'x'], { cwd: dir, stdio: 'ignore' });
    const report = readFileSync(join(out, readdirSync(out).find((f) => f.endsWith('-report.html'))), 'utf8'); assert.ok(report.includes('No sitemap (the list of pages for search engines) at the usual addresses') && !report.includes('undefined')); rmSync(out, { recursive: true, force: true });
  }
});

test('the first repairs: the serious before the small, whatever is quicker', () => {
  const i = (id, sev, scope, effort, share = 1) => ({ id, cat: 'tech', sev, scope, effort, share, count: 1, examples: [] });
  const R = finalize({ issues: [i('redirect_links', 'low', 'site', 1), i('no_arabic', 'medium', 'site', 3), i('copied_pages', 'medium', 'page', 2, 0.1), i('hacked', 'critical', 'page', 2, 0.1), i('title_missing', 'high', 'page', 1, 0.5), i('og_missing', 'info', 'page', 1), i('broken_links', 'medium', 'site', 1)] });
  assert.deepEqual(R.quickWins, ['hacked', 'title_missing', 'broken_links', 'no_arabic', 'copied_pages'], 'a redirect comes after all of them, and a note is no repair');
  assert.deepEqual(finalize({ issues: [i('redirect_links', 'low', 'site', 1), { ...i('home_no_city', 'low', 'site', 1), cat: 'onpage' }] }).quickWins, ['home_no_city', 'redirect_links'], 'what a searcher sees first');
});

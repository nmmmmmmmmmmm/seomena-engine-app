// Tests for problems found in the accuracy project (research/PHASE-0.md, section 7). No network: pages and answers are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { decodeBytes, declaredCharset, bodyText } from '../src/decode.js';
import { runAudit, parseRobots, rulesFor, robotsAllowed, pageSpeed } from '../src/engine.js';
import { robotsTest } from '../src/tools.js';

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

// Toolbox backend (what the tools:* IPC handlers run) against a local fixture site. No real sites; Google APIs are mocked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../helpers/static-server.mjs';
import * as Tools from '../../app/backend/tools.mjs';

const root = fileURLToPath(new URL('../fixtures/tools-site/', import.meta.url));
const csvFile = fileURLToPath(new URL('../fixtures/urls.csv', import.meta.url));
let srv; let o; let tmp;
// The server refuses ClaudeBot, like a firewall rule would.
before(async () => {
  srv = await startStaticServer(root, { onRequest: (req, res) => { if (/ClaudeBot/.test(req.headers['user-agent'] || '')) { res.writeHead(403); res.end('Forbidden'); return true; } return false; } });
  o = srv.origin; tmp = mkdtempSync(join(tmpdir(), 'seomena-tools-'));
});
after(async () => { await srv.close(); rmSync(tmp, { recursive: true, force: true }); });

// Swap global fetch for Google API calls; everything else goes to the real fetch (the local server).
async function withFetch(fake, fn) {
  const real = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return fake(String(url), init); };
  try { return await fn(calls); } finally { globalThis.fetch = real; }
}
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const KEY = 'AIzaFAKE-tools-test-key-1234';

test('robots: rule that decides, per user agent, and blocked page files', async () => {
  const any = await Tools.robots(o + '/private/page.html', '*');
  assert.equal(any.allowed, false); assert.equal(any.rule, 'Disallow: /private/'); assert.deepEqual(any.sitemaps, ['https://tools.example/sitemap.xml']);
  assert.equal((await Tools.robots(o + '/private/ok.html', '*')).allowed, true, 'longer Allow wins');
  const g = await Tools.robots(o + '/private/page.html', 'googlebot');
  assert.equal(g.allowed, true, 'Googlebot has its own group');
  const gpt = await Tools.robots(o + '/', 'gptbot');
  assert.equal(gpt.allowed, false); assert.equal(gpt.rule, 'Disallow: /');
  assert.deepEqual(gpt.blockedResources, ['/assets/blocked/style.css']);
  assert.ok(Tools.ROBOTS_UA_IDS.includes('*') && Tools.ROBOTS_UA_IDS.includes('oai-searchbot'));
});

test('AI bots: robots.txt and server answers per bot', async () => {
  const r = await Tools.aiBots(o + '/');
  const row = (b) => r.rows.find((x) => x.bot === b);
  assert.equal(r.robotsFound, true);
  assert.equal(row('gptbot').robots, 'BLOCKED'); assert.equal(row('gptbot').verdict, 'blocked by robots.txt');
  assert.equal(row('oai-searchbot').verdict, 'OK'); assert.ok(row('oai-searchbot').words > 50);
  assert.equal(row('claudebot').status, 403); assert.match(row('claudebot').verdict, /blocked by server \(403\)/);
  assert.equal(row('ccbot').robots, 'BLOCKED'); assert.equal(row('ccbot').status, null);
});

test('SERP: pixel widths and cut text, from text and from a page', async () => {
  const long = 'Dentist in Amman for implants, whitening, braces and children: book a same-day visit with our team';
  const r = Tools.serp(long, 'Short description.', '');
  assert.equal(r.titleOk, false); assert.ok(r.titlePx > 600); assert.ok(r.titleShown.endsWith('…'));
  assert.equal(Tools.serp('Short title', '', '').titleOk, true);
  const p = await Tools.serpFromUrl(o + '/');
  assert.equal(p.title, 'Tools Test Clinic | Dentist in Amman');
  assert.match(p.desc, /^A small test page/); assert.equal(p.url, o + '/');
  await assert.rejects(() => Tools.serpFromUrl(o + '/missing.html'), /HTTP 404/);
});

test('schema: templates give no missing fields; script block; bad JSON is a clear error', () => {
  for (const t of Tools.SCHEMA_TYPES) {
    const r = Tools.schema(t, Tools.schemaTemplate(t));
    assert.deepEqual(r.missing, [], t + ' template has the required fields');
    assert.ok(r.snippet.startsWith('<script type="application/ld+json">\n') && r.snippet.endsWith('\n</script>'));
    assert.equal(r.json['@context'], 'https://schema.org');
  }
  const d = Tools.schema('Dentist', '{"name":"Clinic","address":{"addressLocality":"Amman"}}');
  assert.equal(d.json['@type'], 'Dentist'); assert.equal(d.json.address['@type'], 'PostalAddress');
  assert.ok(d.recommended.includes('telephone'));
  assert.deepEqual(Tools.schema('LocalBusiness', '{"name":"x"}').missing, ['address']);
  const faq = Tools.schema('FAQPage', Tools.schemaTemplate('FAQPage'));
  assert.equal(faq.json.mainEntity.length, 2); assert.equal(faq.json.mainEntity[0]['@type'], 'Question');
  assert.throws(() => Tools.schema('Dentist', '{name:'), /not valid/);
  assert.throws(() => Tools.schema('Dentist', '[1]'), /must be an object/);
  assert.throws(() => Tools.schema('FAQPage', '{}'), /FAQPage needs/);
  // A "</script>" inside a value cannot close the block early.
  assert.ok(!Tools.schema('Organization', '{"name":"</script><b>","url":"https://x.example"}').snippet.slice(0, -10).includes('</script>'));
});

test('review link: from a Place ID without any network call', async () => {
  await withFetch(() => { throw new Error('no network expected'); }, async (calls) => {
    const r = await Tools.reviewLink({ placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4' }, null);
    assert.equal(r.results[0].reviewLink, 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4');
    assert.equal(calls.length, 0);
  });
  await assert.rejects(() => Tools.reviewLink({ placeId: 'bad id!' }, null), /Place ID/);
  await assert.rejects(() => Tools.reviewLink({ query: 'Clinic, Amman' }, null), /needs a Places key/);
  await assert.rejects(() => Tools.reviewLink({}, KEY), /Enter a Place ID/);
});

test('review link: Places search (mocked), key in the header only, never in the result or errors', async () => {
  await withFetch((url) => json(200, { places: [{ id: 'ChIJtest1234567', displayName: { text: 'عيادة الاختبار' }, formattedAddress: 'Amman, Jordan' }] }), async (calls) => {
    const r = await Tools.reviewLink({ query: 'عيادة الاختبار عمّان' }, KEY);
    assert.equal(calls[0].url, 'https://places.googleapis.com/v1/places:searchText');
    assert.equal(calls[0].init.headers['X-Goog-Api-Key'], KEY);
    assert.equal(r.results[0].name, 'عيادة الاختبار');
    assert.ok(r.results[0].reviewLink.endsWith('placeid=ChIJtest1234567'));
    assert.ok(!JSON.stringify(r).includes(KEY));
  });
  await withFetch(() => json(400, { error: { message: `API key not valid: ${KEY}` } }), async () => {
    await assert.rejects(() => Tools.reviewLink({ query: 'x' }, KEY), (e) => /Places search failed/.test(e.message) && !e.message.includes(KEY));
  });
  await withFetch(() => { throw new Error('connect failed for ' + KEY); }, async () => {
    await assert.rejects(() => Tools.reviewLink({ query: 'x' }, KEY), (e) => !e.message.includes(KEY));
  });
});

test('Knowledge Graph (mocked): results, and the key never in errors', async () => {
  await withFetch(() => json(200, { itemListElement: [{ result: { name: 'SEO MENA', '@type': ['Organization', 'Thing'], description: 'Agency', '@id': 'kg:/g/11test' }, resultScore: 12.6 }] }), async (calls) => {
    const r = await Tools.kg('SEO MENA', KEY);
    assert.ok(calls[0].url.startsWith('https://kgsearch.googleapis.com/v1/entities:search?query=SEO%20MENA'));
    assert.deepEqual(r.results[0], { name: 'SEO MENA', types: 'Organization,Thing', description: 'Agency', id: 'kg:/g/11test', score: 13 });
    assert.ok(!JSON.stringify(r).includes(KEY));
  });
  await withFetch(() => json(403, { error: { message: 'Requests from this key ' + KEY + ' are blocked.' } }), async () => {
    await assert.rejects(() => Tools.kg('x', KEY), (e) => /Knowledge Graph search failed/.test(e.message) && !e.message.includes(KEY));
  });
  await assert.rejects(() => Tools.kg('x', null), /needs a key/);
});

test('sitemap: from the CSV file, escaped, alternates, invalid lines flagged', () => {
  const f = Tools.readCsvFile(csvFile);
  assert.equal(f.name, 'urls.csv');
  const r = Tools.sitemap(f.csv);
  assert.equal(r.count, 3); assert.deepEqual(r.invalid, []);
  assert.ok(r.xml.includes('xmlns:xhtml='));
  assert.ok(r.xml.includes('<loc>https://tools.example/blog/?a=1&amp;b=2</loc>'));
  assert.ok(r.xml.includes('hreflang="x-default" href="https://tools.example/"'));
  const bad = Tools.sitemap('example.com/page\nhttps://ok.example/');
  assert.deepEqual(bad.invalid, [{ line: 1, value: 'example.com/page' }]);
  assert.throws(() => Tools.sitemap('url,lastmod\n'), /at least one URL/);
  const t = join(tmp, 'x.xls'); writeFileSync(t, 'a');
  assert.throws(() => Tools.readCsvFile(t), /\.csv or \.txt/);
  const bom = join(tmp, 'bom.csv'); writeFileSync(bom, '﻿https://a.example/\n');
  assert.equal(Tools.readCsvFile(bom).csv.startsWith('https://'), true);
});

test('hreflang: clean pair passes; broken page lists the problems', async () => {
  const ok = await Tools.hreflang(o + '/');
  assert.deepEqual(ok.problems, []); assert.equal(ok.tags.length, 3);
  assert.equal(ok.checks[0].lang, 'ar'); assert.equal(ok.checks[0].returnLink, true);
  const bad = await Tools.hreflang(o + '/blog/');
  const p = bad.problems.join('\n');
  assert.match(p, /Invalid code "english"/); assert.match(p, /No x-default/); assert.match(p, /ar alternate returns 404/);
});

test('compare fetch and RSS', async () => {
  const c = await Tools.compare(o + '/');
  assert.equal(c.rows.length, 7); assert.ok(c.rows.every((r) => r.status === 200));
  assert.deepEqual(c.diffs, []);
  const f = await Tools.rss(o + '/feed.xml');
  assert.equal(f.count, 2); assert.equal(f.items[1].title, 'تبييض الأسنان: ما الذي يجب أن تعرفه');
  assert.equal(f.items[0].link, 'https://tools.example/blog/dentist-visits/');
});

test('algorithm update links are https', () => {
  const l = Tools.links();
  assert.ok(l.updates.length >= 2 && l.updates.every((x) => x.url.startsWith('https://') && x.label));
  assert.ok(l.notBuilt.every((x) => x.label && x.note));
});

test('fixture files hold no real keys', () => {
  for (const f of ['robots.txt', 'index.html', 'feed.xml']) assert.ok(!/AIza[0-9A-Za-z_-]{30,}/.test(readFileSync(join(root, f), 'utf8')));
});

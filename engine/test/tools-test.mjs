// Tests the toolbox against a local site that serves different content to different agents and languages.
import http from 'node:http';
import { DOMParser } from 'linkedom';
import * as T from '../src/tools.js';

const PORT = 8767; const O = `http://localhost:${PORT}`;
const parse = (h) => new DOMParser().parseFromString(h, 'text/html');
const words = (n) => Array.from({ length: n }, (_, i) => 'كلمة' + i).join(' ');
const server = http.createServer((req, res) => {
  const ua = req.headers['user-agent'] || ''; const lang = req.headers['accept-language'] || ''; const p = req.url.split('?')[0];
  if (p === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /js/\n\nUser-agent: GPTBot\nDisallow: /\n'); }
  if (p === '/feed.xml') { res.writeHead(200, { 'content-type': 'application/rss+xml' }); return res.end('<rss><channel><item><title>Post one</title><link>https://x.test/1</link><pubDate>Mon, 10 Nov 2026</pubDate></item><item><title><![CDATA[Post two]]></title><link>https://x.test/2</link></item></channel></rss>'); }
  if (/PerplexityBot/.test(ua)) { res.writeHead(403); return res.end('blocked'); }
  const head = (l) => `<link rel="canonical" href="${O}${l === 'en' ? '/en/' : '/'}"><link rel="alternate" hreflang="ar" href="${O}/"><link rel="alternate" hreflang="${l === 'en' ? 'en' : 'en'}" href="${O}/en/">`;
  if (p === '/en/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(`<html lang="en"><head><title>English</title><link rel="canonical" href="${O}/en/"></head><body><h1>Hi</h1><p>${words(120)}</p></body></html>`); }
  const mobile = /Mobile/.test(ua); const bot = /Googlebot/.test(ua);
  res.writeHead(200, { 'content-type': 'text/html', vary: 'User-Agent' });
  res.end(`<html lang="${/^en/.test(lang) ? 'en' : 'ar'}"><head><title>${bot ? 'Prerendered for bots' : 'Home'}</title>${head('ar')}<meta name="viewport" content="width=device-width"><script src="/js/app.js"></script></head><body><h1>Home</h1><p>${words(mobile ? 60 : 200)}</p></body></html>`);
});
await new Promise((ok) => server.listen(PORT, 'localhost', ok));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };

const r1 = await T.robotsTest(O + '/js/app.js', { ua: 'googlebot' }); ok(!r1.allowed && r1.rule === 'Disallow: /js/', 'robots rule');
const r1b = await T.robotsTest(O + '/', { ua: 'googlebot', parse }); ok(r1b.allowed && r1b.blockedResources.includes('/js/app.js'), 'blocked resources');
const r2 = await T.aiBotAccess(O + '/', { parse }); const row = (b) => r2.rows.find((x) => x.bot === b);
ok(row('gptbot').robots === 'BLOCKED', 'gptbot robots'); ok(/server \(403\)/.test(row('perplexitybot').verdict), 'perplexity 403'); ok(row('oai-searchbot').verdict === 'OK', 'oai ok');
const r3 = T.serpPreview('عيادة النور للعلاج الطبيعي في عمان | جلسات تأهيل بعد الإصابات والعمليات الجراحية وآلام الظهر', 'short'); ok(!r3.titleOk && r3.titleShown.endsWith('…'), 'serp truncation');
const r4 = T.makeSchema('ProfessionalService', { name: 'Arsia', address: { addressLocality: 'Bethlehem' } }); ok(r4.json.address['@type'] === 'PostalAddress' && r4.recommended.includes('telephone'), 'schema');
const r5 = await T.reviewLink({ placeId: 'ChIJ123' }); ok(r5.reviewLink.endsWith('placeid=ChIJ123'), 'review link');
const r6 = T.makeSitemap('url,lastmod,alternates\nhttps://a.test/,2026-11-10,ar=https://a.test/|en=https://a.test/en/\nhttps://a.test/en/,,'); ok(r6.includes('xmlns:xhtml') && (r6.match(/<url>/g) || []).length === 2, 'sitemap');
const r7 = await T.hreflangTest(O + '/', { parse }); ok(r7.problems.some((p) => /does not link back/.test(p)) && r7.problems.some((p) => /x-default/.test(p)), 'hreflang problems');
const r8 = await T.compareFetch(O + '/', { parse }); ok(r8.diffs.some((d) => /Googlebot smartphone: title differs/.test(d)) && r8.diffs.some((d) => /Chrome mobile: \d+ words/.test(d)) && r8.diffs.some((d) => /English browser: lang differs/.test(d)), 'compare diffs');
const r9 = await T.parseFeed(O + '/feed.xml'); ok(r9.count === 2 && r9.items[1].title === 'Post two', 'rss');
const r10 = await T.renderCompare(O + '/en/', { parse }); ok(r10.error || r10.rendered.words >= 100, 'render');
server.close();
console.log('aibots:', r2.rows.map((r) => `${r.bot}=${r.verdict}`).join(' | '));
console.log('compare diffs:', r8.diffs.length, '· hreflang problems:', r7.problems.length, '· render:', r10.error || r10.verdict);
console.log(fail ? `${fail} TOOL CHECK(S) FAILED` : 'ALL TOOL CHECKS PASSED');
process.exit(fail ? 1 : 0);

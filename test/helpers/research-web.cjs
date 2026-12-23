// A small made-up internet for testing the data collector (research/): Google results, 48 clinic websites, directories, a
// hospital, social networks, PageSpeed, Open PageRank and Search Console. Test data only; no real site is contacted.
// As a module: makeResearchWeb() gives a fetch with a list of every request. As an Electron preload (-r this file, with
// SEOMENA_RESEARCH_FAKE=<log file>) it replaces the global fetch and writes the request list when the program ends.
const { fakeOpr, fakeGoogle } = require('./fake-net.cjs');

const ar = (n, what) => Array.from({ length: n }, (_, i) => `تقدم العيادة خدمة ${what} في عمان مع شرح خطوات العلاج ومدة الجلسة وما يحتاجه المريض قبل الموعد رقم ${i + 1}.`).join(' ');
const page = ({ title, h1, body, head = '', lang = 'ar' }) => `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><meta name="description" content="${title}: مواعيد سريعة وشرح واضح لخطوات العلاج والأسعار في العيادة، ويمكنك الحجز بالهاتف أو واتساب طوال أيام الأسبوع.">${head}</head><body><nav><a href="/">الرئيسية</a> <a href="/services/">الخدمات</a> <a href="/contact/">تواصل</a></nav><main><h1>${h1}</h1>${body}</main></body></html>`;

const TOPICS = { dental: 'زراعة الاسنان', physio: 'العلاج الطبيعي', derm: 'الجلدية', other: 'العيون' };
const groupOf = (q) => (/اسنان|هوليود|dent|implant/i.test(q) ? 'dental' : /طبيعي|ديسك|physio/i.test(q) ? 'physio' : /جلدي|فيلر|ليزر |derm|laser/i.test(q) ? 'derm' : 'other');
const GROUPS = Object.keys(TOPICS);
const clinicHost = (i) => `clinic${String(i).padStart(2, '0')}.example`; const PER_GROUP = 12;
const PRIVATE = '/private/report/';

/** The website of clinic i: home, services, one long page, contact, a broken link and a page robots.txt closes. */
function clinicSite(i) {
  const g = GROUPS[Math.floor((i - 1) / PER_GROUP)]; const what = TOPICS[g]; const o = `https://${clinicHost(i)}`;
  const links = `<a href="/services/">خدمات</a> <a href="/guide/">دليل المريض</a> <a href="${PRIVATE}">تقرير خاص</a> <a href="/gone/">صفحة محذوفة</a> <a href="tel:0790000${100 + i}">اتصل</a> <a href="https://wa.me/9627900001${String(i).padStart(2, '0')}">واتساب</a>`;
  return {
    '/robots.txt': { type: 'text/plain', body: i === 5 ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /private/\n\nSitemap: ${o}/sitemap.xml\n`, status: i === 6 ? 503 : 200 },
    '/sitemap.xml': { type: 'application/xml', body: `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/services/', '/guide/', '/contact/'].map((p) => `<url><loc>${o}${p}</loc></url>`).join('')}</urlset>` },
    '/': { body: page({ title: `عيادة رقم ${i} | ${what} في عمان`, h1: `عيادة ${what} رقم ${i}`, body: `<p>${ar(30, what)}</p>${links}` }) },
    '/services/': { body: page({ title: `خدمات عيادة رقم ${i} في عمان`, h1: `خدمات ${what}`, body: `<p>${ar(8 + i, what)}</p><h2>كم مدة الجلسة؟</h2><p>${ar(4, what)}</p>` }) },
    '/guide/': { body: page({ title: `دليل ${what} رقم ${i}`, h1: `دليل ${what}`, body: `<p>${ar(40, what)}</p><h2>كم السعر؟</h2><p>السعر 45 دينار للجلسة. ${ar(6, what)}</p>` }) },
    '/contact/': { body: page({ title: `تواصل مع عيادة رقم ${i}`, h1: 'تواصل معنا', body: `<p>شارع الملكة رانيا، عمان. الهاتف 079 000 0${100 + i}.</p><script src="/private/part.js"></script><script src="/open.js"></script>` }) },
    '/open.js': { type: 'text/javascript', body: 'document.title += " *"' }, '/private/part.js': { type: 'text/javascript', body: '1' },
    [PRIVATE]: { body: page({ title: 'خاص', h1: 'خاص', body: '<p>خاص</p>' }) },
  };
}
const single = (title, words = 20) => ({ '/robots.txt': { type: 'text/plain', body: 'User-agent: *\nDisallow: /admin/\n' }, '*': { body: page({ title, h1: title, body: `<p>${ar(words, title)}</p>` }) } });

// In every group the first six clinics stand high (places 2 and 4), the other six low (7, 8 and 10).
function organicFor(q) {
  const g = groupOf(q); const start = GROUPS.indexOf(g) * PER_GROUP; const h = [...q].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const e = encodeURIComponent(q);
  const high = (k) => `https://${clinicHost(start + 1 + ((h + k) % 6))}`; const low = (k) => `https://${clinicHost(start + 7 + ((h + k) % 6))}`;
  return [`https://jordan.vezeeta.com/ar/${g}?q=${e}`, `${high(0)}/`, `https://www.facebook.com/${g}.clinic/posts/${h % 1000}`, `${high(1)}/services/`, `https://tebcan.com/ar/${g}`, 'https://www.big-hospital.example/departments/' + g, `${low(0)}/guide/`, `${low(1)}/`, `https://www.instagram.com/${g}.jo/`, `${low(2)}/services/`]
    .map((link, i) => ({ title: `${q} | نتيجة ${i + 1}`, link, snippet: 'وصف قصير', position: i + 1 }));
}

function makeResearchWeb({ serperKey = '', refuseSerper = false, locationName = 'Amman, Jordan' } = {}) {
  const sites = { 'jordan.vezeeta.com': single('دليل الاطباء'), 'tebcan.com': single('دليل العيادات'), 'big-hospital.example': single('مستشفى كبير') };
  for (let i = 1; i <= 4 * PER_GROUP; i++) sites[clinicHost(i)] = clinicSite(i);
  sites['clinic07-new.example'] = clinicSite(7);
  const requests = [];
  const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  async function web(input, init = {}) {
    const url = typeof input === 'string' ? input : input.url || String(input); const u = new URL(url); const method = (init.method || 'GET').toUpperCase();
    if (init.signal && init.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    requests.push({ url: url.replace(/key=[^&]+/, 'key=…'), method, at: performance.now(), agent: (init.headers || {})['user-agent'] || '', body: u.host === 'google.serper.dev' ? JSON.parse(init.body) : undefined });
    const fault = process.env.SEOMENA_RESEARCH_FAULT || ''; // for the end-to-end test: 'serper' = only 12 searches work, 'websites' = no website answers
    if (fault === 'websites' && /\.example$/.test(u.hostname)) throw new TypeError('fetch failed');
    if (u.host === 'google.serper.dev') {
      if (fault === 'serper' && requests.filter((r) => r.url.includes('serper')).length > 12) return json({ message: 'Internal error' }, 500);
      const k = (init.headers || {})['x-api-key'];
      if (refuseSerper || (serperKey && k !== serperKey)) return json({ message: 'Unauthorized. ' + k, statusCode: 403 }, 403);
      const b = JSON.parse(init.body);
      if (b.location && b.location !== locationName) return json({ message: 'Invalid location parameter', statusCode: 400 }, 400);
      return json({ searchParameters: { q: b.q, gl: b.gl, hl: b.hl, type: 'search', engine: 'google', ...(b.location ? { location: b.location } : {}) }, organic: organicFor(b.q), peopleAlsoAsk: [{ question: `كم سعر ${b.q}؟` }], relatedSearches: [{ query: `${b.q} اسعار` }], credits: 1 });
    }
    if (u.host === 'api.openai.com') { const q = JSON.parse(init.body); return json({ model: 'gpt-4.1-mini-2025-04-14', output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: `جواب عن: ${q.input}`, annotations: [{ url: 'https://c01.clinic.example/' }] }] }], usage: { input_tokens: 300, output_tokens: 200 }, echo: (init.headers || {}).authorization }); }
    if (u.host === 'openpagerank.keywordseverywhere.com') return json(fakeOpr(JSON.parse(init.body)));
    if (u.host === 'oauth2.googleapis.com' || u.pathname.startsWith('/webmasters/')) return fakeGoogle(url, init) || json({ error: { message: 'unexpected' } }, 400);
    if (u.host === 'www.googleapis.com' && u.pathname.endsWith('/runPagespeed')) {
      const metric = (v, s) => ({ score: s, numericValue: v, displayValue: String(v), details: { type: 'table', items: Array(50).fill({ long: 'x'.repeat(200) }) } });
      return json({ id: u.searchParams.get('url'), analysisUTCTimestamp: '2026-12-23T18:00:00Z', loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3100, category: 'AVERAGE' } }, overall_category: 'AVERAGE' },
        lighthouseResult: { lighthouseVersion: '13.3.0', fetchTime: '2026-12-23T18:00:00Z', finalDisplayedUrl: u.searchParams.get('url'), configSettings: { formFactor: 'mobile' }, categories: { performance: { score: 0.62 }, seo: { score: 0.92 }, accessibility: { score: 0.8 }, 'best-practices': { score: 0.9 } }, audits: { 'largest-contentful-paint': metric(4300, 0.4), 'cumulative-layout-shift': metric(0.05, 0.99), 'total-blocking-time': metric(250, 0.8), 'first-contentful-paint': metric(1900, 0.85), 'speed-index': metric(4000, 0.8), 'final-screenshot': { score: null, details: { data: 'data:image/jpeg;base64,' + 'A'.repeat(5000) } } } } });
    }
    if (u.host === 'www.gstatic.com') return new Response(null, { status: 204 }); // is this computer online?
    const host = u.hostname.replace(/^www\./, ''); const site = sites[host];
    if (!site) throw new TypeError('fetch failed: unknown host ' + u.hostname);
    if (host === clinicHost(7) && u.pathname !== '/robots.txt') { const r = await web(url.replace(u.host, 'clinic07-new.example'), init); Object.defineProperty(r, 'url', { value: url.replace(u.host, 'clinic07-new.example') }); return r; }
    if (u.protocol === 'http:') return new Response('', { status: 301, headers: { location: 'https://' + u.host + u.pathname } });
    if (u.hostname.startsWith('www.') && /^clinic/.test(host)) return new Response('', { status: 301, headers: { location: 'https://' + host + u.pathname } });
    const p = site[u.pathname] || (site['*'] && u.pathname !== '/robots.txt' && !/seomena-check|sitemap|llms/.test(u.pathname) ? site['*'] : null);
    if (!p) return new Response(method === 'HEAD' ? null : '<h1>404</h1>', { status: 404, headers: { 'content-type': 'text/html' } });
    return new Response(method === 'HEAD' ? null : p.body, { status: p.status || 200, headers: { 'content-type': (p.type || 'text/html') + '; charset=utf-8' } });
  }
  return { fetch: web, requests, sites, PRIVATE, clinicHost };
}
module.exports = { makeResearchWeb };

if (process.env.SEOMENA_RESEARCH_FAKE && process.versions.electron) {
  const { isMainThread, threadId } = require('node:worker_threads'); const w = makeResearchWeb({ serperKey: process.env.SEOMENA_RESEARCH_FAKE_SERPER || '' });
  globalThis.fetch = w.fetch;
  // The hidden browser windows get their pages from the same made-up internet.
  if (isMainThread) require('electron').app.on('session-created', (s) => { for (const p of ['https', 'http']) s.protocol.handle(p, (r) => w.fetch(r.url, { headers: { 'user-agent': 'browser ' + r.headers.get('user-agent') } })); });
  // Every audit runs in a thread of its own and writes its own list of requests next to the main one.
  process.on('exit', () => require('node:fs').writeFileSync(process.env.SEOMENA_RESEARCH_FAKE + (isMainThread ? '' : `.${process.pid}-${threadId}`), JSON.stringify(w.requests)));
}

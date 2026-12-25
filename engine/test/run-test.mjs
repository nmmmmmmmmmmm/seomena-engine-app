// Local test: serves a small mock clinic website with known problems, audits it, and checks the findings.
import http from 'node:http';
import { DOMParser } from 'linkedom';
import { writeFileSync, mkdirSync } from 'node:fs';
import { runAudit, summarize } from '../src/engine.js';
import { renderReport } from '../src/report.js';

const PORT = 8765; const O = `http://localhost:${PORT}`;
const arText = (n) => Array.from({ length: n }, (_, i) => `العلاج الطبيعي يساعد المريض على استعادة الحركة وتخفيف الألم بعد الإصابة رقم ${i + 1}.`).join(' ');
const page = ({ lang = 'ar', title, desc, h1 = [], body = '', head = '', viewport = true }) => `<!doctype html><html lang="${lang}"${lang === 'ar' ? ' dir="rtl"' : ''}><head><meta charset="utf-8">${viewport ? '<meta name="viewport" content="width=device-width, initial-scale=1">' : ''}${title ? `<title>${title}</title>` : ''}${desc ? `<meta name="description" content="${desc}">` : ''}${head}</head><body><nav><a href="/">الرئيسية</a> <a href="/services/">الخدمات</a> <a href="/about">من نحن</a> <a href="/contact/">تواصل</a></nav><main>${h1.map((h) => `<h1>${h}</h1>`).join('')}${body}</main><footer>© عيادة النور</footer></body></html>`;
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const routes = {
  '/robots.txt': ['text/plain', `User-agent: *\nDisallow: /private/\nDisallow: /js-private/\n\nUser-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /\n\nSitemap: ${O}/sitemap.xml\n`],
  '/sitemap.xml': ['application/xml', `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/services/', '/about/', '/contact/', '/blog/first-visit/', '/private/x/', '/orphan/'].map((p) => `<url><loc>${O}${p}</loc></url>`).join('')}</urlset>`],
  '/': ['text/html', page({ title: 'عيادة النور للعلاج الطبيعي في عمان | جلسات وتأهيل', desc: 'عيادة النور للعلاج الطبيعي في عمان: جلسات تأهيل بعد الإصابات والعمليات، علاج آلام الظهر والرقبة، ومواعيد سريعة في مرج الحمام.', h1: ['عيادة النور للعلاج الطبيعي'],
    head: ld({ '@context': 'https://schema.org', '@type': 'MedicalClinic', name: 'عيادة النور', telephone: '+962791234567', address: { '@type': 'PostalAddress', addressLocality: 'Amman' } }),
    body: `<script src="/js-private/app.js"></script><p>${arText(30)}</p><img src="/a.jpg"><img src="/b.jpg" alt=""><img src="/c.jpg" alt="غرفة العلاج" width="400" height="300"><a href="tel:0791234567">اتصل</a> <a href="/blog/first-visit/">مقال</a> <a href="/missing-page/">رابط معطل</a> <a href="/old-page">صفحة قديمة</a> <a href="/old-offer">عرض قديم</a> <a href="https://example.org/">خارجي</a> <a href="/private/x/">خاص</a>` })],
  '/services/': ['text/html', page({ title: 'من نحن | عيادة النور', h1: ['خدماتنا', 'خدمات أخرى'], body: '<p>نقدم جلسات علاج طبيعي وتأهيل بعد الإصابات والعمليات، ونضع لكل مراجع خطة تناسب حالته ونتابعها معه حتى يعود إلى نشاطه.</p>' })],
  '/about/': ['text/html', page({ lang: 'en', title: 'من نحن | عيادة النور', desc: 'قصير', h1: ['من نحن'], head: '<meta name="robots" content="noindex,follow">', body: `<p>${arText(8)}</p>` })],
  '/contact/': ['text/html', page({ viewport: false, title: 'تواصل معنا | عيادة النور للعلاج الطبيعي في عمان', desc: 'تواصل مع عيادة النور للعلاج الطبيعي في عمان عبر الهاتف أو واتساب، واحجز موعدك بسهولة في فرعنا في مرج الحمام اليوم.', h1: ['تواصل معنا'],
    body: '<iframe src="https://www.google.com/maps/embed?pb=xyz"></iframe><a href="https://wa.me/962799999999">واتساب</a> <a href="/services">الخدمات</a>' })],
  '/blog/first-visit/': ['text/html', page({ title: 'ماذا يحدث في أول جلسة علاج طبيعي؟ دليل المريض', desc: 'ماذا يحدث في أول جلسة علاج طبيعي؟ تعرّف على خطوات التقييم والتمارين والمدة والسعر قبل زيارتك الأولى لعيادة العلاج الطبيعي في عمان.', h1: ['ماذا يحدث في أول جلسة علاج طبيعي؟'],
    head: ld({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: 'أول جلسة' }, { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'كم مدة الجلسة؟', acceptedAnswer: { '@type': 'Answer', text: '45 دقيقة' } }] }] }),
    body: `<h2>كم مدة الجلسة؟</h2><p>${arText(25)}</p><h2>هل الجلسة مؤلمة؟</h2><p>${arText(20)}</p><h2>ماذا ألبس؟</h2><p>${arText(10)}</p>` })],
  '/private/x/': ['text/html', page({ title: 'خاص', h1: ['خاص'] })],
  '/orphan/': ['text/html', page({ title: 'من نحن | عيادة النور', h1: ['صفحة يتيمة'] })],
};
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  if (/^\/(old-page|old-offer|about|services)$/.test(p)) { res.writeHead(301, { location: p === '/old-page' ? '/about/' : p === '/old-offer' ? '/services/' : p + '/' }); return res.end(); }
  const r = routes[p];
  if (!r) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>404</h1>'); }
  res.writeHead(200, { 'content-type': r[0] + '; charset=utf-8' }); res.end(req.method === 'HEAD' ? undefined : r[1]);
});
await new Promise((ok) => server.listen(PORT, 'localhost', ok));
const env = { runtime: 'node', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), log: () => {} };
const R = await runAudit({ url: O + '/', maxPages: 20, psi: false, delay: 0 }, env);
server.close();

const ids = new Set(R.issues.map((i) => i.id));
const expect = { yes: ['not_https', 'ai_bots_blocked', 'title_duplicate', 'desc_missing', 'h1_multiple', 'empty_pages', 'thin_content', 'noindex', 'lang_mismatch', 'no_viewport', 'img_alt', 'schema_incomplete', 'no_sameas', 'broken_links', 'redirect_links', 'no_author', 'few_pages', 'no_llms', 'orphan_pages', 'resources_blocked'],
  no: ['no_blog', 'no_hreflang', 'slow_server', 'pages_unchecked', 'no_whatsapp', 'no_tel', 'no_map', 'no_faq', 'sitemap_missing', 'robots_missing', 'soft_404', 'robots_blocks_all'] };
let fail = 0;
for (const id of expect.yes) if (!ids.has(id)) { fail++; console.log('MISSING expected issue:', id); }
for (const id of expect.no) if (ids.has(id)) { fail++; console.log('UNEXPECTED issue:', id); }
const crawled = R.pages.map((p) => new URL(p.url).pathname);
if (crawled.includes('/private/x/')) { fail++; console.log('Crawled a robots-disallowed page'); }
if (!R.robots.trainingBlocked.includes('gptbot')) { fail++; console.log('GPTBot block not detected'); }
const broken = R.linkCheck.broken.map((b) => new URL(b.to).pathname);
if (!broken.includes('/missing-page/')) { fail++; console.log('Broken link not found'); }
mkdirSync('test/out', { recursive: true });
writeFileSync('test/out/result.json', JSON.stringify(R, null, 2));
writeFileSync('test/out/report.html', renderReport(R, {}));
writeFileSync('test/out/mini.html', renderReport(R, { mini: true, brand: { whatsapp: '962790000000' } }));
const s = summarize(R);
console.log('crawled:', crawled.join(' '));
console.log('scores:', JSON.stringify(s.scores), 'grade', s.grade);
console.log('issues:', R.issues.map((i) => `${i.id}(${i.sev}${i.scope === 'page' ? ':' + i.count : ''})`).join(' '));
console.log('entity:', JSON.stringify(R.entity));
console.log('links:', JSON.stringify(R.linkCheck));
console.log(fail ? `\n${fail} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exit(fail ? 1 : 0);

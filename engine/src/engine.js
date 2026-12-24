// SEO MENA Engine — website audit core (v2, formerly Bayyen Engine)
// Runs in Node 18+ (cli.mjs, with linkedom) or inside a browser page (dist/seomena-browser.js).
// Same-site crawl → technical, on-page, content, local & trust, AI-readiness and GEO (research-based AI-citation) checks → PageSpeed → scores 0–100.
import { SeoGeo } from './geo.js';
import { bodyText } from './decode.js';
export const VERSION = '2.1.0';

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SKIP_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|pdf|zip|rar|7z|gz|mp4|mov|avi|webm|mp3|wav|ogg|css|js|mjs|json|xml|txt|rss|atom|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?|csv|apk|exe|dmg)$/i;
const SKIP_PATH = /\/(wp-admin|wp-login\.php|wp-json|xmlrpc\.php|feed|cart|checkout|my-account|cdn-cgi|wp-content|wp-includes)(\/|$)/i;
const UTILITY = /(contact|privacy|policy|terms|cookie|cart|checkout|account|login|register|thank|sitemap|اتصل|تواصل|سياسة|الشروط|شكرا)/i;
const TRACKING = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'msclkid'];
// AI search / answer crawlers: blocking these keeps a site out of AI answers.
const AI_SEARCH_BOTS = ['oai-searchbot', 'chatgpt-user', 'perplexitybot', 'perplexity-user', 'claude-searchbot', 'claude-user', 'bingbot'];
// Training-only crawlers: blocking them is a business choice, reported as information.
const AI_TRAINING_BOTS = ['gptbot', 'claudebot', 'google-extended', 'ccbot', 'applebot-extended'];
const LOCAL_TYPES = new Set(['LocalBusiness', 'MedicalBusiness', 'MedicalClinic', 'Dentist', 'Physician', 'Hospital', 'Pharmacy', 'Physiotherapy', 'Optician', 'DiagnosticLab', 'MedicalOrganization', 'HealthAndBeautyBusiness', 'BeautySalon', 'HairSalon', 'NailSalon', 'DaySpa', 'HealthClub', 'ExerciseGym', 'SportsActivityLocation', 'Restaurant', 'CafeOrCoffeeShop', 'FoodEstablishment', 'Bakery', 'BarOrPub', 'FastFoodRestaurant', 'IceCreamShop', 'Store', 'ClothingStore', 'ElectronicsStore', 'FurnitureStore', 'HomeGoodsStore', 'JewelryStore', 'GroceryStore', 'AutoRepair', 'AutomotiveBusiness', 'AutoDealer', 'RealEstateAgent', 'LegalService', 'Attorney', 'Notary', 'AccountingService', 'FinancialService', 'InsuranceAgency', 'ProfessionalService', 'HomeAndConstructionBusiness', 'GeneralContractor', 'Electrician', 'Plumber', 'HVACBusiness', 'RoofingContractor', 'HousePainter', 'Locksmith', 'MovingCompany', 'LodgingBusiness', 'Hotel', 'Hostel', 'Resort', 'BedAndBreakfast', 'TravelAgency', 'School', 'Preschool', 'ChildCare', 'EmploymentAgency', 'EntertainmentBusiness', 'VeterinaryCare', 'DryCleaningOrLaundry', 'ShoppingCenter']);
const ORG_TYPES = new Set(['Organization', 'Corporation', 'NGO', 'EducationalOrganization', 'CollegeOrUniversity', 'GovernmentOrganization', 'OnlineBusiness']);
const isLocalType = (t) => LOCAL_TYPES.has(t) || /(Business|Clinic|Store|Shop|Restaurant|Hotel|Agency)$/.test(t);
const JO_PHONE = /(?:\+|00)?962[\s-]?7[789](?:[\s-]?\d){7}|(?<!\d)07[789](?:[\s-]?\d){7}(?!\d)|(?<!\d)06[\s-]?\d{7}(?!\d)/g;
const Q_EN = /^(what|how|why|when|where|which|who|can|do|does|is|are|should|will)\b/i;
const Q_AR = /^(ما|ماذا|كيف|لماذا|لما|هل|متى|أين|اين|كم|أي|ايش|شو|مين)\s/;
const isQuestion = (t) => /[?؟]\s*$/.test(t) || Q_EN.test(t) || Q_AR.test(t);

export function cleanUrl(href, base) {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    for (const p of TRACKING) u.searchParams.delete(p);
    return u.toString();
  } catch (e) { return null; }
}
const keyOf = (s) => {
  try { const x = new URL(s); return x.host.replace(/^www\./, '').toLowerCase() + (x.pathname.replace(/\/+$/, '') || '/') + x.search; } catch (e) { return s; }
};
const sameSite = (a, b) => a.replace(/^www\./, '').toLowerCase() === b.replace(/^www\./, '').toLowerCase();
const normPhone = (s) => { const d = String(s).replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : null; };
const textOf = (el) => (el && el.textContent ? el.textContent : '').replace(/\s+/g, ' ').trim();
const attr = (el, n) => (el ? el.getAttribute(n) || '' : '');
const relHas = (el, v) => (el.getAttribute('rel') || '').toLowerCase().split(/\s+/).includes(v);
function metaContent(doc, key, by = 'name') {
  const k = key.toLowerCase();
  for (const m of Array.from(doc.querySelectorAll('meta'))) if ((m.getAttribute(by) || '').toLowerCase() === k) return (m.getAttribute('content') || '').trim();
  return null;
}

async function fetchPage(url, env, { method = 'GET', timeout = 20000, manual = false } = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
  const onCancel = ctrl && env.signal ? () => ctrl.abort() : null;
  if (onCancel) { if (env.signal.aborted) ctrl.abort(); else env.signal.addEventListener('abort', onCancel, { once: true }); }
  const t0 = now();
  try {
    const init = { method, redirect: manual ? 'manual' : 'follow', headers: env.headers || {} };
    if (ctrl) init.signal = ctrl.signal;
    if (env.runtime === 'browser') { init.credentials = 'omit'; init.cache = 'no-store'; }
    const res = await fetch(url, init);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isHtml = ct.includes('text/html') || ct.includes('application/xhtml');
    let body = '';
    if (method === 'GET' && (isHtml || ct.includes('xml') || ct.includes('text/plain'))) body = await bodyText(res);
    return { url, finalUrl: res.url || url, status: res.status, redirected: !!res.redirected, ct, isHtml, body, ms: Math.round(now() - t0), bytes: body.length, xrobots: res.headers.get('x-robots-tag') || '', location: res.headers.get('location') || '' };
  } catch (e) {
    return { url, finalUrl: url, status: 0, redirected: false, ct: '', isHtml: false, body: '', ms: Math.round(now() - t0), error: e && e.name === 'AbortError' ? 'timeout' : String((e && e.message) || e).slice(0, 120) };
  } finally { if (timer) clearTimeout(timer); if (onCancel) env.signal.removeEventListener('abort', onCancel); }
}

// ---------- robots.txt ----------
/** One spelling for an address, so a rule matches however it was written (RFC 9309, 2.2.2): Arabic and other letters outside
 *  ASCII as %XX in capitals, and %XX of plain letters, digits, - . _ ~ as the character itself. */
export const samePath = (p) => String(p).replace(/[^\x00-\x7f]+/g, (s) => { try { return encodeURIComponent(s); } catch (e) { return s; } })
  .replace(/%[0-9a-f]{2}/gi, (x) => { const c = String.fromCharCode(parseInt(x.slice(1), 16)); return /[A-Za-z0-9._~-]/.test(c) ? c : x.toUpperCase(); });
function ruleRe(p) {
  const end = p.endsWith('$');
  const body = (end ? p.slice(0, -1) : p).split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (end ? '$' : ''));
}
export function parseRobots(txt) {
  const groups = []; const sitemaps = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase(); const v = m[2].trim();
    if (k === 'sitemap') { if (v) sitemaps.push(v); continue; }
    if (k === 'user-agent') { if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); continue; }
    if ((k === 'disallow' || k === 'allow') && cur) cur.rules.push({ allow: k === 'allow', path: samePath(v), re: v ? ruleRe(samePath(v)) : null });
  }
  return { groups, sitemaps };
}
export function rulesFor(robots, agent) {
  if (!robots) return [];
  const a = agent.toLowerCase();
  const own = robots.groups.filter((g) => g.agents.includes(a));
  const use = own.length ? own : robots.groups.filter((g) => g.agents.includes('*'));
  return use.flatMap((g) => g.rules);
}
export function robotsAllowed(rules, path) {
  let best = null; const asked = samePath(path);
  for (const r of rules) {
    if (!r.re || !r.re.test(asked)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

// ---------- sitemaps ----------
async function readSitemaps(cands, guessed, env, cap = 3000) {
  const urls = new Set(); const files = []; const queue = [...cands]; let tries = 0;
  while (queue.length && tries < 14) {
    const u = queue.shift(); tries++;
    const r = await fetchPage(u, env);
    if (r.status !== 200 || !/<(urlset|sitemapindex)[\s>]/i.test(r.body)) continue;
    files.push(u);
    const locs = [...r.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
    if (/<sitemapindex[\s>]/i.test(r.body)) locs.slice(0, 12).forEach((l) => queue.push(l));
    else for (const l of locs) if (urls.size < cap) urls.add(l);
    if (guessed && files.length === 1 && !/<sitemapindex[\s>]/i.test(r.body)) break; // first guessed sitemap is enough
    if (guessed && /<sitemapindex[\s>]/i.test(r.body)) { guessed = false; queue.splice(0, queue.length, ...locs.slice(0, 12)); }
  }
  return { found: files.length > 0, files, urls: [...urls] };
}

// ---------- structured data ----------
function schemaFrom(doc) {
  const types = new Set(); const objs = []; const errors = [];
  const walk = (n, d = 0) => {
    if (!n || typeof n !== 'object' || d > 7) return;
    if (Array.isArray(n)) { n.forEach((x) => walk(x, d + 1)); return; }
    const ty = n['@type'];
    if (ty) { (Array.isArray(ty) ? ty : [ty]).forEach((x) => types.add(String(x).split(/[/:]/).pop())); objs.push(n); }
    for (const k of Object.keys(n)) if (n[k] && typeof n[k] === 'object') walk(n[k], d + 1);
  };
  for (const s of Array.from(doc.querySelectorAll('script'))) {
    if (!(s.getAttribute('type') || '').toLowerCase().includes('ld+json')) continue;
    const txt = (s.textContent || '').trim().replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '');
    if (!txt) continue;
    try { walk(JSON.parse(txt)); } catch (e) { errors.push(String(e.message).slice(0, 80)); }
  }
  for (const el of Array.from(doc.querySelectorAll('[itemtype]'))) {
    for (const x of (el.getAttribute('itemtype') || '').split(/\s+/)) { const m = x.match(/schema\.org\/([A-Za-z]+)/); if (m) types.add(m[1]); }
  }
  return { types: [...types], objs, errors };
}
const typesOf = (o) => (Array.isArray(o['@type']) ? o['@type'] : [o['@type']]).map((x) => String(x).split(/[/:]/).pop());

// ---------- one page ----------
function extractPage(doc, pageUrl, res, site) {
  const p = {};
  const u = new URL(pageUrl);
  const html = doc.documentElement;
  p.lang = attr(html, 'lang').trim();
  p.dir = attr(html, 'dir').trim().toLowerCase();
  p.title = textOf(doc.querySelector('title'));
  p.desc = metaContent(doc, 'description');
  const robotsMeta = [metaContent(doc, 'robots'), metaContent(doc, 'googlebot'), res.xrobots].filter(Boolean).join(',').toLowerCase();
  p.noindex = robotsMeta.includes('noindex');
  p.viewport = metaContent(doc, 'viewport') !== null;
  p.og = !!(metaContent(doc, 'og:title', 'property') || metaContent(doc, 'og:image', 'property'));
  const links = Array.from(doc.querySelectorAll('link'));
  const canon = links.find((l) => relHas(l, 'canonical'));
  p.canonical = canon ? cleanUrl(attr(canon, 'href'), pageUrl) : null;
  p.hreflang = links.filter((l) => relHas(l, 'alternate') && l.getAttribute('hreflang')).map((l) => (l.getAttribute('hreflang') || '').toLowerCase());
  const h1 = Array.from(doc.querySelectorAll('h1')).map(textOf).filter(Boolean);
  p.h1 = h1.slice(0, 2).map((t) => t.slice(0, 120)); p.h1n = h1.length;
  const subs = Array.from(doc.querySelectorAll('h2,h3')).map(textOf).filter(Boolean);
  p.h2n = doc.querySelectorAll('h2').length; p.subHeads = subs.length; p.qHeads = subs.filter(isQuestion).length;
  const sc = schemaFrom(doc);
  p.schema = sc.types; p.schemaErr = sc.errors.length; p._objs = sc.objs;
  p.faq = sc.types.includes('FAQPage') || sc.types.includes('QAPage') || doc.querySelectorAll('details summary').length >= 2 || p.qHeads >= 3;
  const imgs = Array.from(doc.querySelectorAll('img'));
  p.imgs = imgs.length;
  p.noAlt = imgs.filter((i) => !i.hasAttribute('alt') || (!(i.getAttribute('alt') || '').trim() && !SeoGeo.isDecorative(i))).length; // empty alt on icons / presentation images is correct
  p.noDims = imgs.filter((i) => !(i.getAttribute('width') && i.getAttribute('height'))).length;
  // links
  const internal = new Set(); const phones = new Set();
  let ext = 0, tel = 0, wa = 0, map = 0, hostMix = 0;
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = (a.getAttribute('href') || '').trim(); const low = href.toLowerCase();
    if (!href || low.startsWith('#') || low.startsWith('javascript:')) continue;
    if (low.startsWith('tel:')) { tel++; const n = normPhone(href.slice(4)); if (n) phones.add(n); continue; }
    if (low.startsWith('mailto:')) continue;
    if (/wa\.me\/|api\.whatsapp\.com|web\.whatsapp\.com|^whatsapp:/.test(low)) { wa++; const m = low.match(/(?:wa\.me\/|phone=)\+?(\d{8,15})/); if (m) { const n = normPhone(m[1]); if (n) phones.add(n); } continue; }
    if (/google\.[a-z.]+\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|g\.page\//.test(low)) map++;
    const abs = cleanUrl(href, pageUrl); if (!abs) continue;
    const h = new URL(abs).host;
    if (sameSite(h, site.host)) { if (h.toLowerCase() !== site.host.toLowerCase()) hostMix++; if (abs !== pageUrl) internal.add(abs); } else ext++;
  }
  for (const f of Array.from(doc.querySelectorAll('iframe[src]'))) if (/google\.[a-z.]+\/maps|maps\.google\./i.test(f.getAttribute('src') || '')) map++;
  p._internal = [...internal].slice(0, 400);
  const resSet = new Set();
  for (const el of Array.from(doc.querySelectorAll('script[src],link[href],img[src]'))) {
    const tag = el.tagName.toLowerCase(); if (tag === 'link' && !relHas(el, 'stylesheet')) continue;
    const abs = cleanUrl(el.getAttribute(tag === 'link' ? 'href' : 'src') || '', pageUrl); if (abs && sameSite(new URL(abs).host, site.host)) resSet.add(new URL(abs).pathname);
  }
  p._res = [...resSet].slice(0, 80);
  p.intLinks = internal.size; p.extLinks = ext; p.tel = tel; p.wa = wa; p.map = map; p.hostMix = hostMix;
  // mixed content
  p.mixed = 0;
  if (u.protocol === 'https:') {
    for (const el of Array.from(doc.querySelectorAll('img[src],script[src],iframe[src],source[src],video[src],audio[src],link[href]'))) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'link' && !relHas(el, 'stylesheet')) continue;
      if (/^http:\/\//i.test((el.getAttribute(tag === 'link' ? 'href' : 'src') || '').trim())) p.mixed++;
    }
  }
  // phones in text (before stripping)
  const fullText = textOf(doc.body || html);
  for (const m of fullText.matchAll(JO_PHONE)) { const n = normPhone(m[0]); if (n) phones.add(n); }
  for (const o of sc.objs) if (o.telephone) { const n = normPhone(o.telephone); if (n) phones.add(n); }
  p.phones = [...phones];
  // GEO (AI-citation readiness) on the untouched document
  try { p.geo = SeoGeo.page(doc, pageUrl, { html: res.body || '', schema: sc.errors.length ? sc.objs.concat([{ '@type': '__error' }]) : sc.objs, utility: UTILITY.test(safeDecode(pageUrl) + ' ' + (p.title || '')) }); } catch (e) { p.geoError = String(e.message || e).slice(0, 100); }
  // main text
  const main = doc.querySelector('main') || doc.querySelector('article');
  const root = main || doc.body || html;
  const noise = main ? 'script,style,noscript,template,svg' : 'script,style,noscript,template,svg,nav,footer,aside';
  for (const el of Array.from(root.querySelectorAll(noise))) el.remove();
  const text = textOf(root);
  p.words = text ? text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  const letters = (text.match(/\p{L}/gu) || []).length;
  const arabic = (text.match(/[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FC]/g) || []).length;
  p.ar = letters ? Math.min(1, Math.round((arabic / letters) * 100) / 100) : 0;
  const firstP = Array.from(root.querySelectorAll('p')).map(textOf).find((t) => t.length >= 60);
  p.intro = firstP ? firstP.split(' ').length : 0;
  p.lists = root.querySelectorAll('ul,ol').length; p.tables = root.querySelectorAll('table').length;
  return p;
}

// ---------- PageSpeed Insights ----------
export function psiFromJson(j, strategy = 'mobile') {
  if (!j || j.error) return { strategy, error: String((j && j.error && j.error.message) || 'no data').slice(0, 160) };
  const cat = (j.lighthouseResult && j.lighthouseResult.categories) || {};
  const au = (j.lighthouseResult && j.lighthouseResult.audits) || {};
  const fm = (j.loadingExperience && j.loadingExperience.metrics) || {};
  const sc = (k) => (cat[k] && cat[k].score != null ? Math.round(cat[k].score * 100) : null);
  const nv = (k) => (au[k] && au[k].numericValue != null ? au[k].numericValue : null);
  const pc = (k) => (fm[k] && fm[k].percentile != null ? fm[k].percentile : null);
  const fcls = pc('CUMULATIVE_LAYOUT_SHIFT_SCORE');
  return {
    strategy, performance: sc('performance'), accessibility: sc('accessibility'), bestPractices: sc('best-practices'), seo: sc('seo'),
    lcp: nv('largest-contentful-paint'), cls: nv('cumulative-layout-shift'), tbt: nv('total-blocking-time'), fcp: nv('first-contentful-paint'), si: nv('speed-index'),
    field: { lcp: pc('LARGEST_CONTENTFUL_PAINT_MS'), inp: pc('INTERACTION_TO_NEXT_PAINT'), cls: fcls == null ? null : fcls / 100, overall: (j.loadingExperience && j.loadingExperience.overall_category) || null },
  };
}
export const psiUrl = (url, key, strategy = 'mobile') => 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=' + encodeURIComponent(url) + '&strategy=' + strategy +
  ['performance', 'accessibility', 'best-practices', 'seo'].map((c) => '&category=' + c).join('') + (key ? '&key=' + encodeURIComponent(key) : '');
export async function pageSpeed(url, key, strategy = 'mobile') {
  // Google can repeat the key in an error text, and that text goes into the report.
  const clean = (m) => { let s = String(m); if (key) for (const k of new Set([key, encodeURIComponent(key)])) s = s.split(k).join('[key]'); return s.replace(/([?&]key=)[^&\s"']+/g, '$1[key]').slice(0, 160); };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 120000) : null;
  try {
    const res = await fetch(psiUrl(url, key, strategy), ctrl ? { signal: ctrl.signal } : {});
    const j = await res.json();
    if (!res.ok) return { strategy, error: clean((j && j.error && j.error.message) || 'HTTP ' + res.status) };
    const out = psiFromJson(j, strategy); return out.error ? { ...out, error: clean(out.error) } : out;
  } catch (e) {
    return { strategy, error: e && e.name === 'AbortError' ? 'timeout' : clean((e && e.message) || e) };
  } finally { if (timer) clearTimeout(timer); }
}

// ---------- the audit ----------
export async function runAudit(opts, env) {
  const o = { maxPages: 40, concurrency: 4, delay: 120, psi: true, psiKey: '', linkCheck: 40, ...opts };
  // Optional cancel: opts.signal (AbortSignal). Pending fetches are aborted and runAudit rejects with an AbortError.
  if (o.signal) env = { ...env, signal: o.signal };
  const stop = () => { if (o.signal && o.signal.aborted) { const e = new Error('Audit cancelled'); e.name = 'AbortError'; throw e; } };
  const log0 = env.log || (() => {});
  const log = (m) => { stop(); log0(m); };
  const started = new Date();
  const startUrl = cleanUrl(o.url);
  if (!startUrl) throw new Error('Invalid URL: ' + o.url);
  log('Opening ' + startUrl);
  const home = await fetchPage(startUrl, env);
  stop();
  if (!home.status) throw new Error('Could not open ' + startUrl + ' (' + (home.error || 'no response') + ')');
  const finalStart = home.finalUrl || startUrl;
  const fu = new URL(finalStart);
  const site = { start: startUrl, final: finalStart, origin: fu.origin, host: fu.host, https: fu.protocol === 'https:' };
  // robots.txt
  log('Reading robots.txt and sitemap');
  const rb = await fetchPage(site.origin + '/robots.txt', env);
  const robotsTxt = rb.status === 200 && rb.body && !rb.isHtml ? parseRobots(rb.body) : null;
  const crawlRules = rulesFor(robotsTxt, 'seomenaengine');
  const googleRules = rulesFor(robotsTxt, 'googlebot');
  const robots = {
    found: !!robotsTxt,
    blocksAll: !!robotsTxt && !robotsAllowed(googleRules, '/'),
    aiBlocked: robotsTxt ? AI_SEARCH_BOTS.filter((b) => !robotsAllowed(rulesFor(robotsTxt, b), '/')) : [],
    trainingBlocked: robotsTxt ? AI_TRAINING_BOTS.filter((b) => !robotsAllowed(rulesFor(robotsTxt, b), '/')) : [],
    sitemapListed: !!(robotsTxt && robotsTxt.sitemaps.length),
  };
  const sm = await readSitemaps(robotsTxt && robotsTxt.sitemaps.length ? robotsTxt.sitemaps : [site.origin + '/sitemap.xml', site.origin + '/sitemap_index.xml', site.origin + '/wp-sitemap.xml'], !(robotsTxt && robotsTxt.sitemaps.length), env);
  const r404 = await fetchPage(site.origin + '/seomena-check-' + Math.random().toString(36).slice(2, 9), env, { timeout: 12000 });
  const llms = await fetchPage(site.origin + '/llms.txt', env, { timeout: 12000 });
  let hostChecks = null;
  if (env.runtime === 'node') hostChecks = await checkHosts(fu, env);

  // crawl
  const toSite = (s) => { const x = new URL(s); if (sameSite(x.host, site.host)) { x.host = site.host; x.protocol = fu.protocol; } return x.toString(); };
  const okToCrawl = (s, fromSitemap) => {
    let x; try { x = new URL(s); } catch (e) { return false; }
    if (!sameSite(x.host, site.host)) return false;
    if (SKIP_EXT.test(x.pathname) || SKIP_PATH.test(x.pathname)) return false;
    if (!fromSitemap && x.search) return false;
    return robotsAllowed(crawlRules, x.pathname + x.search);
  };
  const pages = []; const seen = new Set([keyOf(finalStart)]); const queue = [finalStart]; const depth = new Map([[finalStart, 0]]);
  let sitemapAdded = false; let skipped = 0; const finals = new Set();
  while (queue.length && pages.length < o.maxPages) {
    const batch = queue.splice(0, Math.min(o.concurrency, o.maxPages - pages.length));
    log('Crawling ' + (pages.length + 1) + '–' + (pages.length + batch.length) + ' of up to ' + o.maxPages);
    const fetched = await Promise.all(batch.map(async (url) => [url, url === finalStart ? home : await fetchPage(url, env)]));
    const results = [];
    stop();
    for (const [url, r] of fetched) {
      const pg = { url, depth: depth.has(url) ? depth.get(url) : null, final: r.finalUrl, status: r.status, ms: r.ms, bytes: r.bytes || 0, redirected: url === finalStart ? false : r.redirected || r.finalUrl !== url, isHtml: r.isHtml };
      if (r.error) pg.error = r.error;
      if (!sameSite(new URL(r.finalUrl).host, site.host)) pg.offsite = true;
      const fk = keyOf(r.finalUrl);
      if (pg.redirected && finals.has(fk)) pg.dupOf = r.finalUrl; // redirect to a page we already have
      else if (r.isHtml && r.body && r.status < 400 && !pg.offsite) {
        finals.add(fk); seen.add(fk);
        try { Object.assign(pg, extractPage(env.parse(r.body), r.finalUrl, r, site)); } catch (e) { pg.parseError = String(e.message || e).slice(0, 100); }
      }
      results.push(pg);
    }
    for (const pg of results) {
      pages.push(pg);
      for (const l of pg._internal || []) {
        const t = toSite(l); const k = keyOf(t);
        if (seen.has(k)) continue;
        seen.add(k);
        if (okToCrawl(t, false)) { queue.push(t); if (pg.depth != null) depth.set(t, pg.depth + 1); } else if (!SKIP_EXT.test(new URL(t).pathname)) skipped++;
      }
    }
    if (!sitemapAdded) {
      sitemapAdded = true;
      for (const s of sm.urls) { const t = toSite(s); const k = keyOf(t); if (!seen.has(k) && okToCrawl(t, true)) { seen.add(k); queue.push(t); } }
    }
    if (o.delay) await sleep(o.delay);
  }

  // link check: internal links we did not crawl
  log('Checking internal links');
  const status = new Map();
  for (const pg of pages) { status.set(pg.url, pg); if (!status.has(keyOf(pg.url))) status.set(keyOf(pg.url), pg); }
  const targets = [];
  collect: for (const pg of pages) for (const l of pg._internal || []) {
    if (targets.length >= o.linkCheck) break collect;
    const t = toSite(l);
    if (status.has(t) || status.has(keyOf(t)) || targets.includes(t)) continue;
    const x = new URL(t); if (SKIP_EXT.test(x.pathname) || SKIP_PATH.test(x.pathname)) continue;
    targets.push(t);
  }
  const checked = [];
  for (let i = 0; i < targets.length; i += o.concurrency) {
    stop();
    const part = await Promise.all(targets.slice(i, i + o.concurrency).map(async (t) => {
      let r = await fetchPage(t, env, { method: 'HEAD', timeout: 12000 });
      if (r.status === 405 || r.status === 501 || r.status === 0) r = await fetchPage(t, env, { timeout: 15000 });
      return { url: t, status: r.status, redirected: r.redirected || (r.finalUrl && r.finalUrl !== t), error: r.error };
    }));
    part.forEach((c) => { checked.push(c); status.set(c.url, c); });
  }
  const broken = []; const brokenSeen = new Set(); let redirectLinks = 0;
  for (const pg of pages) for (const l of pg._internal || []) {
    const t = toSite(l); const s = status.get(t) || status.get(keyOf(t));
    if (!s) continue;
    if ((s.status >= 400 || (s.status === 0 && s.error !== 'timeout')) && !brokenSeen.has(t)) { brokenSeen.add(t); broken.push({ to: t, status: s.status, from: pg.url }); }
    else if (s.status && s.status < 400 && (status.get(t) ? s.redirected : s.url !== t && s.final !== t)) redirectLinks++;
  }

  // speed
  let psi = null;
  if (o.psi) { log('Running PageSpeed (mobile) — can take up to a minute'); psi = await pageSpeed(finalStart, o.psiKey); }

  stop();
  const R = {
    engine: 'SEO MENA Engine', version: VERSION, runtime: env.runtime, startedAt: started.toISOString(), durationSec: Math.round((Date.now() - started.getTime()) / 1000),
    site, robots, sitemap: { found: sm.found, files: sm.files, urls: sm.urls.length }, soft404: r404.status === 200, llms: llms.status === 200 && !llms.isHtml,
    hostChecks, crawl: { maxPages: o.maxPages, fetched: pages.length, skipped, complete: queue.length === 0 }, linkCheck: { checked: checked.length, broken, redirectLinks }, psi,
  };
  // pages in the sitemap that no crawled page links to (only reliable when the whole site was crawled)
  const linked = new Set(pages.flatMap((pg) => (pg._internal || []).map((l) => keyOf(toSite(l)))));
  R.orphans = queue.length === 0 ? sm.urls.map(toSite).filter((u) => sameSite(new URL(u).host, site.host) && keyOf(u) !== keyOf(finalStart) && !linked.has(keyOf(u))).slice(0, 50) : [];
  // scripts, styles and images that robots.txt hides from Google
  const blockedRes = new Set();
  for (const pg of pages) for (const r of pg._res || []) if (!robotsAllowed(googleRules, r)) blockedRes.add(r);
  R.blockedResources = [...blockedRes].slice(0, 30);
  R.entity = entityFrom(pages);
  R.pages = pages.map((pg) => { const c = { ...pg }; delete c._internal; delete c._objs; delete c._res; return c; });
  analyze(R, pages);
  log('Done');
  return R;
}

async function checkHosts(fu, env) {
  const out = {};
  if (fu.protocol === 'https:') {
    const r = await fetchPage('http://' + fu.host + '/', env, { manual: true, timeout: 12000 });
    out.httpStatus = r.status; out.httpRedirects = r.status >= 300 && r.status < 400 && /^https:/i.test(r.location || '');
  }
  const alt = fu.host.startsWith('www.') ? fu.host.slice(4) : 'www.' + fu.host;
  const r2 = await fetchPage(fu.protocol + '//' + alt + '/', env, { manual: true, timeout: 12000 });
  out.altHost = alt; out.altStatus = r2.status; out.altRedirects = r2.status >= 300 && r2.status < 400;
  return out;
}

function entityFrom(pages) {
  const all = pages.flatMap((p) => p._objs || []);
  const local = all.find((o) => typesOf(o).some(isLocalType));
  const org = all.find((o) => typesOf(o).some((t) => ORG_TYPES.has(t)));
  const e = local || org;
  if (!e) return { found: false };
  const has = (k) => e[k] != null && e[k] !== '' && !(Array.isArray(e[k]) && !e[k].length);
  const sameAs = all.filter((o) => typesOf(o).some((t) => isLocalType(t) || ORG_TYPES.has(t))).flatMap((o) => (Array.isArray(o.sameAs) ? o.sameAs : o.sameAs ? [o.sameAs] : []));
  return {
    found: true, local: !!local, types: typesOf(e), name: typeof e.name === 'string' ? e.name.slice(0, 80) : '',
    telephone: has('telephone'), address: has('address'), geo: has('geo'), hours: has('openingHours') || has('openingHoursSpecification'),
    image: has('image') || has('logo'), url: has('url'), priceRange: has('priceRange'), sameAs: [...new Set(sameAs)].length,
  };
}

// ---------- rules ----------
export const RULES = {
  // technical
  not_https: ['tech', 'critical', 'site', 2, 'Site is not served over HTTPS', 'الموقع لا يعمل عبر HTTPS (اتصال غير آمن)', 'Install an SSL certificate and redirect all http:// addresses to https://.', 'فعّل شهادة SSL وحوّل جميع روابط http إلى https.'],
  http_no_redirect: ['tech', 'high', 'site', 1, 'The http:// version does not redirect to https://', 'نسخة http لا تتحول تلقائياً إلى https', 'Add a permanent 301 redirect from http to https.', 'أضف تحويلاً دائماً 301 من http إلى https.'],
  host_duplicate: ['tech', 'medium', 'site', 1, 'Both {x} and {y} open the site (duplicate versions)', 'الموقع يفتح بنسختين ({x} و{y}) مما يكرر المحتوى', 'Redirect one version to the other with a 301 and use one version in all links.', 'حوّل إحدى النسختين إلى الأخرى بتحويل 301 واستخدم نسخة واحدة في كل الروابط.'],
  robots_missing: ['tech', 'low', 'site', 1, 'No robots.txt file', 'لا يوجد ملف robots.txt', 'Add a robots.txt that allows crawling and lists the sitemap.', 'أضف ملف robots.txt يسمح بالزحف ويذكر رابط خريطة الموقع.'],
  robots_blocks_all: ['tech', 'critical', 'site', 1, 'robots.txt blocks Google from the whole site', 'ملف robots.txt يمنع جوجل من الموقع بالكامل', 'Remove "Disallow: /" for Googlebot and all user agents.', 'احذف السطر Disallow: / الخاص بجوجل وبقية الزواحف.'],
  sitemap_missing: ['tech', 'high', 'site', 1, 'No XML sitemap found', 'لا توجد خريطة موقع XML', 'Create sitemap.xml (e.g., with your SEO plugin) and submit it in Google Search Console.', 'أنشئ ملف sitemap.xml (مثلاً عبر إضافة السيو) وأرسله في Google Search Console.'],
  sitemap_not_in_robots: ['tech', 'low', 'site', 1, 'The sitemap is not listed in robots.txt', 'خريطة الموقع غير مذكورة في ملف robots.txt', 'Add a "Sitemap: https://…/sitemap.xml" line to robots.txt.', 'أضف سطر Sitemap مع رابط الخريطة إلى ملف robots.txt.'],
  soft_404: ['tech', 'medium', 'site', 2, 'Missing pages return status 200 instead of 404 (soft 404)', 'الصفحات غير الموجودة تعطي حالة 200 بدل 404', 'Make the server return a real 404 status for unknown addresses.', 'اجعل الخادم يعيد حالة 404 حقيقية للروابط غير الموجودة.'],
  pages_error: ['tech', 'high', 'page', 1, 'Pages that return errors (4xx/5xx)', 'صفحات تعطي أخطاء (4xx/5xx)', 'Fix or redirect these addresses and update links that point to them.', 'أصلح هذه الروابط أو حوّلها، وحدّث الروابط التي تشير إليها.'],
  broken_links: ['tech', 'high', 'site', 1, 'Internal links to broken pages ({x})', 'روابط داخلية تشير إلى صفحات معطلة ({x})', 'Update or remove the broken links.', 'حدّث الروابط المعطلة أو احذفها.'],
  redirect_links: ['tech', 'low', 'site', 1, 'Internal links that pass through redirects ({x})', 'روابط داخلية تمر عبر تحويلات ({x})', 'Link straight to the final address.', 'اربط مباشرة بالعنوان النهائي للصفحة.'],
  noindex: ['tech', 'medium', 'page', 1, 'Pages hidden from Google with noindex', 'صفحات ممنوعة من الظهور في جوجل (noindex)', 'Remove noindex from every page that should appear in search.', 'احذف noindex من كل صفحة يجب أن تظهر في البحث.'],
  canonical_missing: ['tech', 'low', 'page', 1, 'Pages without a canonical tag', 'صفحات بدون وسم canonical', 'Add a self-referencing canonical tag to each page.', 'أضف وسم canonical يشير إلى الصفحة نفسها.'],
  canonical_cross: ['tech', 'high', 'page', 1, 'Canonical tag points to another domain', 'وسم canonical يشير إلى نطاق آخر', "Point canonical tags to this site's own addresses.", 'اجعل وسم canonical يشير إلى روابط موقعك نفسه.'],
  slow_server: ['tech', 'medium', 'page', 2, 'Slow server response (over 1.5 seconds)', 'استجابة الخادم بطيئة (أكثر من 1.5 ثانية)', 'Turn on caching, use better hosting and remove heavy plugins.', 'فعّل التخزين المؤقت (Cache) واستخدم استضافة أسرع واحذف الإضافات الثقيلة.'],
  mixed_content: ['tech', 'medium', 'page', 1, 'Insecure http:// files inside https pages', 'ملفات بروابط http غير آمنة داخل صفحات https', 'Load every image, script and style over https.', 'حمّل كل الصور والملفات عبر https.'],
  no_viewport: ['tech', 'high', 'page', 1, 'Pages missing the mobile viewport tag', 'صفحات بدون وسم viewport الخاص بالجوال', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', 'أضف <meta name="viewport" content="width=device-width, initial-scale=1">.'],
  lang_missing: ['tech', 'medium', 'page', 1, 'Pages without a language attribute (lang)', 'صفحات بدون تحديد اللغة (lang)', 'Use <html lang="ar" dir="rtl"> on Arabic pages and lang="en" on English pages.', 'استخدم <html lang="ar" dir="rtl"> للصفحات العربية وlang="en" للإنجليزية.'],
  lang_mismatch: ['tech', 'medium', 'page', 1, 'Declared language does not match the page text', 'اللغة المعلنة للصفحة لا تطابق لغة المحتوى', 'Set lang="ar" for Arabic text and lang="en" for English text.', 'اجعل lang="ar" للنص العربي وlang="en" للنص الإنجليزي.'],
  no_hreflang: ['tech', 'medium', 'site', 2, 'Arabic and English pages without hreflang tags', 'صفحات عربية وإنجليزية بدون وسوم hreflang', 'Add hreflang tags that link each Arabic page to its English version.', 'أضف وسوم hreflang تربط كل صفحة عربية بنسختها الإنجليزية.'],
  deep_pages: ['tech', 'medium', 'page', 2, 'Pages more than 3 clicks from the home page', 'صفحات تبعد أكثر من 3 نقرات عن الصفحة الرئيسية', 'Link important pages from the menu, home page or hub pages so they are 1–3 clicks away.', 'اربط الصفحات المهمة من القائمة أو الرئيسية أو صفحات المحاور لتكون على بعد 1–3 نقرات.'],
  orphan_pages: ['tech', 'medium', 'site', 1, 'Pages in the sitemap that no page links to ({x})', 'صفحات في خريطة الموقع لا يربط إليها أي رابط داخلي ({x})', 'Add internal links to these pages, or remove them from the sitemap if they are not needed.', 'أضف روابط داخلية إلى هذه الصفحات، أو احذفها من خريطة الموقع إن لم تكن مطلوبة.'],
  resources_blocked: ['tech', 'medium', 'site', 1, 'robots.txt blocks files Google needs to render pages ({x})', 'ملف robots.txt يمنع ملفات يحتاجها جوجل لعرض الصفحات ({x})', 'Allow CSS, JavaScript and image folders in robots.txt.', 'اسمح بمجلدات CSS وJavaScript والصور في ملف robots.txt.'],
  host_mixed_links: ['tech', 'low', 'page', 1, 'Internal links mix www and non-www addresses', 'الروابط الداخلية تخلط بين www وبدونها', 'Use the same host in all internal links.', 'استخدم نفس صيغة النطاق في كل الروابط الداخلية.'],
  // on-page
  title_missing: ['onpage', 'high', 'page', 1, 'Pages without a title', 'صفحات بدون عنوان (title)', 'Write a unique 30–65 character title with the main keyword and the city.', 'اكتب عنواناً فريداً (30–65 حرفاً) يتضمن الكلمة المفتاحية والمدينة.'],
  title_duplicate: ['onpage', 'medium', 'page', 1, 'Duplicate titles across pages', 'عناوين مكررة بين الصفحات', 'Give every page its own title.', 'اجعل لكل صفحة عنواناً خاصاً بها.'],
  title_length: ['onpage', 'low', 'page', 1, 'Titles too short or too long', 'عناوين قصيرة جداً أو طويلة جداً', 'Keep titles about 30–65 characters.', 'اجعل طول العنوان بين 30 و65 حرفاً تقريباً.'],
  desc_missing: ['onpage', 'medium', 'page', 1, 'Pages without a meta description', 'صفحات بدون وصف (meta description)', 'Write a 120–160 character description that makes people want to click.', 'اكتب وصفاً بين 120 و160 حرفاً يشجع على النقر.'],
  desc_duplicate: ['onpage', 'low', 'page', 1, 'Duplicate meta descriptions', 'أوصاف (meta description) مكررة', 'Write a different description for each page.', 'اكتب وصفاً مختلفاً لكل صفحة.'],
  desc_length: ['onpage', 'low', 'page', 1, 'Meta descriptions too short or too long', 'أوصاف قصيرة جداً أو طويلة جداً', 'Keep descriptions about 70–160 characters.', 'اجعل الوصف بين 70 و160 حرفاً تقريباً.'],
  h1_missing: ['onpage', 'high', 'page', 1, 'Pages without an H1 heading', 'صفحات بدون عنوان رئيسي H1', 'Add one clear H1 that says what the page is about.', 'أضف عنواناً رئيسياً واحداً H1 يوضح موضوع الصفحة.'],
  h1_multiple: ['onpage', 'low', 'page', 1, 'Pages with more than one H1', 'صفحات فيها أكثر من عنوان H1', 'Keep one H1 and use H2/H3 for sections.', 'استخدم H1 واحداً وH2/H3 للأقسام.'],
  img_alt: ['onpage', 'medium', 'page', 1, 'Images without alt text ({x})', 'صور بدون نص بديل alt ({x})', 'Describe each important image in a few words (in Arabic on Arabic pages).', 'صِف كل صورة مهمة بكلمات قليلة (بالعربية في الصفحات العربية).'],
  img_dims: ['onpage', 'low', 'page', 1, 'Images without width/height (cause layout shift)', 'صور بدون أبعاد width/height (تسبب اهتزاز الصفحة)', 'Add width and height to images.', 'أضف العرض والارتفاع للصور.'],
  og_missing: ['onpage', 'low', 'page', 1, 'No share-preview tags (og:title / og:image)', 'لا توجد وسوم معاينة المشاركة (og:title / og:image)', 'Add Open Graph tags so WhatsApp and Facebook show a proper preview.', 'أضف وسوم Open Graph لتظهر معاينة جيدة عند المشاركة في واتساب وفيسبوك.'],
  // content
  thin_content: ['content', 'medium', 'page', 3, 'Thin pages (under 300 words)', 'صفحات محتواها قليل (أقل من 300 كلمة)', "Expand key pages: who it's for, steps, prices, FAQs and proof.", 'وسّع الصفحات المهمة: لمن الخدمة، الخطوات، الأسعار، الأسئلة الشائعة، والإثباتات.'],
  few_pages: ['content', 'medium', 'site', 3, 'Few indexable pages ({x})', 'عدد الصفحات القابلة للأرشفة قليل ({x})', 'Build a page for each service and for each main question customers ask.', 'أنشئ صفحة لكل خدمة ولكل سؤال رئيسي يسأله العملاء.'],
  no_blog: ['content', 'low', 'site', 3, 'No articles / blog section', 'لا يوجد قسم مقالات', 'Publish helpful articles that answer customer questions and link to the services.', 'انشر مقالات مفيدة تجيب عن أسئلة العملاء وتربط بصفحات الخدمات.'],
  no_author: ['content', 'low', 'page', 1, 'Articles without an author', 'مقالات بدون اسم كاتب', 'Show the author, their credentials and an author page (E-E-A-T).', 'أظهر اسم الكاتب ومؤهلاته وصفحة تعريفية به.'],
  // local & trust
  no_entity_schema: ['local', 'high', 'site', 1, 'No business schema (LocalBusiness / Organization)', 'لا يوجد ترميز Schema للنشاط التجاري', 'Add LocalBusiness schema (the closest type, e.g. MedicalClinic) with name, phone, address, hours, map and profiles.', 'أضف ترميز LocalBusiness (بالنوع الأدق مثل MedicalClinic) مع الاسم والهاتف والعنوان والساعات والخريطة والحسابات.'],
  org_not_local: ['local', 'medium', 'site', 1, 'Schema uses Organization but no local business type', 'الترميز من نوع Organization فقط دون نوع نشاط محلي', 'Use a LocalBusiness subtype (e.g. Dentist, MedicalClinic, Restaurant).', 'استخدم نوعاً فرعياً من LocalBusiness (مثل Dentist أو MedicalClinic أو Restaurant).'],
  schema_incomplete: ['local', 'medium', 'site', 1, 'Business schema is missing: {x}', 'ترميز النشاط ينقصه: {x}', 'Fill the missing fields so Google and AI tools trust your details.', 'أكمل الحقول الناقصة ليثق جوجل وأدوات الذكاء الاصطناعي ببياناتك.'],
  schema_errors: ['local', 'medium', 'page', 1, 'Schema code with errors (invalid JSON-LD)', 'أكواد Schema فيها أخطاء (JSON-LD غير صالح)', "Fix the code and test it in Google's Rich Results Test.", 'صحّح الكود واختبره في أداة Rich Results Test من جوجل.'],
  no_tel: ['local', 'medium', 'site', 1, 'No click-to-call phone link', 'لا يوجد رابط اتصال مباشر بالهاتف', 'Add tel: links and a sticky call button on mobile.', 'أضف روابط tel: وزر اتصال ثابتاً على الجوال.'],
  no_whatsapp: ['local', 'medium', 'site', 1, 'No WhatsApp link', 'لا يوجد رابط واتساب', 'Add a wa.me WhatsApp button — most customers in Jordan prefer it.', 'أضف زر واتساب wa.me — أغلب العملاء في الأردن يفضّلونه.'],
  no_map: ['local', 'low', 'site', 1, 'No Google Maps link or embedded map', 'لا يوجد رابط أو خريطة من خرائط جوجل', 'Link to your Google Business Profile or embed the map on the contact page.', 'اربط بملفك على خرائط جوجل أو ضع الخريطة في صفحة التواصل.'],
  phones_many: ['local', 'low', 'site', 1, 'Many different phone numbers on the site ({x})', 'أرقام هواتف مختلفة كثيرة في الموقع ({x})', 'Use the same main number everywhere (site, Google profile, directories).', 'استخدم الرقم الرئيسي نفسه في كل مكان (الموقع، ملف جوجل، الأدلة).'],
  // AI readiness
  ai_bots_blocked: ['ai', 'high', 'site', 1, 'robots.txt blocks AI search crawlers ({x})', 'ملف robots.txt يمنع زواحف البحث بالذكاء الاصطناعي ({x})', 'Allow OAI-SearchBot, PerplexityBot and Bingbot so AI assistants can find and cite the site.', 'اسمح لزواحف مثل OAI-SearchBot وPerplexityBot وBingbot حتى تجد أدوات الذكاء الاصطناعي موقعك وتذكره.'],
  no_faq: ['ai', 'medium', 'site', 2, 'No FAQ section or FAQ schema', 'لا يوجد قسم أسئلة شائعة أو ترميز FAQ', 'Add short FAQs with direct answers on service pages. The visible text is what counts: Google ended FAQ rich results on 7 May 2026, so FAQPage code alone brings nothing extra.', 'أضف أسئلة شائعة بإجابات مباشرة في صفحات الخدمات. المهم هو النص الظاهر: أوقفت جوجل نتائج الأسئلة الشائعة المميزة في 7 أيار 2026، فلا يضيف ترميز FAQPage وحده شيئًا.'],
  no_sameas: ['ai', 'medium', 'site', 1, 'Business schema does not link your profiles (sameAs)', 'ترميز النشاط لا يربط حساباتك (sameAs)', 'List your Google profile, Facebook, Instagram, LinkedIn and directory pages in sameAs.', 'أضف روابط ملف جوجل وفيسبوك وإنستغرام ولينكدإن والأدلة في sameAs.'],
  few_questions: ['ai', 'low', 'site', 2, 'Few headings written as questions', 'قليل من العناوين مكتوبة على شكل أسئلة', 'Use the questions customers ask as H2/H3 headings and answer right below.', 'استخدم أسئلة العملاء كعناوين H2/H3 وأجب عنها مباشرة تحتها.'],
  no_llms: ['ai', 'info', 'site', 1, 'No llms.txt file (optional)', 'لا يوجد ملف llms.txt (اختياري)', 'Optional. Google says it does not use this file; a few other AI tools read it. It is not worth paid time.', 'اختياري. تقول جوجل إنها لا تستخدم هذا الملف، وتقرؤه أدوات قليلة أخرى. لا يستحق وقتًا مدفوعًا.'],
  // speed
  lcp_slow: ['speed', 'high', 'site', 2, 'Main content loads slowly on mobile (LCP {x} s)', 'المحتوى الرئيسي يتحمّل ببطء على الجوال (LCP {x} ثانية)', 'Compress the main image (WebP), preload it and cut render-blocking CSS/JS.', 'اضغط الصورة الرئيسية (WebP) وحمّلها مسبقاً وقلّل ملفات CSS/JS المعيقة.'],
  cls_high: ['speed', 'medium', 'site', 2, 'Page jumps while loading (CLS {x})', 'الصفحة تهتز أثناء التحميل (CLS {x})', 'Set image sizes and reserve space for banners and fonts.', 'حدد أبعاد الصور واحجز مساحة للبانرات والخطوط.'],
  tbt_high: ['speed', 'medium', 'site', 2, 'Heavy JavaScript slows taps and clicks (TBT {x} ms)', 'جافاسكربت ثقيل يبطئ الاستجابة للنقر (TBT {x} ms)', 'Remove unused plugins and scripts and defer the rest.', 'احذف الإضافات والسكربتات غير المستخدمة وأجّل تحميل الباقي.'],
  // GEO — research-based AI-citation readiness (GEO KDD 2024 · GEO-16 2025 · AutoGEO 2025 · Kumar & Lakkaraju 2024)
  geo_below_bar: ['geo', 'high', 'page', 3, 'Pages below the AI-citation bar (GEO-16 score under 0.70 or fewer than 12 of 16 pillars)', 'صفحات تحت حد الظهور في إجابات الذكاء الاصطناعي (درجة GEO-16 أقل من 0.70 أو أقل من 12 من 16 ركيزة)', 'Work through the weakest pillars listed for each page. In the GEO-16 study, pages above both bars were cited across AI engines 78% of the time.', 'اعمل على الركائز الأضعف المذكورة لكل صفحة. في دراسة GEO-16 ذُكرت الصفحات التي تتجاوز الحدّين في إجابات محركات الذكاء الاصطناعي بنسبة 78%.'],
  geo_no_date: ['geo', 'medium', 'page', 1, 'Content pages without an update date (on the page and in the code)', 'صفحات محتوى بدون تاريخ تحديث (ظاهر في الصفحة وفي الكود)', 'Show "Last updated" on the page and add dateModified to the schema. Freshness was the signal most linked to AI citations (r = 0.68, GEO-16).', 'أظهر "آخر تحديث" في الصفحة وأضف dateModified إلى الـSchema. الحداثة كانت الإشارة الأقوى ارتباطاً بذكر الصفحة في إجابات الذكاء الاصطناعي (r = 0.68).'],
  geo_no_sources: ['geo', 'medium', 'page', 2, 'Content pages that cite no sources', 'صفحات محتوى لا تذكر أي مصدر', 'Link 2+ credible sources and add a short Sources list. Citing sources raised visibility by about 27% in the GEO study.', 'اربط مصدرين موثوقين أو أكثر وأضف قائمة مصادر قصيرة. ذكر المصادر رفع الظهور بنحو 27% في دراسة GEO.'],
  geo_no_stats: ['geo', 'medium', 'page', 2, 'Content pages without specific numbers', 'صفحات محتوى بدون أرقام محددة', 'Replace vague claims with numbers (sessions, prices, time, results) and name the source. Adding statistics raised visibility by about 30% (GEO).', 'استبدل العبارات العامة بأرقام (جلسات، أسعار، مدة، نتائج) واذكر مصدرها. إضافة الإحصاءات رفعت الظهور بنحو 30% (GEO).'],
  geo_no_quotes: ['geo', 'low', 'page', 2, 'Long pages without an expert quote', 'صفحات طويلة بدون اقتباس من خبير', 'Add a short quote from your named expert. Quotations gave the largest gain in the GEO study (about +41%).', 'أضف اقتباساً قصيراً من خبيرك باسمه. الاقتباسات حققت أكبر تحسن في دراسة GEO (نحو 41%).'],
  geo_not_answer_first: ['geo', 'medium', 'page', 1, 'Pages that do not start with the answer', 'صفحات لا تبدأ بالإجابة', 'Open with 1–2 sentences that answer the main question with a specific fact (AutoGEO rule: conclusion first).', 'ابدأ بجملة أو جملتين تجيبان عن السؤال الرئيسي بمعلومة محددة (قاعدة AutoGEO: الخلاصة أولاً).'],
  geo_long_paragraphs: ['geo', 'low', 'page', 1, 'Paragraphs over 120 words (more than one idea each)', 'فقرات أطول من 120 كلمة (أكثر من فكرة في الفقرة)', 'Split them: one idea per paragraph under clear headings (AutoGEO rule).', 'قسّمها: فكرة واحدة لكل فقرة تحت عناوين واضحة (قاعدة AutoGEO).'],
  geo_stuffing: ['geo', 'high', 'page', 1, 'Keyword stuffing ("{x}" repeated too often)', 'حشو الكلمات المفتاحية (تكرار "{x}" بشكل مبالغ فيه)', 'Write naturally and use synonyms. Keyword stuffing lowered visibility in AI answers by about 8% (GEO).', 'اكتب بشكل طبيعي واستخدم مرادفات. حشو الكلمات خفّض الظهور في إجابات الذكاء الاصطناعي بنحو 8% (GEO).'],
  geo_promo: ['geo', 'low', 'page', 1, 'Promotional wording ("best", "#1", "guaranteed")', 'لغة ترويجية مبالغ فيها ("الأفضل"، "رقم 1"، "مضمون")', 'Use neutral, factual wording and prove claims with numbers (AutoGEO rule: neutral tone).', 'استخدم لغة محايدة وواقعية وأثبت الادعاءات بالأرقام (قاعدة AutoGEO: لغة محايدة).'],
  geo_no_author: ['geo', 'low', 'page', 1, 'Content pages with no named expert or credentials', 'صفحات محتوى بدون اسم خبير أو مؤهلاته', 'Show who wrote or reviewed the page, their credentials and a link to their profile.', 'أظهر من كتب الصفحة أو راجعها ومؤهلاته ورابطاً لصفحته التعريفية.'],
  geo_injection: ['geo', 'critical', 'page', 1, 'Text that gives instructions to AI tools (prompt injection)', 'نص يوجّه أوامر لأدوات الذكاء الاصطناعي (حقن تعليمات)', 'Remove it now. AI platforms treat it as manipulation, and it can get the site ignored or flagged.', 'احذفه فوراً. منصات الذكاء الاصطناعي تعتبره تلاعباً وقد تتجاهل الموقع أو تصنّفه كمخالف.'],
  geo_hidden_unicode: ['geo', 'critical', 'page', 1, 'Invisible Unicode characters that can carry hidden text', 'رموز Unicode غير مرئية قد تحمل نصاً مخفياً', 'Remove tag characters, direction overrides and zero-width clusters from the text and code.', 'احذف رموز Tag ورموز التحكم بالاتجاه وتجمعات الرموز صفرية العرض من النص والكود.'],
  geo_garbage: ['geo', 'high', 'page', 1, 'Strings of random symbols (pattern used to manipulate AI recommendations)', 'سلاسل رموز عشوائية (أسلوب يُستخدم للتلاعب بتوصيات الذكاء الاصطناعي)', 'Remove them. Research shows such strings can push a product up in LLM answers; engines and Google treat them as spam.', 'احذفها. أظهرت الأبحاث أن هذه السلاسل قد ترفع منتجاً في إجابات النماذج، والمحركات وجوجل تعتبرها سبام.'],
  geo_hidden_text: ['geo', 'medium', 'page', 1, 'Long hidden text that visitors cannot see', 'نص طويل مخفي لا يراه الزوار', 'Show it or delete it. Hidden text breaks Google spam policies and AI tools can read it as manipulation.', 'أظهره أو احذفه. النص المخفي مخالف لسياسات جوجل وقد تعتبره أدوات الذكاء الاصطناعي تلاعباً.'],
  psi_failed: ['speed', 'info', 'site', 1, 'Speed test could not run ({x})', 'تعذّر تشغيل اختبار السرعة ({x})', 'Run again later or add a free PageSpeed API key.', 'أعد المحاولة لاحقاً أو أضف مفتاح PageSpeed API مجانياً.'],
};
export const SEV_POINTS = { critical: 35, high: 18, medium: 9, low: 4, info: 0 };
export const WEIGHTS = { tech: 22, onpage: 15, content: 13, local: 13, ai: 12, geo: 15, speed: 10 };
const fill = (s, v) => s.replace(/\{(\w)\}/g, (_, k) => (v[k] != null ? v[k] : ''));

function analyze(R, rawPages) {
  const issues = [];
  const pages = rawPages.filter((p) => p.isHtml && p.status >= 200 && p.status < 400 && !p.offsite && !p.parseError && !p.dupOf);
  const N = Math.max(1, pages.length);
  const add = (id, affected, vars = {}, sev) => {
    const r = RULES[id]; const list = affected || [];
    const scope = r[2];
    const count = scope === 'page' ? list.length : vars.n != null ? vars.n : 1;
    if (scope === 'page' && !list.length) return;
    issues.push({ id, cat: r[0], sev: sev || r[1], scope, effort: r[3], count, share: scope === 'page' ? Math.round((list.length / N) * 100) / 100 : 1,
      vars, en: fill(r[4], vars), ar: fill(r[5], vars), fixEn: r[6], fixAr: r[7], examples: list.slice(0, 5).map((x) => (typeof x === 'string' ? x : x.url)) });
  };
  const pick = (f) => pages.filter(f).map((p) => p.url);
  const hc = R.hostChecks;
  // technical
  if (!R.site.https) add('not_https');
  if (hc && R.site.https && hc.httpStatus && !hc.httpRedirects) add('http_no_redirect');
  if (hc && hc.altStatus >= 200 && hc.altStatus < 300) add('host_duplicate', null, { x: R.site.host, y: hc.altHost });
  if (!R.robots.found) add('robots_missing');
  if (R.robots.blocksAll) add('robots_blocks_all');
  if (!R.sitemap.found) add('sitemap_missing'); else if (R.robots.found && !R.robots.sitemapListed) add('sitemap_not_in_robots');
  if (R.soft404) add('soft_404');
  const brokenTo = new Set(R.linkCheck.broken.map((b) => b.to));
  add('pages_error', rawPages.filter((p) => !p.offsite && (p.status >= 400 || p.status === 0) && !brokenTo.has(p.url)).map((p) => p.url));
  if (R.linkCheck.broken.length) issues.push(Object.assign(mk('broken_links', { x: R.linkCheck.broken.length }), { count: R.linkCheck.broken.length, examples: R.linkCheck.broken.slice(0, 5).map((b) => b.to + '  ←  ' + b.from) }));
  if (R.linkCheck.redirectLinks >= 3) issues.push(Object.assign(mk('redirect_links', { x: R.linkCheck.redirectLinks }), { count: R.linkCheck.redirectLinks }));
  add('noindex', pick((p) => p.noindex));
  add('canonical_missing', pick((p) => !p.canonical));
  add('canonical_cross', pick((p) => p.canonical && !sameSite(new URL(p.canonical).host, R.site.host)));
  add('slow_server', pick((p) => p.ms > 1500));
  add('mixed_content', pick((p) => p.mixed > 0));
  add('no_viewport', pick((p) => !p.viewport));
  add('lang_missing', pick((p) => !p.lang));
  add('lang_mismatch', pick((p) => p.lang && p.words > 50 && ((/^en/i.test(p.lang) && p.ar > 0.6) || (/^ar/i.test(p.lang) && p.ar < 0.2))));
  const arPages = pages.filter((p) => p.words > 80 && p.ar > 0.6).length; const enPages = pages.filter((p) => p.words > 80 && p.ar < 0.2).length;
  if (arPages && enPages && !pages.some((p) => p.hreflang && p.hreflang.length)) add('no_hreflang');
  add('host_mixed_links', pick((p) => p.hostMix > 0));
  add('deep_pages', pick((p) => p.depth != null && p.depth > 3));
  if (R.orphans && R.orphans.length) issues.push(Object.assign(mk('orphan_pages', { x: R.orphans.length }), { count: R.orphans.length, examples: R.orphans.slice(0, 5) }));
  if (R.blockedResources && R.blockedResources.length) issues.push(Object.assign(mk('resources_blocked', { x: R.blockedResources.length }), { count: R.blockedResources.length, examples: R.blockedResources.slice(0, 5).map((r) => R.site.origin + r) }));
  // on-page
  add('title_missing', pick((p) => !p.title));
  const dup = (field) => { const m = new Map(); pages.forEach((p) => { const v = (p[field] || '').trim().toLowerCase(); if (v) m.set(v, (m.get(v) || 0) + 1); }); return pages.filter((p) => { const v = (p[field] || '').trim().toLowerCase(); return v && m.get(v) > 1; }).map((p) => p.url); };
  add('title_duplicate', dup('title'));
  add('title_length', pick((p) => p.title && (p.title.length < 15 || p.title.length > 65)));
  add('desc_missing', pick((p) => !p.desc));
  add('desc_duplicate', dup('desc'));
  add('desc_length', pick((p) => p.desc && (p.desc.length < 70 || p.desc.length > 165)));
  add('h1_missing', pick((p) => !p.h1n));
  add('h1_multiple', pick((p) => p.h1n > 1));
  const noAlt = pages.reduce((s, p) => s + (p.noAlt || 0), 0);
  add('img_alt', pick((p) => p.noAlt > 0), { x: noAlt });
  add('img_dims', pick((p) => p.imgs && p.noDims / p.imgs > 0.5));
  add('og_missing', pick((p) => !p.og));
  // content
  add('thin_content', pages.filter((p) => !p.noindex && p.words < 300 && !UTILITY.test(safeDecode(p.url) + ' ' + (p.title || ''))).map((p) => p.url));
  const indexable = Math.max(pages.filter((p) => !p.noindex).length, R.sitemap.urls);
  if (indexable < 10) add('few_pages', null, { x: indexable });
  const ARTICLE = ['Article', 'BlogPosting', 'NewsArticle'];
  const articles = rawPages.filter((p) => (p._objs || []).some((o) => typesOf(o).some((t) => ARTICLE.includes(t))));
  const blogUrl = rawPages.some((p) => /\/(blog|articles?|news|insights|مقالات|مدونة)(\/|$)/i.test(safeDecode(p.url)));
  if (!articles.length && !blogUrl) add('no_blog');
  add('no_author', articles.filter((p) => { const arts = (p._objs || []).filter((o) => typesOf(o).some((t) => ARTICLE.includes(t))); return arts.length === 1 && !arts[0].author; }).map((p) => p.url)); // listing pages (many posts) are skipped
  // local & trust
  const E = R.entity;
  if (!E.found) add('no_entity_schema');
  else {
    if (!E.local) add('org_not_local');
    const miss = [];
    if (!E.telephone) miss.push('telephone'); if (!E.address) miss.push('address');
    if (E.local && !E.hours) miss.push('openingHours'); if (E.local && !E.geo) miss.push('geo');
    if (miss.length) add('schema_incomplete', null, { x: miss.join(', ') });
    if (!E.sameAs) add('no_sameas');
  }
  add('schema_errors', pick((p) => p.schemaErr > 0));
  if (!pages.some((p) => p.tel > 0)) add('no_tel');
  if (!pages.some((p) => p.wa > 0)) add('no_whatsapp');
  if (!pages.some((p) => p.map > 0)) add('no_map');
  const phones = new Set(pages.flatMap((p) => p.phones || []));
  if (phones.size > 3) add('phones_many', null, { x: phones.size });
  // AI readiness
  if (R.robots.aiBlocked.length) add('ai_bots_blocked', null, { x: R.robots.aiBlocked.join(', ') });
  if (!pages.some((p) => p.faq)) add('no_faq');
  const subs = pages.reduce((s, p) => s + (p.subHeads || 0), 0); const qs = pages.reduce((s, p) => s + (p.qHeads || 0), 0);
  if (subs >= 10 && qs / subs < 0.1) add('few_questions');
  if (!R.llms) add('no_llms');
  // GEO — content pages only (150+ words, not contact/privacy, indexable)
  const gp = pages.filter((p) => p.geo && p.geo.applicable && !p.noindex);
  const gpick = (f) => gp.filter(f).map((p) => p.url);
  add('geo_below_bar', gpick((p) => !p.geo.pass));
  add('geo_no_date', gpick((p) => !p.geo.m.machineDate && !p.geo.m.visibleDate));
  add('geo_no_sources', gpick((p) => p.geo.m.words >= 300 && p.geo.m.cites === 0 && p.geo.m.attrib === 0));
  add('geo_no_stats', gpick((p) => p.geo.m.stats === 0));
  add('geo_no_quotes', gpick((p) => p.geo.m.words >= 400 && p.geo.m.quotes === 0));
  add('geo_not_answer_first', gpick((p) => !p.geo.m.answerFirst));
  add('geo_long_paragraphs', gpick((p) => p.geo.m.longParas > 0));
  const stuffed = gp.filter((p) => p.geo.m.stuffing);
  add('geo_stuffing', stuffed.map((p) => p.url), { x: stuffed.length ? stuffed[0].geo.m.topTerm : '' });
  add('geo_promo', gpick((p) => p.geo.m.words && p.geo.m.promo / p.geo.m.words * 100 > 1.2));
  add('geo_no_author', gpick((p) => !p.geo.m.author));
  const risky = (t) => pages.filter((p) => p.geo && p.geo.risks.some((r) => t.includes(r.type)));
  const uni = risky(['tags', 'bidi', 'zw']);
  add('geo_injection', risky(['injection']).map((p) => p.url));
  add('geo_hidden_unicode', uni.map((p) => p.url), {}, uni.some((p) => p.geo.risks.some((r) => r.type === 'tags')) ? 'critical' : uni.some((p) => p.geo.risks.some((r) => r.type === 'bidi')) ? 'high' : 'medium');
  add('geo_garbage', risky(['garbage']).map((p) => p.url));
  add('geo_hidden_text', risky(['hidden']).map((p) => p.url));
  const pillarAvg = {};
  for (const pl of SeoGeo.PILLARS) pillarAvg[pl.id] = gp.length ? Math.round((gp.reduce((s, p) => s + p.geo.bands[pl.id], 0) / gp.length) * 10) / 10 : null;
  R.geo = { version: SeoGeo.VERSION, pages: gp.length, avg: gp.length ? Math.round((gp.reduce((s, p) => s + p.geo.G, 0) / gp.length) * 1000) / 1000 : null, pass: gp.filter((p) => p.geo.pass).length,
    hits: gp.length ? Math.round((gp.reduce((s, p) => s + p.geo.hits, 0) / gp.length) * 10) / 10 : null, pillars: pillarAvg, risks: pages.reduce((s, p) => s + (p.geo ? p.geo.risks.length : 0), 0),
    weakest: Object.entries(pillarAvg).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([k]) => k) };
  R.issues = issues.concat(speedIssues(R.psi));
  finalize(R);
  const avg = (f) => Math.round(pages.reduce((s, p) => s + (f(p) || 0), 0) / N);
  R.stats = {
    pagesOk: pages.length, avgWords: avg((p) => p.words), avgMs: avg((p) => p.ms), images: pages.reduce((s, p) => s + (p.imgs || 0), 0), imagesNoAlt: noAlt,
    schemaTypes: [...new Set(pages.flatMap((p) => p.schema || []))].slice(0, 20), phones: [...phones].slice(0, 8),
    whatsapp: pages.some((p) => p.wa > 0), clickToCall: pages.some((p) => p.tel > 0), map: pages.some((p) => p.map > 0), faq: pages.some((p) => p.faq),
    arabicPages: arPages, englishPages: enPages,
  };
  function mk(id, vars) { const r = RULES[id]; return { id, cat: r[0], sev: r[1], scope: r[2], effort: r[3], count: 1, share: 1, vars: vars || {}, en: fill(r[4], vars), ar: fill(r[5], vars), fixEn: r[6], fixAr: r[7], examples: [] }; }
}
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };

function mkIssue(id, vars = {}, sev) { const r = RULES[id]; return { id, cat: r[0], sev: sev || r[1], scope: r[2], effort: r[3], count: 1, share: 1, vars: vars || {}, en: fill(r[4], vars), ar: fill(r[5], vars), fixEn: r[6], fixAr: r[7], examples: [] }; }
function speedIssues(ps) {
  const out = [];
  if (!ps) return out;
  if (ps.error) { out.push(mkIssue('psi_failed', { x: ps.error })); return out; }
  if (ps.lcp > 4000) out.push(mkIssue('lcp_slow', { x: (ps.lcp / 1000).toFixed(1) }));
  else if (ps.lcp > 2500) out.push(mkIssue('lcp_slow', { x: (ps.lcp / 1000).toFixed(1) }, 'medium'));
  if (ps.cls > 0.25) out.push(mkIssue('cls_high', { x: ps.cls.toFixed(2) }, 'high')); else if (ps.cls > 0.1) out.push(mkIssue('cls_high', { x: ps.cls.toFixed(2) }));
  if (ps.tbt > 600) out.push(mkIssue('tbt_high', { x: Math.round(ps.tbt) })); else if (ps.tbt > 300) out.push(mkIssue('tbt_high', { x: Math.round(ps.tbt) }, 'low'));
  return out;
}
const penalty = (i) => SEV_POINTS[i.sev] * (i.scope === 'page' ? 0.35 + 0.65 * Math.min(1, i.share * 1.5) : 1);
// Scores, ordering, grade and quick wins from R.issues + R.psi.
export function finalize(R) {
  const ps = R.psi; const scores = {};
  for (const c of Object.keys(WEIGHTS)) scores[c] = Math.max(0, Math.round(100 - R.issues.filter((i) => i.cat === c).reduce((t, i) => t + penalty(i), 0)));
  scores.speed = !ps || ps.error || ps.performance == null ? null : ps.performance;
  // GEO: the lower of the average GEO-16 score and the issue-based score (so manipulation risks always pull it down)
  if (R.geo && R.geo.avg != null) scores.geo = Math.min(scores.geo, Math.round(R.geo.avg * 100)); else if (!R.issues.some((i) => i.cat === 'geo')) scores.geo = null;
  let wsum = 0, tot = 0;
  for (const [c, w] of Object.entries(WEIGHTS)) if (scores[c] != null) { wsum += w; tot += scores[c] * w; }
  scores.overall = Math.round(tot / wsum);
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  R.issues.sort((a, b) => order[a.sev] - order[b.sev] || b.share - a.share || b.count - a.count);
  R.scores = scores;
  R.grade = scores.overall >= 85 ? 'A' : scores.overall >= 70 ? 'B' : scores.overall >= 55 ? 'C' : scores.overall >= 40 ? 'D' : 'F';
  R.quickWins = R.issues.filter((i) => i.sev !== 'info').map((i) => ({ id: i.id, v: penalty(i) / i.effort + (i.sev === 'critical' ? 100 : 0) })).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.id);
  return R;
}
// Add PageSpeed results measured separately (e.g., when a site's security policy blocks the in-page test).
export function applyPsi(R, psi) {
  R.psi = psi;
  R.issues = R.issues.filter((i) => i.cat !== 'speed').concat(speedIssues(psi));
  return finalize(R);
}

export function summarize(R) {
  return {
    site: R.site.final, grade: R.grade, scores: R.scores, pages: R.crawl.fetched, sitemapUrls: R.sitemap.urls, durationSec: R.durationSec,
    psi: R.psi && !R.psi.error ? { performance: R.psi.performance, lcp: R.psi.lcp, cls: R.psi.cls, tbt: R.psi.tbt, seo: R.psi.seo } : R.psi,
    entity: R.entity, robots: R.robots, quickWins: R.quickWins, geo: R.geo,
    issues: R.issues.map((i) => ({ id: i.id, sev: i.sev, count: i.count, en: i.en })), stats: R.stats,
  };
}

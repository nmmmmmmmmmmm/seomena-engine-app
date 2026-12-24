// SEO MENA Engine — technical SEO + GEO toolbox (v2). Single-purpose tools in the spirit of technicalseo.com.
// Most tools need Node (custom user-agents, any site). Functions return plain objects; cli.mjs prints them.
import { parseRobots, rulesFor, robotsAllowed, samePath, cleanUrl } from './engine.js';
import { SeoGeo } from './geo.js';
import { bodyText, wholePage } from './decode.js';

export const UA = {
  'googlebot-smartphone': 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'googlebot-desktop': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/120.0.0.0 Safari/537.36',
  bingbot: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  'oai-searchbot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
  'chatgpt-user': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  perplexitybot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  claudebot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  'chrome-mobile': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'chrome-desktop': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};
const AI_BOTS = ['gptbot', 'oai-searchbot', 'chatgpt-user', 'perplexitybot', 'claudebot', 'bingbot', 'googlebot-smartphone'];
const ROBOTS_ONLY = ['google-extended', 'applebot-extended', 'ccbot', 'claude-searchbot'];
const tokenOf = (k) => ({ 'googlebot-smartphone': 'googlebot', 'googlebot-desktop': 'googlebot' }[k] || k);

async function get(url, { ua = 'chrome-desktop', lang = '', method = 'GET', timeout = 20000 } = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout); const t0 = Date.now();
  try {
    const headers = { 'user-agent': UA[ua] || ua }; if (lang) headers['accept-language'] = lang;
    const r = await fetch(url, { method, headers, redirect: 'follow', signal: ctrl.signal });
    const body = method === 'GET' ? await bodyText(r) : '';
    return { url, final: r.url, status: r.status, ms: Date.now() - t0, ct: r.headers.get('content-type') || '', link: r.headers.get('link') || '', xrobots: r.headers.get('x-robots-tag') || '', vary: r.headers.get('vary') || '', body };
  } catch (e) { return { url, final: url, status: 0, ms: Date.now() - t0, error: e.name === 'AbortError' ? 'timeout' : String(e.message || e), body: '' }; } finally { clearTimeout(t); }
}
const txt = (el) => (el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '');
function digest(html, url, parse) {
  if (!html || !/<[a-z!]/i.test(html)) return null;
  let doc; try { doc = parse(wholePage(html)); } catch (e) { return null; }
  if (!doc || !doc.documentElement) return null;
  const q = (s) => doc.querySelector(s);
  const meta = (n) => { const m = Array.from(doc.querySelectorAll('meta')).find((x) => (x.getAttribute('name') || '').toLowerCase() === n); return m ? m.getAttribute('content') || '' : null; };
  const canon = Array.from(doc.querySelectorAll('link')).find((l) => (l.getAttribute('rel') || '').toLowerCase().split(/\s+/).includes('canonical'));
  const schema = []; for (const s of Array.from(doc.querySelectorAll('script'))) { if (!(s.getAttribute('type') || '').includes('ld+json')) continue; try { JSON.stringify(JSON.parse(s.textContent)).replace(/"@type":"([^"]+)"/g, (_, t) => schema.push(t)); } catch (e) { schema.push('INVALID'); } }
  const body = doc.body; if (body) for (const el of Array.from(body.querySelectorAll('script,style,noscript,template,svg'))) el.remove();
  const text = txt(body);
  return { title: txt(q('title')), desc: meta('description'), robots: meta('robots'), h1: Array.from(doc.querySelectorAll('h1')).map(txt).slice(0, 2), canonical: canon ? cleanUrl(canon.getAttribute('href'), url) : null,
    lang: (doc.documentElement.getAttribute('lang') || ''), words: text ? text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0, links: doc.querySelectorAll('a[href]').length, viewport: meta('viewport') !== null, schema: [...new Set(schema)].slice(0, 12),
    hreflang: Array.from(doc.querySelectorAll('link[hreflang]')).map((l) => ({ lang: (l.getAttribute('hreflang') || '').toLowerCase(), href: cleanUrl(l.getAttribute('href') || '', url) })) };
}

// 1) robots.txt tester — is a URL allowed for a user agent, which rule decides, and are the page's files blocked?
export async function robotsTest(url, { ua = 'googlebot', robotsTxt = null, parse } = {}) {
  const u = new URL(url);
  const rb = robotsTxt != null ? { status: 200, body: robotsTxt } : await get(u.origin + '/robots.txt');
  const R = rb.status === 200 && rb.body && !/<html/i.test(rb.body) ? parseRobots(rb.body) : null;
  const rules = rulesFor(R, ua); const path = u.pathname + u.search;
  let match = null; for (const r of rules) if (r.re && r.re.test(samePath(path)) && (!match || r.path.length > match.path.length || (r.path.length === match.path.length && r.allow))) match = r;
  const out = { url, ua, robotsFound: !!R, allowed: robotsAllowed(rules, path), rule: match ? `${match.allow ? 'Allow' : 'Disallow'}: ${match.path}` : '(no rule — allowed)', sitemaps: R ? R.sitemaps : [], blockedResources: [] };
  if (parse) {
    const page = await get(url, { ua: 'googlebot-smartphone' });
    if (page.body) { const doc = parse(wholePage(page.body)); const seen = new Set();
      for (const el of Array.from(doc.querySelectorAll('script[src],link[rel~=stylesheet][href],img[src]'))) { const a = cleanUrl(el.getAttribute('src') || el.getAttribute('href'), url); if (!a) continue; const x = new URL(a); if (x.host !== u.host || seen.has(x.pathname)) continue; seen.add(x.pathname); if (!robotsAllowed(rulesFor(R, 'googlebot'), x.pathname)) out.blockedResources.push(x.pathname); } }
  }
  return out;
}

// 2) AI bot access tester — robots.txt + what each bot actually receives (status, size, title, words)
export async function aiBotAccess(url, { parse } = {}) {
  const u = new URL(url); const rb = await get(u.origin + '/robots.txt');
  const R = rb.status === 200 && rb.body && !/<html/i.test(rb.body) ? parseRobots(rb.body) : null; const path = u.pathname + u.search;
  const rows = [];
  for (const bot of AI_BOTS) {
    const allowed = robotsAllowed(rulesFor(R, tokenOf(bot)), path);
    const r = await get(url, { ua: bot }); const d = parse && r.body ? digest(r.body, r.final, parse) : null;
    rows.push({ bot, robots: allowed ? 'allowed' : 'BLOCKED', status: r.status, bytes: r.body.length, title: d ? d.title.slice(0, 60) : '', words: d ? d.words : null, verdict: !allowed ? 'blocked by robots.txt' : r.status >= 400 || r.status === 0 ? 'blocked by server (' + (r.status || r.error) + ')' : d && d.words < 50 ? 'almost no text (JavaScript-only page?)' : 'OK' });
  }
  for (const bot of ROBOTS_ONLY) rows.push({ bot, robots: robotsAllowed(rulesFor(R, bot), path) ? 'allowed' : 'BLOCKED', status: null, verdict: 'robots.txt only (training / special token)' });
  return { url, robotsFound: !!R, rows };
}

// 3) SERP simulator — approximate pixel width of title (20px Arial) and description (14px Arial) + truncation
const W = (ch) => { if (/[؀-ۿ]/.test(ch)) return 0.5; if (ch === ' ') return 0.278; if (/[ilj.,:;'|!]/.test(ch)) return 0.24; if (/[ftrI()\[\]\/-]/.test(ch)) return 0.33; if (/[mwMW]/.test(ch)) return 0.86; if (/[A-Z]/.test(ch)) return 0.68; if (/[0-9]/.test(ch)) return 0.556; return 0.52; };
const px = (s, size) => Math.round([...s].reduce((t, ch) => t + W(ch), 0) * size);
function cut(s, size, max) { if (px(s, size) <= max) return s; let o = ''; for (const ch of s) { if (px(o + ch + '…', size) > max) break; o += ch; } return o.replace(/\s+\S*$/, '') + ' …'; }
export function serpPreview(title, desc = '', url = '') {
  const t = { px: px(title, 20), max: 600 }; const d = { px: px(desc, 14), max: 920, mobileMax: 680 };
  return { title, titlePx: t.px, titleOk: t.px <= t.max, titleShown: cut(title, 20, t.max), desc, descPx: d.px, descOk: d.px <= d.max, descShown: cut(desc, 14, d.max), descShownMobile: cut(desc, 14, d.mobileMax), url,
    note: 'Pixel widths are estimates (Arial). Google may rewrite titles and snippets.' };
}

// 4) Schema generator — JSON-LD with required + recommended fields, and a list of what is missing
const NEED = {
  LocalBusiness: { req: ['name', 'address'], rec: ['telephone', 'url', 'image', 'geo', 'openingHoursSpecification', 'sameAs', 'priceRange', 'areaServed'] },
  Organization: { req: ['name', 'url'], rec: ['logo', 'sameAs', 'contactPoint', 'address'] },
  Service: { req: ['name', 'provider'], rec: ['serviceType', 'areaServed', 'description', 'url'] },
  Person: { req: ['name'], rec: ['jobTitle', 'worksFor', 'image', 'sameAs', 'knowsAbout'] },
  Article: { req: ['headline', 'author'], rec: ['datePublished', 'dateModified', 'image', 'publisher'] },
};
export function makeSchema(type, data = {}) {
  const base = ['Dentist', 'MedicalClinic', 'Physiotherapy', 'Restaurant', 'ProfessionalService', 'Store', 'LegalService', 'RealEstateAgent', 'BeautySalon', 'HomeAndConstructionBusiness'].includes(type) ? 'LocalBusiness' : type;
  if (type === 'FAQPage') return { json: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: (data.faq || []).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }, missing: (data.faq || []).length ? [] : ['faq'] };
  if (type === 'BreadcrumbList') return { json: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: (data.items || []).map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }, missing: [] };
  const json = { '@context': 'https://schema.org', '@type': type, ...data };
  if (data.address && typeof data.address === 'object' && !data.address['@type']) json.address = { '@type': 'PostalAddress', ...data.address };
  if (data.geo && !data.geo['@type']) json.geo = { '@type': 'GeoCoordinates', ...data.geo };
  const need = NEED[base] || { req: ['name'], rec: [] };
  return { json, missing: need.req.filter((k) => json[k] == null), recommended: need.rec.filter((k) => json[k] == null) };
}

// 5) Review link generator — from a Place ID, or find it with the Places API (needs key)
export async function reviewLink({ placeId, query, key } = {}) {
  if (!placeId && query && key) {
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress' }, body: JSON.stringify({ textQuery: query }) });
    const j = await r.json(); if (!r.ok) return { error: (j.error && j.error.message) || 'HTTP ' + r.status };
    return { results: (j.places || []).slice(0, 5).map((p) => ({ name: p.displayName && p.displayName.text, address: p.formattedAddress, placeId: p.id, reviewLink: 'https://search.google.com/local/writereview?placeid=' + p.id })) };
  }
  if (!placeId) return { error: 'Give a Place ID, or a business name + a Places API key.' };
  return { placeId, reviewLink: 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(placeId) };
}

// 6) Sitemap generator — from CSV rows: url,lastmod,alternates  (alternates = "ar=https://…|en=https://…|x-default=https://…")
export function makeSitemap(csv) {
  const rows = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean); if (/^url\b/i.test(rows[0])) rows.shift();
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let alt = false;
  const urls = rows.map((l) => { const [loc, lastmod, alternates] = l.split(',').map((x) => (x || '').trim()); const alts = (alternates || '').split('|').filter(Boolean).map((a) => a.split('=')); if (alts.length) alt = true;
    return `  <url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ''}${alts.map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${esc(lang)}" href="${esc(href)}"/>`).join('')}</url>`; });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${alt ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>\n${urls.join('\n')}\n</urlset>\n`;
}

// 7) hreflang tester — codes, self reference, x-default, return links, status and canonical of each alternate
const LANG_RE = /^([a-z]{2,3})(-([a-z]{4}))?(-([a-z]{2}|\d{3}))?$/i;
export async function hreflangTest(url, { parse }) {
  const page = await get(url); const d = digest(page.body, page.final, parse); if (!d) return { url, error: page.error || 'no HTML' };
  const fromHeader = [...(page.link || '').matchAll(/<([^>]+)>\s*;[^,]*hreflang="?([^";,]+)"?/gi)].map((m) => ({ lang: m[2].toLowerCase(), href: cleanUrl(m[1], page.final) }));
  const tags = d.hreflang.concat(fromHeader); const problems = [];
  if (!tags.length) return { url, tags: [], problems: ['No hreflang tags in HTML or HTTP headers.'] };
  for (const t of tags) if (t.lang !== 'x-default' && !LANG_RE.test(t.lang)) problems.push(`Invalid code "${t.lang}" (use ISO 639-1 like "ar", optional region like "ar-JO").`);
  if (!tags.some((t) => t.href === page.final || t.href === url)) problems.push('No self-referencing hreflang tag for this page.');
  if (!tags.some((t) => t.lang === 'x-default')) problems.push('No x-default tag (optional, recommended).');
  const dupl = tags.map((t) => t.lang).filter((l, i, a) => a.indexOf(l) !== i); if (dupl.length) problems.push('Duplicate codes: ' + [...new Set(dupl)].join(', '));
  const checks = [];
  for (const t of tags.filter((x) => x.href && x.href !== page.final).slice(0, 10)) {
    const r = await get(t.href); const dd = digest(r.body, r.final, parse);
    const back = dd ? dd.hreflang.some((h) => h.href === page.final || h.href === url) : false;
    checks.push({ lang: t.lang, href: t.href, status: r.status, returnLink: back, canonicalSelf: dd ? dd.canonical === r.final || dd.canonical === t.href : null });
    if (r.status !== 200) problems.push(`${t.lang} alternate returns ${r.status}.`);
    if (!back) problems.push(`${t.lang} alternate does not link back (missing return tag).`);
    if (dd && dd.canonical && dd.canonical !== t.href && dd.canonical !== r.final) problems.push(`${t.lang} alternate's canonical points elsewhere.`);
  }
  return { url, tags, checks, problems };
}

// 8) Fetch-as compare — pre-rendering / mobile-first / locale-adaptive / AI-bot parity in one table
export async function compareFetch(url, { parse, profiles } = {}) {
  const list = profiles || [['Chrome desktop', 'chrome-desktop', ''], ['Chrome mobile', 'chrome-mobile', ''], ['Googlebot smartphone', 'googlebot-smartphone', ''], ['Googlebot desktop', 'googlebot-desktop', ''], ['GPTBot', 'gptbot', ''], ['Arabic browser', 'chrome-desktop', 'ar'], ['English browser', 'chrome-desktop', 'en-US']];
  const rows = [];
  for (const [label, ua, lang] of list) { const r = await get(url, { ua, lang }); const d = digest(r.body, r.final, parse) || {}; rows.push({ label, status: r.status, final: r.final, bytes: r.body.length, title: (d.title || '').slice(0, 70), h1: (d.h1 || [])[0] || '', canonical: d.canonical, robots: d.robots, lang: d.lang, words: d.words, links: d.links, schema: (d.schema || []).join(','), vary: r.vary }); }
  const base = rows[0]; const diffs = [];
  for (const r of rows.slice(1)) for (const k of ['status', 'final', 'title', 'h1', 'canonical', 'robots', 'lang', 'schema']) if (String(r[k]) !== String(base[k])) diffs.push(`${r.label}: ${k} differs ("${String(base[k]).slice(0, 40)}" → "${String(r[k]).slice(0, 40)}")`);
  for (const r of rows.slice(1)) if (base.words && Math.abs(r.words - base.words) / base.words > 0.2) diffs.push(`${r.label}: ${r.words} words vs ${base.words} (${Math.round(((r.words - base.words) / base.words) * 100)}%)`);
  return { url, rows, diffs };
}

// 9) Fetch & render — raw HTML vs JavaScript-rendered page (needs Playwright installed)
export async function renderCompare(url, { parse, screenshot } = {}) {
  let pw; try { pw = await import('playwright'); } catch (e) { return { url, error: 'Playwright not installed: npm i playwright && npx playwright install chromium' }; }
  const raw = await get(url, { ua: 'googlebot-smartphone' }); const rd = digest(raw.body, raw.final, parse) || {};
  const b = await pw.chromium.launch(); const pg = await b.newPage({ userAgent: UA['googlebot-smartphone'], viewport: { width: 412, height: 915 } });
  await pg.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
  const html = await pg.content(); const dd = digest(html, url, parse) || {};
  if (screenshot) await pg.screenshot({ path: screenshot, fullPage: true });
  await b.close();
  const jsShare = dd.words ? Math.round((1 - (rd.words || 0) / dd.words) * 100) : 0;
  return { url, raw: { words: rd.words, links: rd.links, title: rd.title, h1: rd.h1 }, rendered: { words: dd.words, links: dd.links, title: dd.title, h1: dd.h1 }, jsOnlyTextPercent: Math.max(0, jsShare),
    verdict: jsShare > 30 ? 'A lot of text appears only after JavaScript — AI crawlers that do not run JS will miss it.' : 'Content is in the raw HTML — good for Google and AI crawlers.' };
}

// 10) RSS / Atom parser
export async function parseFeed(url) {
  const r = await get(url); const xml = r.body || '';
  const items = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map((m) => { const b = m[0]; const pick = (re) => { const x = b.match(re); return x ? x[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
    return { title: pick(/<title[^>]*>([\s\S]*?)<\/title>/i), link: pick(/<link>([\s\S]*?)<\/link>/i) || (b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '', date: pick(/<(?:pubDate|published|updated)>([\s\S]*?)<\/(?:pubDate|published|updated)>/i) }; });
  return { url, status: r.status, count: items.length, items };
}

// 11) Knowledge Graph search (Google Knowledge Graph Search API, needs key)
export async function kgSearch(query, key, languages = 'ar,en') {
  if (!key) return { error: 'Needs a Google API key with the Knowledge Graph Search API enabled.' };
  const r = await fetch(`https://kgsearch.googleapis.com/v1/entities:search?query=${encodeURIComponent(query)}&key=${encodeURIComponent(key)}&limit=10&languages=${languages}`);
  const j = await r.json(); if (!r.ok) return { error: (j.error && j.error.message) || 'HTTP ' + r.status };
  return { query, results: (j.itemListElement || []).map((e) => ({ name: e.result.name, types: (e.result['@type'] || []).join(','), description: e.result.description || '', id: e.result['@id'], score: Math.round(e.resultScore) })) };
}

// GEO page check: GEO-16 pillars, GEO methods, AutoGEO rules and manipulation risks for one URL or a local HTML file.
export async function geoCheck(target, { parse, html = null, as = 'chrome-desktop', now } = {}) {
  let body = html; let url = target; let status = 200;
  if (body == null) { const r = await get(target, { ua: as }); if (!r.body) return { url: target, error: r.error || 'HTTP ' + r.status }; body = r.body; url = r.final || target; status = r.status; }
  const g = SeoGeo.page(parse(wholePage(body)), url, { html: body, now });
  const P = Object.fromEntries(SeoGeo.PILLARS.map((p) => [p.id, p]));
  return {
    url, status, score: g.G, pillarsHit: g.hits + '/16', pass: g.pass,
    verdict: g.pass ? 'Above the GEO-16 bar (G ≥ 0.70 and ≥ 12 pillars)' : `Below the GEO-16 bar — needs G ≥ 0.70 (now ${g.G}) and ≥ 12 pillars (now ${g.hits})`,
    pillars: SeoGeo.PILLARS.map((p) => ({ pillar: p.en + (p.src === 'derived' ? ' *' : ''), band: g.bands[p.id], score: g.scores[p.id] })),
    autoGeoRules: g.rules, metrics: g.m,
    risks: g.risks.map((r) => ({ sev: r.sev, risk: SeoGeo.RISK[r.type][1], sample: r.sample })),
    fixes: g.fixes.slice(0, 6).map((id) => ({ pillar: P[id].en, fix: SeoGeo.FIX[id][0] })),
  };
}

// Pointers for tools we do not rebuild
export const LINKS = {
  algoUpdates: ['https://status.search.google.com/', 'https://developers.google.com/search/updates/ranking'],
  notBuilt: {
    htaccess: 'Test rewrite rules on the server/staging; online testers send your rules to a third party.',
    amp: 'AMP is rarely needed today; skipped.',
    mobileFriendly: 'Google retired the Mobile-Friendly Test; use the audit viewport check + PageSpeed (mobile).',
    localSearch: 'Map-pack results by location need a SERP data API (planned: DataForSEO Google Maps).',
  },
};

// Reads what a website covers: robots.txt, sitemaps, then a sample of pages (title, H1, description, H2s).
// Follows robots.txt for our crawler. Used for the client's own site and for competitors (content gap).
import { DOMParser } from 'linkedom';
import { parseRobots, rulesFor, robotsAllowed } from '../../../engine/src/engine.js';
import { bodyText, wholePage } from '../../../engine/src/decode.js';
import { addressOf } from '../../../engine/src/serp.js';

const UA = 'Mozilla/5.0 (compatible; SEOMENAEngine/2.0; +https://seo-mena.com/)';
const SKIP = /\.(pdf|jpe?g|png|gif|webp|svg|zip|mp4|mp3|docx?|xlsx?|pptx?)$|\/(tag|tags|author|page|feed|wp-json|cart|checkout|my-account|login)\b/i;
const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html');
const txt = (el) => (el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '');

async function get(url, { fetch: f, signal, timeout = 20000 }) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
  const onAbort = () => ctrl.abort(); if (signal) signal.addEventListener('abort', onAbort, { once: true });
  try {
    const r = await f(url, { headers: { 'user-agent': UA, 'accept-language': 'ar,en;q=0.8' }, redirect: 'follow', signal: ctrl.signal });
    return { status: r.status, url: r.url || url, ct: r.headers.get('content-type') || '', body: r.ok ? await bodyText(r) : '' };
  } catch (e) {
    if (signal && signal.aborted) { const a = new Error('Cancelled'); a.name = 'AbortError'; throw a; }
    return { status: 0, url, ct: '', body: '', error: e.name === 'AbortError' ? 'timeout' : e.message };
  } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); }
}

export const locsOf = (xml) => [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'));

// Prefer short paths and one page per section, so a few pages show the range of topics.
export function pickPages(urls, origin, max) {
  const seen = new Set(); const out = []; const bySection = new Map();
  for (const u of urls) {
    let x; try { x = new URL(u, origin); } catch { continue; }
    if (x.origin !== new URL(origin).origin || x.search || SKIP.test(x.pathname)) continue;
    const key = x.origin + x.pathname.replace(/\/+$/, '/');
    if (seen.has(key)) continue; seen.add(key);
    const parts = x.pathname.split('/').filter(Boolean);
    const sec = parts[0] || '/';
    if (!bySection.has(sec)) bySection.set(sec, []);
    bySection.get(sec).push({ url: x.toString(), depth: parts.length });
  }
  for (const l of bySection.values()) l.sort((a, b) => a.depth - b.depth || a.url.length - b.url.length);
  // Round robin across sections.
  const lists = [...bySection.values()];
  for (let i = 0; out.length < max && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < max) out.push(l[i].url);
  return out;
}

export function pageFacts(html, url) {
  const d = parse(html);
  const meta = (n) => { const m = Array.from(d.querySelectorAll('meta')).find((x) => (x.getAttribute('name') || '').toLowerCase() === n); return m ? (m.getAttribute('content') || '').trim() : ''; };
  const body = d.body; if (body) for (const el of Array.from(body.querySelectorAll('script,style,noscript,template,svg'))) el.remove();
  const words = body ? txt(body).split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  return { url, title: txt(d.querySelector('title')).slice(0, 200), h1: txt(d.querySelector('h1')).slice(0, 200), desc: meta('description').slice(0, 300),
    h2: Array.from(d.querySelectorAll('h2')).map(txt).filter(Boolean).slice(0, 8).map((s) => s.slice(0, 120)), lang: (d.documentElement && d.documentElement.getAttribute('lang')) || '', words };
}

export async function sampleSite(siteUrl, { fetch: f = fetch, signal = null, maxPages = 25, onProgress = () => {} } = {}) {
  const origin = new URL(siteUrl).origin; const notes = []; const A = addressOf(siteUrl);
  // A page on Facebook or in a directory: the other pages there belong to others, so nothing of it is a page of this business.
  if (A && !A.own) return { origin, robotsFound: false, sitemapUrls: 0, pages: [], notes: [`this is a page on ${A.host}, not a website of its own, so no pages were read.`], error: null };
  const base = A && A.folder ? new URL(A.url).pathname : ''; // name.wixsite.com/clinic, sites.google.com/view/clinic: only that folder
  const inFolder = (u) => { if (!base) return true; try { return `${decodeURIComponent(new URL(u).pathname).toLowerCase()}/`.startsWith(`${A.folder}/`); } catch { return false; } };
  const rb = await get(origin + '/robots.txt', { fetch: f, signal });
  const R = rb.status === 200 && rb.body && !/<html/i.test(rb.body) ? parseRobots(rb.body) : null;
  const rules = rulesFor(R, 'seomenaengine');
  const allowed = (u) => { try { const x = new URL(u); return robotsAllowed(rules, x.pathname + x.search); } catch { return false; } };
  // Sitemaps (index files followed one level), at most 10 files and 3000 URLs.
  const queue = base ? [`${origin}${base}/sitemap.xml`] : R && R.sitemaps.length ? [...R.sitemaps] : [origin + '/sitemap.xml', origin + '/sitemap_index.xml', origin + '/wp-sitemap.xml'];
  const urls = []; let files = 0;
  while (queue.length && files < 10 && urls.length < 3000) {
    const sm = queue.shift(); const r = await get(sm, { fetch: f, signal }); if (!r.body) continue; files++;
    const locs = locsOf(r.body);
    if (/<sitemapindex/i.test(r.body)) queue.push(...locs.slice(0, 20)); else urls.push(...locs);
  }
  let candidates = urls;
  if (!candidates.length) {
    notes.push('No sitemap found; pages were found from the home page links.');
    const home = await get(origin + (base || '/'), { fetch: f, signal });
    if (home.body) {
      const d = parse(home.body);
      candidates = [origin + (base || '/'), ...Array.from(d.querySelectorAll('a[href]')).map((a) => { try { return new URL(a.getAttribute('href'), origin).toString().split('#')[0]; } catch { return ''; } }).filter(Boolean)];
    }
  }
  candidates = candidates.map((u) => { try { return new URL(u, origin).toString(); } catch { return ''; } }).filter(Boolean);
  const picked = pickPages(candidates.filter((u) => allowed(u) && inFolder(u)), origin, maxPages);
  if (candidates.length && !picked.length) notes.push('robots.txt blocks the pages for our crawler, or the sitemap lists other hosts.');
  const pages = [];
  for (const [i, u] of picked.entries()) {
    const r = await get(u, { fetch: f, signal });
    if (r.body && /html/i.test(r.ct || 'text/html')) pages.push(pageFacts(r.body, r.url));
    onProgress({ done: i + 1, total: picked.length });
  }
  return { origin, robotsFound: !!R, sitemapUrls: urls.length, pages, notes, error: rb.status === 0 && !pages.length ? (rb.error || 'site not reachable') : null };
}

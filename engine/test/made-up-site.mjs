// A made-up website for the tests: pages are answered by a stand-in for fetch, so no test touches the network.
import { DOMParser } from 'linkedom';
import { runAudit } from '../src/engine.js';

export const O = 'https://clinic.example';
export const words = (n, w = 'العلاج') => Array.from({ length: n }, (_, i) => `${w}${'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'[i % 28]}${'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'[Math.floor(i / 28) % 28]}`).join(' ');
export const page = ({ lang = 'ar', title = 'عيادة النور لطب الأسنان في عمّان', head = '', body = '', canonical = null } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><meta name="description" content="وصف خاص ${title}">${canonical ? `<link rel="canonical" href="${canonical}">` : ''}${head}</head><body><nav><a href="/">الرئيسية</a> <a href="/a/">أ</a> <a href="/b/">ب</a> <a href="/c/">ج</a></nav><main><h1>${title}</h1>${body}</main></body></html>`;
export const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
export const html = (h, status = 200, headers = {}) => ({ h, status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });

/** Audit a made-up website. routes: path → html text, { h, status, headers } or a function (method, count) that gives one of them. hosts: the same for whole addresses. log: gets the engine's progress lines. */
export async function auditOf(routes, { hosts = {}, start = O + '/', maxPages = 20, log = null, ...opts } = {}) {
  const real = globalThis.fetch; const seen = new Map(); const base = { '/': page(), '/a/': page({ title: 'زراعة الأسنان في عيادة النور' }), '/b/': page({ title: 'تقويم الأسنان في عيادة النور' }), '/c/': page({ title: 'تبييض الأسنان في عيادة النور' }) };
  const all = { ...base, ...routes };
  globalThis.fetch = async (input, init = {}) => {
    const u = new URL(String(input)); const method = init.method || 'GET'; const id = method + ' ' + u.href; seen.set(id, (seen.get(id) || 0) + 1);
    const key = decodeURIComponent(u.pathname) + u.search; let r = hosts[u.origin + key] !== undefined ? hosts[u.origin + key] : u.origin === O ? all[key] : undefined;
    if (r === undefined && u.origin === O.replace('https:', 'http:')) r = { h: '', status: 301, headers: { location: O + '/' } };
    if (typeof r === 'function') r = r(method, seen.get(id)); if (typeof r === 'string') r = html(r);
    if (!r) r = u.origin === O || hosts[u.origin + key] !== undefined ? html('<h1>404</h1>', 404) : null; if (!r) throw new TypeError('fetch failed');
    if (r.to) { const t = all[r.to]; const res = new Response(method === 'HEAD' ? null : t, { headers: { 'content-type': 'text/html; charset=utf-8' } }); Object.defineProperty(res, 'url', { value: O + encodeURI(r.to) }); Object.defineProperty(res, 'redirected', { value: true }); return res; }
    const res = new Response(method === 'HEAD' || r.status === 301 ? null : r.h, { status: r.status || 200, headers: r.headers || {} }); Object.defineProperty(res, 'url', { value: u.href }); return res;
  };
  try { return await runAudit({ url: start, psi: false, delay: 0, maxPages, ...opts }, { runtime: 'node', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), ...(log ? { log } : {}) }); } finally { globalThis.fetch = real; }
}
export const of = (R, id) => R.issues.find((i) => i.id === id);
export const level = (R, id) => (of(R, id) || {}).sev;

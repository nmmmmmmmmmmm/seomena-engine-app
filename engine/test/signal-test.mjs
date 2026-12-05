// runAudit cancel: an AbortSignal stops the crawl and rejects with AbortError; without a signal nothing changes.
import http from 'node:http';
import { DOMParser } from 'linkedom';
import { runAudit } from '../src/engine.js';

const PORT = 8766; const O = `http://localhost:${PORT}`;
const links = Array.from({ length: 30 }, (_, i) => `<a href="/p${i}/">p${i}</a>`).join(' ');
const server = http.createServer((req, res) => {
  if (req.url === '/robots.txt' || req.url.startsWith('/sitemap')) { res.writeHead(404); return res.end(); }
  setTimeout(() => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><html lang="en"><head><title>Page ${req.url}</title></head><body><h1>Test</h1>${links}</body></html>`); }, 60);
});
await new Promise((ok) => server.listen(PORT, ok));
const env = { runtime: 'node', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), log: () => {} };
let fail = 0;
const ctrl = new AbortController();
const logs = [];
const t0 = Date.now();
try {
  await runAudit({ url: O + '/', maxPages: 30, psi: false, delay: 0, signal: ctrl.signal }, { ...env, log: (m) => { logs.push(m); if (/^Crawling/.test(m)) ctrl.abort(); } });
  fail++; console.log('cancelled audit resolved instead of rejecting');
} catch (e) {
  if (e.name !== 'AbortError') { fail++; console.log('wrong error:', e.name, e.message); }
}
if (Date.now() - t0 > 5000) { fail++; console.log('cancel took too long'); }
const R = await runAudit({ url: O + '/', maxPages: 5, psi: false, delay: 0 }, env);
if (R.crawl.fetched !== 5) { fail++; console.log('uncancelled run fetched', R.crawl.fetched); }
server.close();
if (fail) { console.log(fail + ' SIGNAL CHECKS FAILED'); process.exit(1); }
console.log('ALL SIGNAL CHECKS PASSED');

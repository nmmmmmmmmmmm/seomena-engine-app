// runAudit cancel: an AbortSignal stops the crawl and rejects with AbortError; without a signal nothing changes.
import http from 'node:http';
import { DOMParser } from 'linkedom';
import { runAudit } from '../src/engine.js';
import { trackVisibility, askEngine } from '../src/visibility.js';

const PORT = 8766; const O = `http://localhost:${PORT}`;
const links = Array.from({ length: 30 }, (_, i) => `<a href="/p${i}/">p${i}</a>`).join(' ');
const server = http.createServer((req, res) => {
  if (req.url === '/robots.txt' || req.url.startsWith('/sitemap')) { res.writeHead(404); return res.end(); }
  setTimeout(() => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><html lang="en"><head><title>Page ${req.url}</title></head><body><h1>Test</h1>${links}</body></html>`); }, 60);
});
await new Promise((ok) => server.listen(PORT, 'localhost', ok));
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

// trackVisibility / askEngine cancel: a fake AI API answers slowly; aborting rejects with AbortError and stops further calls.
const fakeAnswer = () => new Response(JSON.stringify({ model: 'perplexity/sonar', output: [{ type: 'search_results', results: [{ url: 'https://seo-mena.com/' }] }, { type: 'message', content: [{ type: 'output_text', text: 'Try SEO MENA in Amman.' }] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
let calls = 0;
const slowFetch = (url, init) => new Promise((ok, no) => { calls++; const t = setTimeout(() => ok(fakeAnswer()), 80); init.signal.addEventListener('abort', () => { clearTimeout(t); const e = new Error('aborted'); e.name = 'AbortError'; no(e); }, { once: true }); });
const cfg = { brand: { name: 'SEO MENA', domain: 'seo-mena.com' }, prompts: ['q1', 'q2', 'q3'], engines: ['perplexity'], runs: 3 };
const vc = new AbortController(); let vlogs = 0;
try {
  await trackVisibility(cfg, { keys: { perplexity: 'test' }, fetch: slowFetch, delay: 0, signal: vc.signal, log: () => { vlogs++; if (vlogs === 2) setTimeout(() => vc.abort(), 20); } });
  fail++; console.log('cancelled visibility run resolved instead of rejecting');
} catch (e) { if (e.name !== 'AbortError') { fail++; console.log('wrong visibility error:', e.name, e.message); } }
if (calls > 2) { fail++; console.log('visibility kept calling after cancel:', calls); }
const pre = new AbortController(); pre.abort();
try { await askEngine('perplexity', 'q', { keys: { perplexity: 'test' }, fetch: slowFetch, signal: pre.signal }); fail++; console.log('askEngine ran with an aborted signal'); } catch (e) { if (e.name !== 'AbortError') { fail++; console.log('wrong askEngine error'); } }
// Without a signal a timeout is still an error result, not a throw.
const t = await askEngine('perplexity', 'q', { keys: { perplexity: 'test' }, fetch: slowFetch, timeout: 10 });
if (t.error !== 'timeout') { fail++; console.log('timeout should be an error result, got', JSON.stringify(t)); }
const V = await trackVisibility(cfg, { keys: { perplexity: 'test' }, fetch: slowFetch, delay: 0 });
if (V.overall.answers !== 9 || V.overall.mentionRate !== 1) { fail++; console.log('uncancelled visibility run gave', V.overall.answers, V.overall.mentionRate); }
if (fail) { console.log(fail + ' SIGNAL CHECKS FAILED'); process.exit(1); }
console.log('ALL SIGNAL CHECKS PASSED');

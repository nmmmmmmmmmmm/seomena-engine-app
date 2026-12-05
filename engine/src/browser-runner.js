// Browser runner: audits the site you are on and shows the report on top of the page.
// Usage (DevTools console / snippet / bookmarklet): SeoMenaRun({ maxPages: 30, psiKey: '' })  (old name BayyenRun still works)
// Background mode (for long runs): BayyenStart({...}) then read window.__bayyenStatus / window.__bayyenSummary.
function showOverlay(R, opts) {
  const old = document.getElementById('bayyen-overlay'); if (old) old.remove();
  const html = renderReport(R, opts || {});
  const wrap = document.createElement('div'); wrap.id = 'bayyen-overlay';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(12,24,24,.6);display:flex;flex-direction:column;align-items:center;padding:12px';
  const bar = document.createElement('div');
  bar.style.cssText = 'width:100%;max-width:1100px;display:flex;gap:8px;justify-content:flex-end;margin-bottom:8px';
  const mk = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'font:600 13px system-ui,sans-serif;padding:8px 14px;border-radius:999px;border:0;cursor:pointer;background:#fff;color:#1f3a3d'; b.onclick = fn; bar.appendChild(b); };
  mk('⬇ Save report', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = R.site.host + '-seomena-audit.html'; document.body.appendChild(a); a.click(); a.remove(); });
  mk('✕ Close', () => wrap.remove());
  const frame = document.createElement('iframe');
  frame.style.cssText = 'flex:1;width:100%;max-width:1100px;border:0;border-radius:14px;background:#f6f3ec';
  frame.srcdoc = html;
  wrap.appendChild(bar); wrap.appendChild(frame); document.body.appendChild(wrap);
}
async function BayyenRun(opts) {
  opts = opts || {};
  const env = { runtime: 'browser', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), log: (m) => { window.__bayyenProgress = m; try { console.log('[Bayyen]', m); } catch (e) {} } };
  const R = await runAudit(Object.assign({ url: location.origin + '/', maxPages: 30, concurrency: 3 }, opts), env);
  window.__bayyen = R;
  if (opts.overlay !== false) showOverlay(R, opts);
  return summarize(R);
}
function BayyenStart(opts) {
  window.__bayyenStatus = 'running'; window.__bayyenSummary = null; window.__bayyenProgress = 'starting';
  BayyenRun(opts).then((s) => { window.__bayyenSummary = s; window.__bayyenStatus = 'done'; }).catch((e) => { window.__bayyenStatus = 'error: ' + ((e && e.message) || e); });
  return 'started';
}
// Add a PageSpeed result measured in another tab (when the site's security policy blocks it here), then refresh the report.
function BayyenApplyPsi(psi, opts) { const R = window.__bayyen; if (!R) return 'run an audit first'; applyPsi(R, psi); if (!opts || opts.overlay !== false) showOverlay(R, opts || {}); window.__bayyenSummary = summarize(R); return window.__bayyenSummary.scores; }
window.BayyenEngine = { VERSION, runAudit, summarize, renderReport, pageSpeed, psiFromJson, psiUrl, applyPsi, finalize, showOverlay };
window.BayyenApplyPsi = BayyenApplyPsi;
window.BayyenRun = BayyenRun;
window.BayyenStart = BayyenStart;
// SEO MENA names (v2) + in-page GEO check of the current page
window.SeoMenaEngine = Object.assign({ SeoGeo }, window.BayyenEngine);
window.SeoMenaRun = BayyenRun; window.SeoMenaStart = BayyenStart; window.SeoMenaApplyPsi = BayyenApplyPsi;
window.SeoMenaGeo = function () { const g = SeoGeo.page(document, location.href, { html: document.documentElement.outerHTML }); console.table(SeoGeo.PILLARS.map((p) => ({ pillar: p.en, band: g.bands[p.id] }))); return { score: g.G, pillarsHit: g.hits, pass: g.pass, rules: g.rules, risks: g.risks, fixes: g.fixes.map((id) => SeoGeo.FIX[id][0]) }; };

// Audit job: calls the engine exactly like engine/cli.mjs (same env, same report files), with progress and cancel.
import { DOMParser } from 'linkedom';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { runAudit, summarize, VERSION } from '../../engine/src/engine.js';
import { renderReport } from '../../engine/src/report.js';

export { VERSION as ENGINE_VERSION };

const parse = (h) => new DOMParser().parseFromString(h, 'text/html');

// Progress: crawl is 0 to 80%, link check 85%, PageSpeed 90%, done 100%.
export function progressFromLog(line, maxPages) {
  const m = /^Crawling (\d+)[–-](\d+) of up to (\d+)/.exec(line);
  if (m) return { pct: Math.min(0.8, ((Number(m[1]) - 1) / Number(m[3] || maxPages)) * 0.8), fetched: Number(m[1]) - 1 };
  if (/^Checking internal links/.test(line)) return { pct: 0.85 };
  if (/^Running PageSpeed/.test(line)) return { pct: 0.9 };
  if (/^Done/.test(line)) return { pct: 1 };
  return null;
}

export function fileBase(R, outDir) {
  return join(outDir, R.site.host.replace(/[^a-z0-9.-]/gi, '_') + '-' + R.startedAt.slice(0, 10));
}

/**
 * @param {object} o
 * @param {string} o.url        validated http(s) URL
 * @param {number} o.maxPages
 * @param {boolean} o.psi
 * @param {string} o.psiKey     never logged or written to reports
 * @param {string} o.whatsapp   number for the report button
 * @param {string} o.outDir
 * @param {AbortSignal} [o.signal]
 * @param {(p:{line:string,pct?:number})=>void} [o.onProgress]
 */
export async function runAuditJob(o) {
  const onProgress = o.onProgress || (() => {});
  const env = {
    runtime: 'node', parse,
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; SEOMENAEngine/' + VERSION + ')', 'accept-language': 'ar,en;q=0.8' },
    log: (m) => { const p = progressFromLog(m, o.maxPages); onProgress({ line: String(m), ...(p || {}) }); },
  };
  const psi = !!o.psi && !!o.psiKey;
  const R = await runAudit({ url: o.url, maxPages: o.maxPages, psi, psiKey: psi ? o.psiKey : '', signal: o.signal, ...(o.engineOpts || {}) }, env);
  mkdirSync(o.outDir, { recursive: true });
  const base = fileBase(R, o.outDir);
  const brand = { whatsapp: o.whatsapp || '' };
  writeFileSync(base + '.json', JSON.stringify(R, null, 2));
  writeFileSync(base + '-report.html', renderReport(R, { brand }));
  writeFileSync(base + '-mini.html', renderReport(R, { mini: true, brand }));
  return { summary: resultCard(R), files: { full: base + '-report.html', mini: base + '-mini.html', json: base + '.json' } };
}

// What the result card needs (small, serialisable).
export function resultCard(R) {
  const s = summarize(R);
  const top = s.quickWins.map((id) => R.issues.find((x) => x.id === id)).filter(Boolean).slice(0, 5)
    .map((i) => ({ id: i.id, sev: i.sev, en: i.en, ar: i.ar, pages: i.scope === 'page' ? i.count : null }));
  return {
    site: s.site, host: R.site.host, grade: s.grade, scores: s.scores, scoring: s.scoring, critical: s.critical, pages: s.pages, durationSec: s.durationSec,
    geo: R.geo && R.geo.pages ? { avg: R.geo.avg, pass: R.geo.pass, pages: R.geo.pages } : null,
    psi: R.psi ? (R.psi.error ? { error: R.psi.error } : { performance: R.psi.performance, lcp: R.psi.lcp, cls: R.psi.cls, tbt: R.psi.tbt, seo: R.psi.seo }) : null,
    top, whatsappSummary: whatsappSummary(R.scores.overall, top),
  };
}

// Short Arabic text for WhatsApp: score and 3 top fixes in plain words. No link (not even the domain).
export function whatsappSummary(score, top) {
  const lines = top.slice(0, 3).map((i, n) => `${n + 1}. ${i.ar}`);
  return `فحصت موقعكم، والنتيجة ${score} من 100.\nأهم 3 أشياء بتحسّن ظهوركم على جوجل:\n${lines.join('\n')}\nإذا بتحبوا، بشرحلكم كل نقطة هون على واتساب.`;
}

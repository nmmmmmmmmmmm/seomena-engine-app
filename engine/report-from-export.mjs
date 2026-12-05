#!/usr/bin/env node
// Turns a compact export (SeoMenaExport() / BayyenExport() from the in-page core runner) into the full bilingual reports.
//   node report-from-export.mjs export.json [--psi psi.json] [--name client-name] [--whatsapp 9627XXXXXXXX] [--out reports]
// --psi accepts either the raw PageSpeed Insights API response or the engine's psi object.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { RULES, finalize, applyPsi, psiFromJson, VERSION } from './src/engine.js';
import { SeoGeo } from './src/geo.js';
import { renderReport } from './src/report.js';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i === -1 ? d : args[i + 1]; };
if (!args[0]) { console.log('Usage: node report-from-export.mjs export.json [--psi psi.json] [--name name] [--whatsapp num] [--out dir]'); process.exit(1); }
const D = JSON.parse(readFileSync(args[0], 'utf8'));
const fill = (s, v) => s.replace(/\{(\w)\}/g, (_, k) => (v[k] != null ? v[k] : ''));
const abs = (p) => D.site.origin + encodeURI(p);
const R = {
  engine: 'SEO MENA Engine', version: VERSION, runtime: 'browser', startedAt: D.startedAt, durationSec: D.durationSec, site: D.site, robots: D.robots, sitemap: D.sitemap,
  soft404: D.soft404, llms: D.llms, crawl: D.crawl, geo: D.geo || null, entity: D.entity, stats: D.stats, hostChecks: D.hostChecks || null, psi: D.psi || null,
  linkCheck: { checked: D.linkCheck.checked, redirectLinks: D.linkCheck.redirectLinks, broken: (D.linkCheck.broken || []).map(([to, status, from]) => ({ to: abs(to), status, from: abs(from) })) },
  issues: D.issues.filter(([id]) => RULES[id]).map(([id, sev, count, share, ex, vars]) => { const r = RULES[id]; const v = vars || {}; return { id, cat: r[0], sev, scope: r[2], effort: r[3], count, share, vars: v, en: fill(r[4], v), ar: fill(r[5], v), fixEn: r[6], fixAr: r[7], examples: (ex || []).map((e) => e.split('  ←  ').map(abs).join('  ←  ')) }; }),
  pages: D.pages.map(([u, status, words, tl, h1n, schema, ms, noAlt, imgs, g]) => ({ url: abs(u), status, words, title: 'x'.repeat(tl || 0), h1n, schema: schema ? schema.split(',') : [], ms, noAlt, imgs,
    geo: g ? { G: g[0], hits: g[1], pass: g[0] >= 0.7 && g[1] >= 12, bands: Object.fromEntries(SeoGeo.PILLARS.map((x, i) => [x.id, +String(g[2])[i]])), applicable: !!g[3], fixes: g[4] ? g[4].split(',') : [] } : null })),
};
const psiFile = flag('psi');
if (psiFile) { const j = JSON.parse(readFileSync(psiFile, 'utf8')); applyPsi(R, j.lighthouseResult || j.error ? psiFromJson(j) : j); } else finalize(R);
const out = flag('out', 'reports'); mkdirSync(out, { recursive: true });
const base = join(out, (flag('name') || R.site.host).replace(/[^a-z0-9.-]/gi, '_') + '-' + R.startedAt.slice(0, 10));
const brand = { whatsapp: flag('whatsapp', '') || '' };
writeFileSync(base + '-report.html', renderReport(R, { brand }));
writeFileSync(base + '-mini.html', renderReport(R, { mini: true, brand }));
console.log(`${R.site.final} → ${R.scores.overall}/100 (${R.grade}) · ${JSON.stringify(R.scores)}\nSaved: ${base}-report.html · ${base}-mini.html`);

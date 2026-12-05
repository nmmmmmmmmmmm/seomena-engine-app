// Rebuilds a full result from the compact browser export of the real trackjo.com run, then renders the reports.
import { readFileSync, writeFileSync } from 'node:fs';
import { RULES, finalize, VERSION } from '../src/engine.js';
import { renderReport } from '../src/report.js';

const D = JSON.parse(readFileSync(new URL('./trackjo-2026-11-08.json', import.meta.url), 'utf8'));
const fill = (s, v) => s.replace(/\{(\w)\}/g, (_, k) => (v[k] != null ? v[k] : ''));
const psiError = 'blocked by the site security policy (CSP) + shared free quota used up — needs our own free API key';
const vars = { img_alt: { x: D.stats.imagesNoAlt }, psi_failed: { x: psiError } };
const abs = (p) => D.site.origin + encodeURI(p);
const R = {
  engine: 'Bayyen Engine', version: VERSION, runtime: 'browser', startedAt: D.startedAt, durationSec: D.durationSec,
  site: D.site, robots: D.robots, sitemap: D.sitemap, soft404: D.soft404, llms: D.llms, crawl: D.crawl, entity: D.entity, stats: D.stats,
  linkCheck: { checked: D.link.checked, broken: [], redirectLinks: D.link.redirectLinks },
  psi: { strategy: 'mobile', error: psiError },
  issues: D.issues.filter(([id]) => id !== 'no_author').map(([id, sev, count, share, ex]) => { const r = RULES[id]; const v = vars[id] || {}; return { id, cat: r[0], sev, scope: r[2], effort: r[3], count, share, en: fill(r[4], v), ar: fill(r[5], v), fixEn: r[6], fixAr: r[7], examples: ex.map(abs) }; }),
  pages: D.pages.map(([u, status, words, tl, h1n, schema, ms, noAlt, imgs]) => ({ url: abs(u), status, words, title: 'x'.repeat(tl), h1n, schema: schema ? schema.split(',') : [], ms, noAlt, imgs })),
};
finalize(R);
const brand = { whatsapp: '' };
writeFileSync('/mnt/user-data/outputs/back-on-track-website-audit-2026-11-08.html', renderReport(R, { brand }));
console.log(JSON.stringify(R.scores), R.grade, R.quickWins.join(','));

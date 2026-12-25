// Audit job: calls the engine exactly like engine/cli.mjs (same env, same report files), with progress and cancel.
import { DOMParser } from 'linkedom';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { runAudit, summarize, VERSION } from '../../engine/src/engine.js';
import { renderReport } from '../../engine/src/report.js';
import { explainOpenError } from './certificate.mjs';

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
 * @param {(R:object)=>object|null} [o.offsite]  facts from outside the website for this audit (backend/offsite.mjs); they never change the score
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
  const R = await runAudit({ url: o.url, maxPages: o.maxPages, psi, psiKey: psi ? o.psiKey : '', signal: o.signal, ...(o.engineOpts || {}) }, env).catch(async (e) => { if (e && e.name === 'AbortError') throw e; throw new Error(await explainOpenError(e && e.message, o.url)); });
  if (o.offsite) { try { R.offsite = o.offsite(R); } catch (e) { onProgress({ line: `The facts from outside the website could not be read: ${String((e && e.message) || e).slice(0, 160)}` }); } }
  return writeAudit(R, fileBase(R, o.outDir), { whatsapp: o.whatsapp || '' });
}

/** Write the three files of one audit. Used again when facts from outside the website are added later. */
export function writeAudit(R, base, brand) {
  mkdirSync(dirname(base), { recursive: true }); if (brand.whatsapp) R.brand = brand; // the number of the report button, for writing the reports again
  writeFileSync(base + '.json', JSON.stringify(R, null, 2));
  writeFileSync(base + '-report.html', renderReport(R, { brand }));
  writeFileSync(base + '-mini.html', renderReport(R, { mini: true, brand }));
  return { summary: resultCard(R), files: { full: base + '-report.html', mini: base + '-mini.html', json: base + '.json' } };
}

/** Add facts from outside the website to a saved audit and write its reports again. The website is not read a second time. */
export function updateOffsite(jsonFile, offsite) {
  const R = JSON.parse(readFileSync(jsonFile, 'utf8')); R.offsite = offsite(R);
  return writeAudit(R, jsonFile.replace(/\.json$/, ''), R.brand || { whatsapp: '' });
}

// What the result card needs (small, serialisable).
export function resultCard(R) {
  const s = summarize(R);
  const top = s.quickWins.map((id) => R.issues.find((x) => x.id === id)).filter(Boolean).slice(0, 5)
    .map((i) => ({ id: i.id, sev: i.sev, en: i.en, ar: i.ar, pages: i.scope === 'page' ? i.count : null }));
  return {
    site: s.site, host: R.site.host, grade: s.grade, scores: s.scores, points: s.points, small: s.small, cap: s.cap, reach: s.reach, scoring: s.scoring, critical: s.critical, coverage: s.coverage || null, pages: s.pages, durationSec: s.durationSec,
    geo: R.geo && R.geo.pages ? { avg: R.geo.avg, pass: R.geo.pass, pages: R.geo.pages } : null,
    psi: R.psi ? (R.psi.error ? { error: R.psi.error } : { performance: R.psi.performance, lcp: R.psi.lcp, cls: R.psi.cls, tbt: R.psi.tbt, seo: R.psi.seo }) : null,
    offsite: R.offsite ? { measured: R.offsite.measured, fix: R.offsite.fix, ok: R.offsite.ok, info: R.offsite.info, unknown: R.offsite.unknown, items: R.offsite.items.map(({ id, part, state, weight, en, fixEn, date, byEn }) => ({ id, part, state, weight, en, fixEn, date, byEn })) } : null,
    top, whatsappSummary: whatsappSummary(R.scores.overall, top),
  };
}

// Findings that Google's own pages tie to finding, reading, indexing or showing a page (research/RULES-EVIDENCE.md). The others help visitors,
// screen readers or other machines; Google says of some of them that they do not change the ranking.
const FOR_GOOGLE = new Set(['not_https', 'http_no_redirect', 'host_duplicate', 'robots_error', 'robots_blocks_all', 'robots_blocks_pages', 'resources_blocked', 'sitemap_missing', 'pages_error', 'noindex', 'canonical_cross', 'canonical_other', 'canonical_redirect', 'address_twice', 'orphan_pages',
  'title_missing', 'title_duplicate', 'title_language', 'home_no_city', 'copied_pages', 'empty_pages', 'no_arabic', 'untranslated', 'no_viewport', 'no_hreflang', 'img_alt', 'lcp_slow', 'cls_high', 'geo_stuffing', 'geo_hidden_text', 'geo_hidden_links', 'geo_injection']); // a hacked website is a matter of its own: to clean it is more than "a thing that improves your visibility"

// WhatsApp turns every address into a link. A bracket with an address in it is left out; an address in the sentence becomes "another address".
const ADDRESS = /(?:https?:\/\/|www\.)(?:[^\s()،]|\([^\s()،]*\))+|(?<![\w.-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?!(?:txt|xml|php|html?|json|js|css|png|jpe?g|webp|pdf|svg|gz)\b)(?:xn--[a-z0-9-]+|[a-z]{2,})(?:\/(?:[^\s()،]|\([^\s()،]*\))*)?|(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])(?:\/(?:[^\s()،]|\([^\s()،]*\))*)?|(?<![\p{L}\p{N}.-])[\p{L}\p{N}-]+\.(?:الاردن|امارات|السعودية|السعوديه|قطر|عمان|فلسطين|مصر|المغرب|تونس|عراق|سورية|سوريا|سودان|موريتانيا|البحرين|الجزائر|شبكة|موقع|بازار|كوم)(?!\p{L})(?:\/(?:[^\s()،]|\([^\s()،]*\))*)?/giu;
const noLinks = (t) => { let n = 0; return t.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, (b) => (b.search(ADDRESS) >= 0 ? '' : b)).replace(ADDRESS, () => (n++ ? 'عنوان الموقع' : 'عنوان آخر')).replace('العنوان عنوان آخر', 'عنواناً آخر'); };
// Short Arabic text for WhatsApp: score and 3 top fixes in plain words. No link (not even the domain). It speaks of Google only when all three have to do with Google.
export function whatsappSummary(score, top) {
  const list = top.slice(0, 3); if (score == null || !list.length) return ''; const lines = list.map((i, n) => `${n + 1}. ${noLinks(i.ar)}`);
  const intro = list.length === 3 && list.every((i) => FOR_GOOGLE.has(i.id)) ? 'أهم 3 أشياء بتحسّن ظهوركم على جوجل:' : list.length === 1 ? 'أهم ملاحظة على الموقع:' : 'أهم الملاحظات على الموقع:';
  return `فحصت موقعكم، والنتيجة ${score} من 100.\n${intro}\n${lines.join('\n')}\nإذا بتحبوا، بشرحلكم كل نقطة هون على واتساب.`;
}

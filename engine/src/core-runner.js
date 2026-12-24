// Minimal in-page runner used by Claude: no report or overlay, small size, compact export.
// 1) SeoMenaStart({maxPages:30}) (old name BayyenStart)  2) poll window.__bs ('running' → 'done')  3) JSON.stringify(SeoMenaExport())
const NOISE = new Set(['PostalAddress', 'GeoCoordinates', 'City', 'Country', 'ListItem', 'Question', 'Answer', 'OpeningHoursSpecification', 'ContactPoint', 'AggregateRating', 'EducationalOccupationalCredential', 'ImageObject', 'SearchAction', 'EntryPoint', 'ReadAction']);
const pathOf = (u) => { try { const x = new URL(u); return decodeURIComponent(x.pathname + x.search); } catch (e) { return u; } };
const eachAddress = (e, f) => e.split(/(  ←  |  =  )/).map((x, i) => (i % 2 ? x : f(x))).join(''); // "dead page ← page that links to it", "address = the same page"
window.BZ = { runAudit, summarize, finalize, applyPsi, psiFromJson, psiUrl };
window.BayyenStart = function (o) {
  window.__bs = 'running'; window.__bsum = null;
  runAudit(Object.assign({ url: location.origin + '/', maxPages: 30, concurrency: 3 }, o || {}), { runtime: 'browser', parse: (h) => new DOMParser().parseFromString(h, 'text/html'), log: (m) => { window.__bp = m; } })
    .then((R) => { window.__bayyen = R; window.__bsum = summarize(R); window.__bs = 'done'; })
    .catch((x) => { window.__bs = 'error: ' + ((x && x.message) || x); });
  return 'started';
};
window.BayyenExport = function () {
  const R = window.__bayyen; if (!R) return null;
  return {
    v: 2, geo: R.geo || null, site: R.site, robots: R.robots, sitemap: R.sitemap, soft404: R.soft404, llms: R.llms, crawl: R.crawl, startedAt: R.startedAt, durationSec: R.durationSec, psi: R.psi, entity: R.entity, stats: R.stats, hostChecks: R.hostChecks, coverage: R.coverage || null,
    linkCheck: { checked: R.linkCheck.checked, redirectLinks: R.linkCheck.redirectLinks, broken: R.linkCheck.broken.slice(0, 10).map((b) => [pathOf(b.to), b.status, pathOf(b.from)]) },
    issues: R.issues.map((i) => [i.id, i.sev, i.count, i.share, i.examples.map((e) => eachAddress(e, pathOf)), i.vars || {}, i.variant || null]),
    pages: R.pages.map((p) => [pathOf(p.url), p.status, p.words == null ? null : p.words, (p.title || '').length, p.h1n == null ? null : p.h1n, (p.schema || []).filter((t) => !NOISE.has(t)).slice(0, 3).join(','), p.ms, p.noAlt || 0, p.imgs || 0, p.geo ? [p.geo.G, p.geo.hits, SeoGeo.PILLARS.map((x) => p.geo.bands[x.id]).join(''), p.geo.applicable ? 1 : 0, p.geo.fixes.slice(0, 3).join(',')] : null]),
  };
};

window.SeoMenaStart = window.BayyenStart; window.SeoMenaExport = window.BayyenExport;

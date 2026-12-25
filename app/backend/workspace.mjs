// Client workspace: what the app knows about one client beyond the intake form: the keyword plan, the page plan, the history
// of audits and metrics, and the last Search Console snapshot. Stored as reports/workspace/<clientId>.json (no keys, no phone
// numbers). The Home screen joins it with the reports folder to show where the client stands and what to do next.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { InputError } from './validate.mjs';
import { displayName, slug } from './strategy/intake.mjs';
import { comparable } from '../../engine/src/scoring.js';
import { addressOf } from '../../engine/src/serp.js';

export const PAGE_STATUSES = ['To do', 'In progress', 'Done'];
const STAGE = { 'To do': 0, 'In progress': 1, Done: 2 };
const ID_RE = /^[\p{L}\p{N}._-]{1,80}$/u;
const DAY = 86400000;

export const wsDir = (reportsDir) => join(reportsDir, 'workspace');
function wsFile(reportsDir, id) {
  id = String(id ?? '');
  if (!ID_RE.test(id) || id.startsWith('.')) throw new InputError('That client is not valid.');
  return join(wsDir(reportsDir), id + '.json');
}
const empty = (id) => ({ client: id, keywords: [], pagePlan: [], competitors: [], audits: [], metrics: [], gscQueries: [], gsc: null, notes: [], updatedAt: null });

export function loadWs(reportsDir, id) {
  const f = wsFile(reportsDir, id);
  if (!existsSync(f)) return empty(id);
  try { return { ...empty(id), ...JSON.parse(readFileSync(f, 'utf8')), client: id }; } catch { return empty(id); }
}
export function saveWs(reportsDir, id, ws) {
  const f = wsFile(reportsDir, id); mkdirSync(wsDir(reportsDir), { recursive: true });
  const data = { ...ws, client: id, updatedAt: new Date().toISOString() };
  writeFileSync(f + '.tmp', JSON.stringify(data, null, 2)); renameSync(f + '.tmp', f);
  return data;
}

// ---- merging (Claude project imports and the app's own results) ----
const str = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);

export function cleanKeyword(k) {
  return { family: str(k.family, 160), verdict: ['GO', 'MAYBE', 'NO'].includes(k.verdict) ? k.verdict : 'MAYBE', score: num(k.score), page: str(k.page, 200),
    variants: (Array.isArray(k.variants) ? k.variants : String(k.variants || '').split('·')).map((x) => str(x, 120)).filter(Boolean).slice(0, 12),
    language: str(k.language, 20), intent: str(k.intent, 60), evidence: str(k.evidence, 300), whoRanks: str(k.whoRanks, 300) };
}
export function cleanPage(p) {
  return { priority: str(p.priority, 10), page: str(p.page, 200), keyword: str(p.keyword, 160), title: str(p.title, 200), h1: str(p.h1, 200), change: str(p.change, 1200),
    secondary: (Array.isArray(p.secondary) ? p.secondary : String(p.secondary || '').split('·')).map((x) => str(x, 120)).filter(Boolean).slice(0, 10),
    week: str(p.week, 30), status: PAGE_STATUSES.includes(p.status) ? p.status : 'To do' };
}
export function mergeInto(ws, add) {
  const out = { ...ws };
  if (Array.isArray(add.keywords) && add.keywords.length) {
    const byFamily = new Map(out.keywords.map((k) => [k.family, k]));
    for (const k of add.keywords.map(cleanKeyword).filter((k) => k.family)) byFamily.set(k.family, k);
    out.keywords = [...byFamily.values()].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }
  if (Array.isArray(add.pagePlan) && add.pagePlan.length) {
    const key = (p) => `${p.page}|${p.keyword}`;
    const have = new Map(out.pagePlan.map((p) => [key(p), p]));
    for (const p of add.pagePlan.map(cleanPage).filter((p) => p.page)) {
      const old = have.get(key(p));
      // Keep whichever status is further along: the app may have moved a page on since the import was made.
      have.set(key(p), old && STAGE[old.status] > STAGE[p.status] ? { ...p, status: old.status } : p);
    }
    out.pagePlan = [...have.values()];
  }
  if (Array.isArray(add.competitors) && add.competitors.length) {
    const have = new Map(out.competitors.map((c) => [c.domain, c]));
    for (const c of add.competitors) { const domain = str(c.domain, 120).toLowerCase(); if (domain) have.set(domain, { domain, note: str(c.note, 300) }); }
    out.competitors = [...have.values()];
  }
  if (Array.isArray(add.audits) && add.audits.length) {
    const key = (a) => `${a.date}|${a.score}|${a.note}`;
    const have = new Map(out.audits.map((a) => [key(a), a]));
    for (const a of add.audits) { const x = { date: date(a.date), score: num(a.score), geo16: num(a.geo16), note: str(a.note, 300), source: str(a.source || 'import', 40) }; if (x.date && x.score != null) have.set(key(x), x); }
    out.audits = [...have.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  if (Array.isArray(add.metrics) && add.metrics.length) {
    const key = (m) => `${m.date}|${m.metric}`;
    const have = new Map(out.metrics.map((m) => [key(m), m]));
    for (const m of add.metrics) { const x = { date: date(m.date), metric: str(m.metric, 60), value: num(m.value), note: str(m.note, 200), source: str(m.source || 'import', 40) }; if (x.date && x.metric && x.value != null) have.set(key(x), x); }
    out.metrics = [...have.values()].sort((a, b) => a.date.localeCompare(b.date) || a.metric.localeCompare(b.metric));
  }
  if (Array.isArray(add.gscQueries) && add.gscQueries.length) {
    out.gscQueries = add.gscQueries.map((q) => ({ query: str(q.query, 200), impressions: num(q.impressions) ?? 0, clicks: num(q.clicks) ?? 0, position: num(q.position), language: str(q.language, 20), date: date(q.date) })).filter((q) => q.query).slice(0, 500);
  }
  if (Array.isArray(add.notes) && add.notes.length) out.notes = [...new Set([...out.notes, ...add.notes.map((n) => str(n, 600)).filter(Boolean)])].slice(-50);
  return out;
}

export function setPageStatus(ws, index, status) {
  if (!PAGE_STATUSES.includes(status)) throw new InputError('Unknown page status.');
  if (!Number.isInteger(index) || index < 0 || index >= ws.pagePlan.length) throw new InputError('Unknown page.');
  const out = { ...ws, pagePlan: ws.pagePlan.map((p, i) => (i === index ? { ...p, status } : p)) };
  return out;
}

// Search Console snapshot from the live connection: the latest totals go into the metrics history (one point a day).
export function addGscSnapshot(ws, snap, now = new Date()) {
  const d = (snap.range && snap.range.end) || now.toISOString().slice(0, 10);
  const t = snap.totals && snap.totals.cur;
  const metrics = t ? [
    { date: d, metric: `gsc.impressions${snap.days}`, value: t.impressions, source: 'search console' },
    { date: d, metric: `gsc.clicks${snap.days}`, value: t.clicks, source: 'search console' },
    { date: d, metric: `gsc.position${snap.days}`, value: t.position, source: 'search console' },
    { date: d, metric: `gsc.queries${snap.days}`, value: snap.queryCount, source: 'search console' },
    ...(snap.ai && snap.ai.cur ? [
      { date: d, metric: `gsc.aiImpressions${snap.days}`, value: snap.ai.cur.impressions, source: 'search console' },
      { date: d, metric: `gsc.aiClicks${snap.days}`, value: snap.ai.cur.clicks, source: 'search console' },
    ] : []),
  ] : [];
  const merged = mergeInto(ws, { metrics });
  merged.gsc = { siteUrl: snap.siteUrl, days: snap.days, country: snap.country || '', range: snap.range, totals: snap.totals, opportunities: (snap.opportunities || []).slice(0, 20), topQueries: (snap.queries || []).slice(0, 20), ai: snap.ai && snap.ai.cur ? { cur: snap.ai.cur, prev: snap.ai.prev, pages: snap.ai.pages.slice(0, 10) } : null, at: now.toISOString() };
  return merged;
}

// ---- Home overview ----
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[_\s]+/g, ' ').trim();
/**
 * What the screens get as the address of a business. audit: its website; top10: what to look for in Google's results; domain: what an AI answer can be searched for.
 * A business with a page on Facebook has only the second one: facebook.com is not its website, and an answer that names facebook.com does not name it.
 */
export function addressFields(website) {
  const A = addressOf(website); if (!A) return { audit: '', top10: '', domain: '' }; const plain = A.url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');
  return { audit: A.own ? plain : '', top10: plain, domain: A.own && A.host !== 'sites.google.com' ? plain.split('/')[0] : '' };
}
export const hostOf = (u) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const daysSince = (d, now) => (d ? Math.floor((now - new Date(d + 'T12:00:00Z')) / DAY) : null);

/**
 * Everything the Home screen shows for one client.
 * reports: listReports() rows; projects: content projects (with client and score); labs: GEO Lab JSON summaries.
 */
export function clientOverview({ id, intake, ws, reports = [], projects = [], labs = [], gsc = {}, now = new Date() }) {
  const host = hostOf(intake.website);
  const names = new Set([intake.nameEn, intake.nameAr, ...(intake.aliases || []), slug(displayName(intake))].filter(Boolean).map(norm));
  const audits = reports.filter((r) => r.type === 'full' && r.site.replace(/^www\./, '') === host);
  const vis = reports.filter((r) => r.type === 'visibility' && names.has(norm(r.site)));
  const strat = reports.filter((r) => r.type === 'strategy' && names.has(norm(r.site)));
  const mine = projects.filter((p) => p.client === id);
  const myLabs = labs.filter((l) => l.client === id);

  const auditSeries = [...(ws.audits || []).map((a) => ({ date: a.date, score: a.score, source: a.source || 'import', note: a.note })),
    ...audits.filter((a) => a.score != null).map((a) => ({ date: a.date, score: Number(a.score), source: 'app', noSpeed: a.noSpeed, critical: a.critical, scores: a.scores, points: a.points, small: a.small, cap: a.cap, reach: a.reach, scoring: a.scoring }))]
    .sort((a, b) => a.date.localeCompare(b.date));
  // One line joins only scores that may be compared: the same rule set, counted on the parts all of them have.
  const same = comparable(auditSeries); const auditTrend = { points: same.rows.map((x) => ({ date: x.date, value: x.value })), without: same.without, left: same.left };
  const series = {};
  for (const m of ws.metrics || []) (series[m.metric] ||= []).push({ date: m.date, value: m.value });
  const latest = (metric) => { const s = series[metric]; return s && s.length ? s[s.length - 1] : null; };

  const lastAudit = audits[0] || null; const lastVis = vis[0] || null; const lastStrat = strat[0] || null;
  const steps = [];
  const add = (priority, text, action) => steps.push({ priority, text, action });
  if (!host) add(1, 'Add the website address to this client (Client strategy).', { screen: 'strategy', client: id });
  const imported = (ws.audits || []).length ? ws.audits[ws.audits.length - 1] : null;
  if (host && !lastAudit && imported) add(3, `The last audit (${imported.score} on ${imported.date}) was done outside the app. Run one here to track changes.`, { screen: 'audit', site: host });
  else if (host && !lastAudit) add(2, `Run the first audit of ${host}.`, { screen: 'audit', site: host });
  else if (lastAudit && daysSince(imported && imported.date > lastAudit.date ? imported.date : lastAudit.date, now) > 30) add(3, `The last audit is ${daysSince(imported && imported.date > lastAudit.date ? imported.date : lastAudit.date, now)} days old. Run it again.`, { screen: 'audit', site: host });
  if (!intake.gscProperty) add(4, 'Add the Search Console property so the app can pull real queries.', { screen: 'home', edit: true });
  else if (!gsc.connected) add(4, 'Connect Google Search Console to pull real queries and clicks.', { screen: gsc.configured ? 'gsc' : 'settings', focus: 'gsc' });
  const opp = ws.gsc && ws.gsc.opportunities ? ws.gsc.opportunities.length : 0;
  if (opp) add(3, `${opp} queries are on page 1 to 2 with few clicks. Improve the pages they land on.`, { screen: 'gsc' });
  const todo = (ws.pagePlan || []).map((p, index) => ({ ...p, index })).filter((p) => p.status !== 'Done');
  for (const p of todo.slice(0, 3)) add(5, `Write «${p.keyword}» for ${p.page}${p.week ? ` (${p.week})` : ''}.`, { screen: 'content', keyword: p.keyword, title: p.title, page: p.index });
  for (const p of mine.filter((x) => x.score != null && x.competitorAvg != null && x.score < x.competitorAvg).slice(0, 2)) add(5, `«${p.keyword}» scores ${p.score}; the competitors average ${p.competitorAvg}. Keep writing.`, { screen: 'content', project: p.id });
  if (!lastVis) add(6, 'Set up the AI visibility questions for this brand.', { screen: 'visibility' });
  else if (daysSince(lastVis.date, now) > 30) add(6, `The last AI visibility run is ${daysSince(lastVis.date, now)} days old.`, { screen: 'visibility' });
  if (!lastStrat && !(ws.keywords || []).length) add(7, 'Run the Client strategy to get keywords and a page plan.', { screen: 'strategy', client: id });
  steps.sort((a, b) => a.priority - b.priority);

  return {
    id, name: displayName(intake), nameAr: intake.nameAr, website: intake.website, host, gscProperty: intake.gscProperty || '', aliases: intake.aliases || [],
    locations: intake.locations, countries: intake.countries, competitors: [...(intake.competitors || []).map((c) => ({ domain: hostOf(c.website) || c.name, note: c.name })), ...(ws.competitors || [])].filter((c, i, a) => c.domain && a.findIndex((x) => x.domain === c.domain) === i),
    audit: lastAudit ? { date: lastAudit.date, score: lastAudit.score, path: lastAudit.path, noSpeed: lastAudit.noSpeed } : null, auditSeries: auditSeries.map(({ scores, scoring, critical, ...a }) => a), auditTrend,
    visibility: lastVis ? { date: lastVis.date, score: lastVis.score, path: lastVis.path } : null,
    strategy: lastStrat ? { date: lastStrat.date, score: lastStrat.score, path: lastStrat.path } : null,
    content: mine.slice(0, 8), labs: myLabs.slice(0, 5),
    keywords: ws.keywords || [], pagePlan: ws.pagePlan || [], gsc: ws.gsc || null, gscQueries: ws.gscQueries || [],
    metrics: { series, gscImpressions: latest('gsc.impressions28'), gscClicks: latest('gsc.clicks28'), gscPosition: latest('gsc.position28'), gscQueries: latest('gsc.queries28'), aiImpressions: latest('gsc.aiImpressions28'), aiClicks: latest('gsc.aiClicks28'), indexed: latest('google.siteResults'), linkedin: latest('linkedin.followers'), reviews: latest('gbp.reviews') },
    steps: steps.slice(0, 8), notes: ws.notes || [], updatedAt: ws.updatedAt,
  };
}

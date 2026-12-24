// Claude sync folder: how the app and Claude share data through a folder that a Claude session can read (the "website" folder
// on the laptop is linked to Claude). Two parts:
//  · inbox/  JSON files that Claude writes (format "seomena-engine-import"): clients, keyword and page plans, history, leads.
//            The app shows them on Home, previews what would change, and imports only after the user presses Import.
//  · outbox/ a short Markdown summary of every result the app saves (audits, AI visibility, strategy, content, GEO Lab,
//            Search Console, the lead pipeline) plus INDEX.md, so a later Claude chat can read where things stand.
// Nothing here holds API keys or tokens. Outbox summaries leave out phone numbers.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, renameSync } from 'node:fs';
import { join, basename } from 'node:path';
import { InputError } from './validate.mjs';
import { normalizeIntake, displayName, slug as clientSlug, saveClient, loadClient, clientPath } from './strategy/intake.mjs';
import { loadWs, saveWs, mergeInto, hostOf } from './workspace.mjs';
import { phoneKey } from './leadlog.mjs';
import { WIN_LABEL } from './strategy/score.mjs';

export const IMPORT_FORMAT = 'seomena-engine-import';
const MAX_IMPORT = 5 * 1024 * 1024;
const NAME_RE = /^[\p{L}\p{N} ._()-]{1,120}\.json$/u;

export function defaultSyncDir({ desktop, documents, exists = existsSync }) {
  const site = desktop ? join(desktop, 'website') : '';
  return site && exists(site) ? join(site, 'claude-sync') : join(documents, 'SEO MENA Engine', 'claude-sync');
}
export function ensureSyncDir(dir) { for (const d of ['inbox', 'outbox']) mkdirSync(join(dir, d), { recursive: true }); return dir; }

// ---- inbox ----
export function readImport(file) {
  const st = statSync(file);
  if (st.size > MAX_IMPORT) throw new InputError('That import file is too large (over 5 MB).');
  let j; try { j = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { throw new InputError('That import file is not valid JSON.'); }
  if (!j || j.format !== IMPORT_FORMAT) throw new InputError('That file is not an SEO MENA Engine import.');
  if (j.version !== 1) throw new InputError(`This app reads import version 1; the file is version ${j.version}. Update the app.`);
  const clients = Array.isArray(j.clients) ? j.clients.slice(0, 20) : [];
  const leads = Array.isArray(j.leads) ? j.leads.slice(0, 5000) : [];
  return { createdAt: String(j.createdAt || ''), source: String(j.source || '').slice(0, 300), title: String(j.title || basename(file)).slice(0, 200), clients, leads, notes: Array.isArray(j.notes) ? j.notes.map(String).slice(0, 20) : [] };
}

export function listInbox(dir) {
  const inbox = join(dir, 'inbox'); if (!existsSync(inbox)) return [];
  const out = [];
  for (const name of readdirSync(inbox)) {
    if (!NAME_RE.test(name)) continue;
    const f = join(inbox, name); let st; try { st = statSync(f); } catch { continue; }
    if (!st.isFile()) continue;
    let info = null; let error = null;
    try { const b = readImport(f); info = { title: b.title, source: b.source, createdAt: b.createdAt, clients: b.clients.length, leads: b.leads.length }; } catch (e) { error = e.message; }
    out.push({ name, size: st.size, mtime: st.mtimeMs, info, error });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}
export function inboxFile(dir, name) {
  name = String(name || '');
  if (!NAME_RE.test(name) || name.includes('/') || name.includes('\\')) throw new InputError('That import file is not valid.');
  const f = join(dir, 'inbox', name);
  if (!existsSync(f)) throw new InputError('That import file is no longer in the inbox.');
  return f;
}
export function markImported(dir, name) {
  const done = join(dir, 'inbox', 'imported'); mkdirSync(done, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  renameSync(inboxFile(dir, name), join(done, name.replace(/\.json$/, `.${stamp}.json`)));
}

const clientIdOf = (intake) => clientSlug(displayName(normalizeIntake(intake)));

/** What an import would change, without changing anything. */
export function previewImport(bundle, { clientsDir, phones = new Set() }) {
  const clients = bundle.clients.map((c) => {
    try {
      const intake = normalizeIntake(c.intake || {}); const id = clientSlug(displayName(intake));
      const w = c.workspace || {};
      return { id, name: displayName(intake), website: intake.website, exists: existsSync(clientPath(clientsDir, id)), keywords: (w.keywords || []).length, pages: (w.pagePlan || []).length, metrics: (w.metrics || []).length, audits: (w.audits || []).length, gscQueries: (w.gscQueries || []).length };
    } catch (e) { return { error: e.message }; }
  });
  const seen = new Set(); let fresh = 0; let known = 0;
  for (const l of bundle.leads) { const k = phoneKey(l.phone); if (k && (phones.has(k) || seen.has(k))) known++; else fresh++; if (k) seen.add(k); }
  return { title: bundle.title, source: bundle.source, createdAt: bundle.createdAt, clients, leads: { total: bundle.leads.length, fresh, known }, notes: bundle.notes };
}

/**
 * Apply an import. Clients that exist keep their own answers; only empty fields (website, other names, Search Console
 * property, competitors) are filled. Workspace data is merged (page statuses never move backwards); leads go through the
 * lead log's own import (one row per phone, statuses only move forward).
 */
export function applyImport(bundle, { reportsDir, clientsDir, leadLog }) {
  const done = { clients: [], leads: null };
  for (const c of bundle.clients) {
    const intake = normalizeIntake(c.intake || {}); const id = clientSlug(displayName(intake));
    let created = false;
    if (existsSync(clientPath(clientsDir, id))) {
      const cur = loadClient(clientsDir, id); let changed = false;
      for (const k of ['website', 'gscProperty']) if (!cur[k] && intake[k]) { cur[k] = intake[k]; changed = true; }
      for (const k of ['aliases', 'competitors', 'locations']) if (!(cur[k] || []).length && (intake[k] || []).length) { cur[k] = intake[k]; changed = true; }
      if (changed) saveClient(clientsDir, cur);
    } else { saveClient(clientsDir, intake); created = true; }
    const ws = mergeInto(loadWs(reportsDir, id), c.workspace || {});
    saveWs(reportsDir, id, ws);
    done.clients.push({ id, name: displayName(intake), created, keywords: ws.keywords.length, pages: ws.pagePlan.length, metrics: ws.metrics.length });
  }
  if (bundle.leads.length && leadLog) done.leads = leadLog.importRows(bundle.leads);
  return done;
}

// ---- outbox ----
const fileSlug = (s) => String(s || '').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
const esc = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\r?\n/g, ' ');
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);

/** Write one summary into outbox/ and refresh INDEX.md. Returns the file name. */
export function writeOutbox(dir, { kind, title, client = '', date = new Date().toISOString().slice(0, 10), headline = '', md }) {
  const out = join(dir, 'outbox'); mkdirSync(out, { recursive: true });
  const name = `${date}-${kind}-${fileSlug(title)}.md`;
  writeFileSync(join(out, name), md.endsWith('\n') ? md : md + '\n');
  const idxFile = join(out, 'index.json');
  let idx = []; try { idx = JSON.parse(readFileSync(idxFile, 'utf8')); } catch { /* new index */ }
  idx = [{ file: name, kind, title, client, date, headline, at: new Date().toISOString() }, ...idx.filter((x) => x.file !== name)].slice(0, 300);
  writeFileSync(idxFile, JSON.stringify(idx, null, 2));
  const lines = ['# SEO MENA Engine: results for Claude', '', 'Written by the app after each saved result. Newest first. Each file is a short summary; the full reports stay in the reports folder.', '', '| Date | What | Client | Headline | File |', '|---|---|---|---|---|',
    ...idx.map((x) => `| ${x.date} | ${esc(x.kind)} | ${esc(x.client)} | ${esc(x.headline)} | [${esc(x.file)}](${encodeURI(x.file)}) |`)];
  writeFileSync(join(out, 'INDEX.md'), lines.join('\n') + '\n');
  return name;
}
export function outboxStatus(dir) {
  try { const idx = JSON.parse(readFileSync(join(dir, 'outbox', 'index.json'), 'utf8')); return { count: idx.length, last: idx[0] || null }; } catch { return { count: 0, last: null }; }
}

const head = (title, lines) => [`# ${title}`, '', ...lines].join('\n');
export function auditMd(result, { client = '' } = {}) {
  const s = result.summary; const sc = s.scores || {};
  const cats = ['tech', 'onpage', 'content', 'local', 'ai', 'geo', 'speed'].map((k) => `${k} ${sc[k] ?? 'n/a'}`).join(' · ');
  const noSpeed = sc.speed == null;
  return { kind: 'audit', title: s.host, client, headline: sc.overall == null ? 'no score: most pages could not be read' : `${sc.overall}/100 (grade ${s.grade}${noSpeed ? ', speed not measured' : ''})`, md: head(`Audit: ${s.host}`, [
    `- Date: ${new Date().toISOString().slice(0, 10)}${client ? ` · client: ${client}` : ''}`, `- Overall: ${sc.overall == null ? 'no score, most pages could not be read' : `**${sc.overall}/100**, grade ${s.grade}`}, ${s.pages} pages, rule set ${s.scoring || 'not saved'}${noSpeed ? '. Speed was not measured and is not in the score: do not compare it with a score that has speed' : ''}`, `- Categories: ${cats}`,
    s.geo ? `- Content checklist (GEO-16) average ${s.geo.avg}, ${s.geo.pass} of ${s.geo.pages} pages at 0.70 or more (not part of the score)` : '', s.psi && !s.psi.error ? `- PageSpeed mobile ${s.psi.performance ?? 'n/a'}` : '- PageSpeed not run',
    s.offsite && s.offsite.measured ? `- Off the website: ${s.offsite.fix} to fix, ${s.offsite.ok} OK, ${s.offsite.info} noted, ${s.offsite.unknown} not measured${s.offsite.fix ? ` (${s.offsite.items.filter((i) => i.state === 'fix').map((i) => i.id).join(', ')})` : ''}` : '- Off the website (Google profile, reviews, directories): not measured',
    '', '## Top fixes', ...(s.top || []).slice(0, 8).map((i) => `- (${i.sev}) ${i.en}${i.pages ? ` (${i.pages} pages)` : ''}`)].filter((x) => x !== '')) };
}
export function visibilityMd(card, { client = '' } = {}) {
  const o = card.overall || {}; const p100 = (x) => (x == null ? '—' : `${x}%`);
  return { kind: 'ai-visibility', title: card.brand, client, headline: `named in ${p100(o.mentionRate)} of answers`, md: head(`AI visibility: ${card.brand}`, [
    `- Date: ${String(card.at || '').slice(0, 10)} · ${o.answers ?? 0} answers, ${card.runs} runs per question`, `- Mention rate **${p100(o.mentionRate)}** (95% interval ${(o.ci95 || []).join('–')}%), share of AI voice ${p100(o.shareOfVoice)}, site cited ${p100(o.citedRate)}`, '- Do not compare results from different models.',
    '', '| Engine | Model | Mention rate | Share of voice | Cited |', '|---|---|---|---|---|', ...(card.byEngine || []).map((e) => `| ${e.engine} | ${e.model || 'not saved'} | ${p100(e.mentionRate)} | ${p100(e.shareOfVoice)} | ${p100(e.citedRate)} |`),
    '', '## Most cited domains', ...(card.topCited || []).slice(0, 8).map((d) => `- ${d.host} (${d.answers} ${d.answers === 1 ? 'answer' : 'answers'})`)]) };
}
export function strategyMd(card, { client = '' } = {}) {
  const c = card.counts || {};
  return { kind: 'strategy', title: card.client, client, headline: `${c.go} GO of ${c.keywords} keywords, ${c.clusters} pages`, md: head(`Client strategy: ${card.client}`, [
    `- Date: ${String(card.at || '').slice(0, 10)} · ${c.keywords} keywords (${c.go} GO, ${c.maybe} MAYBE, ${c.no} NO), ${c.pillars} pillars, ${c.clusters} pages (${c.create} new, ${c.improve} to improve), ${c.briefs} briefs`,
    `- Central entity: ${card.entity || '—'}`, '', '## Top keywords', '| Score | Verdict | Keyword | Intent | Winnability (0-5) |', '|---|---|---|---|---|',
    ...(card.topKeywords || []).slice(0, 20).map((k) => `| ${k.score} | ${k.verdict} | ${esc(k.keyword)} | ${k.intent} | ${k.win ?? '—'} (${WIN_LABEL[k.winBasis] || 'estimate'}) |`)]) };
}
export function contentMd(p, { client = '' } = {}) {
  return { kind: 'content', title: p.keyword, client, headline: p.score != null ? `score ${p.score}${p.competitorAvg != null ? ` vs ${p.competitorAvg}` : ''}` : 'saved', md: head(`Content project: ${p.keyword}`, [
    `- Saved ${String(p.savedAt || new Date().toISOString()).slice(0, 10)}${client ? ` · client: ${client}` : ''} · ${p.pages} competitor pages`,
    p.score != null ? `- Content Score **${p.score}** (SEO ${p.seo}, AI search ${p.ai}); competitors average ${p.competitorAvg ?? '—'}` : '- Not scored yet',
    p.fanout != null ? `- Fan-out coverage ${p.fanout}%` : '', p.title ? `- Title: ${p.title}` : '',
    p.missing && p.missing.length ? `- Terms still missing: ${p.missing.slice(0, 12).join('، ')}` : '', p.factsMissing && p.factsMissing.length ? `- Facts to state: ${p.factsMissing.slice(0, 8).join('، ')}` : ''].filter((x) => x !== '')) };
}
export function geolabMd(R, { client = '' } = {}) {
  const V = R.variants || []; const last = V[V.length - 1] || {};
  return { kind: 'geo-lab', title: R.query, client, headline: `cited in ${pct(last.cited && last.cited.rate)}, share ${pct(last.pawc && last.pawc.mean)}${R.diff ? `; ${R.diff.verdict}` : ''}`, md: head(`GEO Lab: ${R.query}`, [
    `- Date: ${String(R.ranAt || '').slice(0, 10)} · ${R.model}, ${R.sources} sources, ${R.trials} runs per version`,
    ...V.map((v) => `- ${v.label}: cited in ${pct(v.cited.rate)} (95% ${pct(v.cited.lo)}–${pct(v.cited.hi)}), share of the answer ${pct(v.pawc.mean)}, cited first ${pct(v.first.rate)}`),
    R.diff ? `- ${R.diff.verdict}: ${R.diff.mean >= 0 ? '+' : ''}${(R.diff.mean * 100).toFixed(1)} points (95% ${(R.diff.lo * 100).toFixed(1)} to ${(R.diff.hi * 100).toFixed(1)}), sign test p = ${R.diff.p.toFixed(3)}` : '',
    `- Estimand: ${R.estimand}`].filter((x) => x !== '')) };
}
export function gscMd(snap, { client = '' } = {}) {
  const c = snap.totals.cur; const p = snap.totals.prev; const ch = (a, b) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}%` : 'new');
  return { kind: 'search-console', title: snap.siteUrl, client, headline: `${c.clicks} clicks, ${c.impressions} impressions in ${snap.days} days`, md: head(`Search Console: ${snap.siteUrl}`, [
    `- ${snap.range.start} to ${snap.range.end}${snap.country ? ` · country ${snap.country}` : ''}`,
    `- Clicks **${c.clicks}** (${ch(c.clicks, p.clicks)}), impressions **${c.impressions}** (${ch(c.impressions, p.impressions)}), CTR ${pct(c.ctr)}, average position ${c.position ?? '—'}`,
    snap.ai && snap.ai.cur ? `- In Google's AI answers (AI Overviews and AI Mode): clicks **${snap.ai.cur.clicks}**, impressions **${snap.ai.cur.impressions}**${snap.ai.prev ? ` (before: ${snap.ai.prev.clicks} and ${snap.ai.prev.impressions})` : ''}. Google gives no queries or position for these.` : `- In Google's AI answers: no data${snap.ai && snap.ai.error ? ` (${esc(snap.ai.error)})` : ''}`,
    ...(snap.ai && snap.ai.pages && snap.ai.pages.length ? ['', '## Pages shown in AI answers', ...snap.ai.pages.slice(0, 10).map((x) => `- ${x.page}: ${x.impressions} impressions, ${x.clicks} clicks`)] : []),
    '', '## Top queries', '| Query | Clicks | Impressions | Position |', '|---|---|---|---|', ...(snap.queries || []).slice(0, 15).map((q) => `| ${esc(q.query)} | ${q.clicks} | ${q.impressions} | ${q.position} |`),
    '', '## Opportunities (page 1 to 2, few clicks)', ...(snap.opportunities || []).slice(0, 10).map((o) => `- ${o.query}: position ${o.position}, ${o.impressions} impressions, ${o.clicks} clicks → ${o.page}`)]) };
}
export function leadsMd(sum) {
  const by = sum.by || {};
  return { kind: 'leads', title: 'pipeline', client: 'SEO MENA', headline: `${sum.total} leads, ${by['replied-yes'] || 0} interested, ${by.client || 0} clients`, md: head('Lead pipeline (WhatsApp outreach)', [
    `- ${sum.total} leads in the log · sent in the last 7 days ${sum.sent7} · sent today ${sum.sentToday}`,
    `- By status: ${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(' · ')}`, '', '## Latest answers (no phone numbers)',
    ...(sum.answered || []).map((a) => `- ${a.business}: ${a.status}${a.updated ? ` (${a.updated})` : ''}${a.note ? ` · ${a.note}` : ''}`)]) };
}
/** Markdown summary of one client for Claude (Home → Copy summary for Claude, and the outbox). */
export function clientMd(o) {
  const m = o.metrics || {};
  const lines = [
    `- Website: ${o.website || '—'}${o.gscProperty ? ` · Search Console: ${o.gscProperty}` : ''}`,
    `- Last audit: ${o.audit ? `${o.audit.score ?? '—'}/100 on ${o.audit.date}${o.audit.noSpeed ? ' (speed not measured)' : ''}` : 'none in the app'}${o.auditTrend.points.length > 1 ? ` · comparable history${o.auditTrend.without.length ? ` (without ${o.auditTrend.without.join(', ')})` : ''}: ${o.auditTrend.points.slice(-5).map((a) => `${a.date} ${a.value}`).join(', ')}` : ''}${o.auditTrend.left ? ` · ${o.auditTrend.left} other results are not comparable (other rules, or imported)` : ''}`,
    `- AI visibility: ${o.visibility ? `${o.visibility.score ?? '—'} on ${o.visibility.date}` : 'not run'} · Strategy: ${o.strategy ? `${o.strategy.score ?? ''} on ${o.strategy.date}` : (o.keywords.length ? `${o.keywords.filter((k) => k.verdict === 'GO').length} GO keyword families (imported plan)` : 'not run')}`,
    m.gscImpressions ? `- Search Console (28 days, ${m.gscImpressions.date}): ${m.gscImpressions.value} impressions, ${m.gscClicks ? m.gscClicks.value : '—'} clicks, average position ${m.gscPosition ? m.gscPosition.value : '—'}` : '- Search Console: no data yet',
    m.aiImpressions ? `- In Google's AI answers (28 days, ${m.aiImpressions.date}): ${m.aiImpressions.value} impressions, ${m.aiClicks ? m.aiClicks.value : 0} clicks` : '',
    o.content.length ? `- Content projects: ${o.content.map((p) => `${p.keyword}${p.score != null ? ` (${p.score})` : ''}`).join('; ')}` : '',
    '', '## Next steps', ...o.steps.map((s) => `- ${s.text}`),
    o.pagePlan.length ? '\n## Page plan' : '', ...o.pagePlan.map((p) => `- [${p.status === 'Done' ? 'x' : ' '}] ${p.page}: «${p.keyword}» (${p.week || '—'}, ${p.status})`),
  ].filter((x) => x !== '');
  return { kind: 'client', title: o.name, client: o.name, headline: o.steps[0] ? o.steps[0].text : 'up to date', md: head(`Client: ${o.name}${o.host ? ` (${o.host})` : ''}`, lines) };
}
export { hostOf };

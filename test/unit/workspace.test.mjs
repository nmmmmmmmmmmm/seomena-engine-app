// Client workspace, Claude sync folder (import and outbox), lead log import, and Search Console (fake Google, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as WS from '../../app/backend/workspace.mjs';
import { SCORING } from '../../engine/src/scoring.js';
import * as Sync from '../../app/backend/sync.mjs';
import * as Gsc from '../../app/backend/gsc.mjs';
import * as Weekly from '../../app/backend/gsc-weekly.mjs';
import * as Intake from '../../app/backend/strategy/intake.mjs';
import { createLeadLog, phoneKey } from '../../app/backend/leadlog.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'seomena-ws-'));
const INTAKE = { nameEn: 'SEO MENA', nameAr: 'سيو مينا', website: 'https://seo-mena.com/', oneLiner: 'SEO and AI search visibility agency in Amman', services: ['Local SEO | 200 JOD'], locations: ['Amman'], countries: ['JO'], aliases: ['SEO MENA Amman'], gscProperty: 'sc-domain:seo-mena.com', competitors: ['SEO Amman | seoamman.com'] };
const BUNDLE = {
  format: 'seomena-engine-import', version: 1, title: 'Seo bus project data', source: 'Claude project', createdAt: '2026-12-19T20:00:00Z',
  clients: [{ intake: INTAKE, workspace: {
    keywords: [{ family: 'شركة سيو في الأردن', verdict: 'GO', score: 73, page: '/markets/jordan/', variants: ['خدمات سيو الأردن'], language: 'AR', intent: 'Commercial' }, { family: 'إعلانات جوجل', verdict: 'NO', score: 51, page: 'None', variants: [] }],
    pagePlan: [{ priority: '1', page: '/pricing/', keyword: 'أسعار السيو في الأردن', title: 'أسعار السيو في الأردن', week: 'Week 1', status: 'To do' }, { priority: '1', page: '/websites/', keyword: 'شركة تصميم مواقع في الأردن', week: 'Week 1', status: 'To do' }],
    audits: [{ date: '2026-11-16', score: 80, note: 'engine 2.0' }, { date: '2026-12-14', score: 99, geo16: 0.983 }],
    metrics: [{ date: '2026-12-18', metric: 'gsc.impressions28', value: 572 }, { date: '2026-12-19', metric: 'gsc.impressions28', value: 594 }, { date: '2026-12-19', metric: 'linkedin.followers', value: 22 }],
    gscQueries: [{ query: 'seo amman', impressions: 19, position: 66.1, language: 'English', date: '2026-12-15' }],
  } }],
  leads: [
    { date: '2026-12-19', business: 'مؤسسة الواحة للتبريد', phone: '+962700000101', search: 'Appliance repair', rating: '4.0', reviews: '257', issue: 'low rating', status: 'replied-yes', updated: '2026-12-19', note: 'batch 9 · B · wants the picture' },
    { date: '2026-12-19', business: 'معرض الأفق', phone: '+962700000303', search: 'Car showroom', status: 'skipped', updated: '2026-12-19', note: 'not on WhatsApp' },
    { date: '2026-12-21', business: 'معرض الريان', phone: '0700000202', search: 'Car showroom', status: 'drafted', note: 'batch 9 day 2' },
  ],
};

test('lead log import: one row per phone, statuses only move forward, summary without phones', () => {
  const dir = tmp();
  try {
    const log = createLeadLog(() => dir);
    assert.equal(phoneKey('0700000202'), '962700000202'); assert.equal(phoneKey('+962 70 000 0202'), '962700000202');
    const r1 = log.importRows(BUNDLE.leads); assert.deepEqual([r1.added, r1.updated], [3, 0]);
    const r2 = log.importRows([{ ...BUNDLE.leads[0], status: 'sent' }, { ...BUNDLE.leads[2], phone: '+962700000202', status: 'sent', updated: '2026-12-21' }]);
    assert.deepEqual([r2.added, r2.updated, r2.same], [0, 1, 1], 'replied-yes is not moved back to sent; drafted moves on to sent');
    const s = log.summary(new Date('2026-12-21T12:00:00'));
    assert.equal(s.total, 3); assert.equal(s.by['replied-yes'], 1); assert.equal(s.by.sent, 1); assert.equal(s.by.skipped, 1);
    assert.ok(!JSON.stringify(s).includes('962'), 'no phone numbers in the summary');
    // An old file without the note column still reads.
    writeFileSync(join(dir, 'leads.csv'), '\ufeffdate,business,phone,search,rank,rating,reviews,issue,status,updated\r\n2026-12-01,X,962790000000,q,1,4.0,3,none,sent,2026-12-01\r\n');
    assert.equal(log.list().rows[0].note, '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Claude import: preview, apply, merge rules, inbox and outbox', () => {
  const dir = tmp(); const reports = join(dir, 'reports'); const clients = Intake.clientsDir(reports); const sync = Sync.ensureSyncDir(join(dir, 'sync'));
  try {
    writeFileSync(join(sync, 'inbox', 'seo-bus-2026-12-19.json'), JSON.stringify(BUNDLE));
    writeFileSync(join(sync, 'inbox', 'broken.json'), '{"format":"other"}');
    const inbox = Sync.listInbox(sync);
    assert.equal(inbox.length, 2); assert.ok(inbox.find((x) => x.name === 'broken.json').error);
    const ok = inbox.find((x) => x.info); assert.equal(ok.info.clients, 1); assert.equal(ok.info.leads, 3);
    assert.throws(() => Sync.inboxFile(sync, '../x.json'));
    const log = createLeadLog(() => reports);
    const b = Sync.readImport(Sync.inboxFile(sync, ok.name));
    const pv = Sync.previewImport(b, { clientsDir: clients, phones: log.phones() });
    assert.equal(pv.clients[0].exists, false); assert.equal(pv.clients[0].keywords, 2); assert.equal(pv.leads.fresh, 3);
    const r = Sync.applyImport(b, { reportsDir: reports, clientsDir: clients, leadLog: log });
    assert.equal(r.clients[0].id, 'SEO_MENA'); assert.equal(r.clients[0].created, true); assert.equal(r.leads.added, 3);
    const saved = Intake.loadClient(clients, 'SEO_MENA'); assert.equal(saved.gscProperty, 'sc-domain:seo-mena.com'); assert.deepEqual(saved.aliases, ['SEO MENA Amman']);
    // The app moves a page on; a second import of the same plan never moves it back, and the user's edits to the client stay.
    let ws = WS.loadWs(reports, 'SEO_MENA'); ws = WS.setPageStatus(ws, 0, 'Done'); WS.saveWs(reports, 'SEO_MENA', ws);
    Intake.saveClient(clients, { ...saved, oneLiner: 'Edited in the app' });
    Sync.applyImport(b, { reportsDir: reports, clientsDir: clients, leadLog: log });
    assert.equal(WS.loadWs(reports, 'SEO_MENA').pagePlan[0].status, 'Done');
    assert.equal(Intake.loadClient(clients, 'SEO_MENA').oneLiner, 'Edited in the app');
    // Saving the client from the strategy form (which has no workspace fields) keeps them.
    const formOnly = { ...saved }; delete formOnly.aliases; delete formOnly.gscProperty;
    Intake.saveClient(clients, formOnly); assert.equal(Intake.loadClient(clients, 'SEO_MENA').gscProperty, 'sc-domain:seo-mena.com');
    Sync.markImported(sync, ok.name);
    assert.ok(!existsSync(join(sync, 'inbox', ok.name))); assert.equal(readdirSync(join(sync, 'inbox', 'imported')).length, 1);
    // Outbox
    const f = Sync.writeOutbox(sync, Sync.leadsMd(log.summary()));
    const idx = readFileSync(join(sync, 'outbox', 'INDEX.md'), 'utf8'); assert.ok(idx.includes(f)); assert.ok(idx.includes('pipeline'));
    assert.ok(!readFileSync(join(sync, 'outbox', f), 'utf8').includes('962'), 'no phone numbers in the outbox');
    Sync.writeOutbox(sync, Sync.leadsMd(log.summary()));
    assert.equal(Sync.outboxStatus(sync).count, 1, 'same day, same title: replaced, not duplicated');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Home overview: history, next steps and the client summary for Claude', () => {
  const dir = tmp(); const reports = join(dir, 'reports'); const clients = Intake.clientsDir(reports);
  try {
    Sync.applyImport(Sync.readImport((() => { const f = join(dir, 'b.json'); writeFileSync(f, JSON.stringify(BUNDLE)); return f; })()), { reportsDir: reports, clientsDir: clients, leadLog: null });
    const intake = Intake.loadClient(clients, 'SEO_MENA'); const ws = WS.loadWs(reports, 'SEO_MENA');
    const reportRows = [{ type: 'full', site: 'seo-mena.com', date: '2026-12-19', score: 98, path: '/r/seo-mena.com-2026-12-19-report.html' }, { type: 'visibility', site: 'SEO MENA', date: '2026-10-01', score: '20%', path: '/r/v.html' }, { type: 'full', site: 'other.com', date: '2026-12-19', score: 50 }];
    const o = WS.clientOverview({ id: 'SEO_MENA', intake, ws, reports: reportRows, projects: [{ id: 'p1', client: 'SEO_MENA', keyword: 'أسعار السيو', score: 60, competitorAvg: 72 }, { id: 'p2', client: 'other', keyword: 'x' }], gsc: { configured: false, connected: false }, now: new Date('2026-12-20T10:00:00Z') });
    assert.equal(o.audit.score, 98); assert.deepEqual(o.auditSeries.map((a) => a.score), [80, 99, 98]);
    assert.equal(o.metrics.gscImpressions.value, 594); assert.equal(o.metrics.series['gsc.impressions28'].length, 2);
    assert.equal(o.content.length, 1, 'only this client\'s projects');
    const texts = o.steps.map((s) => s.text).join(' | ');
    assert.match(texts, /Connect Google Search Console/); assert.match(texts, /Write «أسعار السيو في الأردن»/); assert.match(texts, /scores 60; the competitors average 72/); assert.match(texts, /AI visibility run is 79 days old/);
    assert.ok(!/Run the first audit/.test(texts)); assert.ok(!/done outside the app/.test(texts), "an app audit exists");
    const md = Sync.clientMd(o).md;
    assert.match(md, /# Client: SEO MENA \(seo-mena\.com\)/); assert.match(md, /Last audit: 98\/100/); assert.match(md, /\[ \] \/pricing\//);
    // Audit history: imported numbers and results of other rules or other parts are never joined with the newest score.
    assert.deepEqual(o.auditTrend, { points: [], without: [], left: 3 });
    const sc = (speed) => ({ tech: 80, onpage: 80, content: 80, local: 80, ai: 80, geo: 80, speed, overall: speed == null ? 80 : 74 }); const full = (date, speed, scoring = SCORING) => ({ type: 'full', site: 'seo-mena.com', date, score: sc(speed).overall, scores: sc(speed), points: { tech: 20, onpage: 0, content: 0, local: 0, ai: 0, geo: 0, speed: speed == null ? null : 6 }, scoring, noSpeed: speed == null, path: '/r/' + date });
    const o2 = WS.clientOverview({ id: 'SEO_MENA', intake, ws, reports: [full('2026-12-24', null), full('2026-12-19', 20), full('2026-11-01', 20, '1.9')], projects: [], gsc: {}, now: new Date('2026-12-24T10:00:00Z') });
    assert.deepEqual(o2.auditTrend, { points: [{ date: '2026-12-19', value: 80 }, { date: '2026-12-24', value: 80 }], without: ['speed'], left: 3 }); assert.equal(o2.audit.noSpeed, true);
    const md2 = Sync.clientMd(o2).md; assert.match(md2, /Last audit: 80\/100 on 2026-12-24 \(speed not measured\) · comparable history \(without speed\): 2026-12-19 80, 2026-12-24 80 · 3 other results are not comparable/);
    // Search Console snapshots go into the history once a day.
    const snap = { siteUrl: 'sc-domain:seo-mena.com', days: 28, range: { start: '2026-11-20', end: '2026-12-17' }, totals: { cur: { clicks: 2, impressions: 610, ctr: 0.003, position: 47 }, prev: { clicks: 1, impressions: 400, ctr: 0.002, position: 50 } }, queryCount: 90, queries: [], opportunities: [{ query: 'seo amman', page: 'https://seo-mena.com/en/', position: 9, impressions: 30, clicks: 0 }] };
    const ws2 = WS.addGscSnapshot(ws, snap); assert.equal(ws2.metrics.filter((m) => m.metric === 'gsc.impressions28').length, 3); assert.equal(ws2.gsc.opportunities.length, 1); assert.equal(ws2.gsc.ai, null);
    const ws3 = WS.addGscSnapshot(ws, { ...snap, ai: { cur: { clicks: 3, impressions: 56, ctr: 0.05 }, prev: null, pages: [{ page: 'https://seo-mena.com/ai-agent/', clicks: 2, impressions: 40 }] } }); assert.equal(ws3.metrics.find((m) => m.metric === 'gsc.aiImpressions28').value, 56); assert.equal(ws3.gsc.ai.cur.clicks, 3);
    const o3 = WS.clientOverview({ id: 'SEO_MENA', intake, ws: ws3, reports: reportRows, projects: [], gsc: { configured: true, connected: true }, now: new Date('2026-12-20T10:00:00Z') }); assert.equal(o3.metrics.aiClicks.value, 3); assert.match(Sync.clientMd(o3).md, /In Google's AI answers \(28 days, 2026-12-17\): 56 impressions, 3 clicks/);
    assert.match(Sync.gscMd({ ...snap, ai: { cur: { clicks: 3, impressions: 56 }, prev: { clicks: 1, impressions: 20 }, pages: [{ page: 'https://seo-mena.com/ai-agent/', clicks: 2, impressions: 40 }] } }).md, /AI answers \(AI Overviews and AI Mode\): clicks \*\*3\*\*[\s\S]*## Pages shown in AI answers/);
    assert.equal(WS.addGscSnapshot(ws2, { ...snap, totals: { ...snap.totals, cur: { ...snap.totals.cur, impressions: 620 } } }).metrics.filter((m) => m.metric === 'gsc.impressions28').length, 3, 'same day replaces');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- Search Console with a fake Google ----
function fakeGoogle({ code = 'CODE-123', refresh = 'REFRESH-XYZ', sites = ['sc-domain:seo-mena.com', 'https://trackjo.com/'], noAi = false } = {}) {
  const calls = { token: [], query: [] };
  const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  const f = async (url, init = {}) => {
    const u = String(url);
    if (u === Gsc.TOKEN_URL) {
      const p = new URLSearchParams(String(init.body)); calls.token.push(Object.fromEntries(p));
      if (p.get('grant_type') === 'authorization_code') return p.get('code') === code && p.get('code_verifier') ? json({ access_token: 'AT-1', expires_in: 3600, refresh_token: refresh }) : json({ error: 'invalid_grant' }, 400);
      return p.get('refresh_token') === refresh ? json({ access_token: 'AT-2', expires_in: 3600 }) : json({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, 400);
    }
    if (u === 'https://www.googleapis.com/webmasters/v3/sites') return json({ siteEntry: sites.map((siteUrl) => ({ siteUrl, permissionLevel: 'siteOwner' })) });
    const m = /webmasters\/v3\/sites\/([^/]+)\/searchAnalytics\/query$/.exec(u);
    if (m) {
      const b = JSON.parse(init.body); calls.query.push({ site: decodeURIComponent(m[1]), ...b });
      const dims = b.dimensions.join(',');
      if (b.scope === 'generativeAi') {
        if (noAi) return json({ error: { message: 'Invalid value at scope' } }, 400);
        if (dims === 'date') return json({ rows: [{ keys: ['2026-11-10'], clicks: 1, impressions: 20, ctr: 0.05 }, { keys: ['2026-12-01'], clicks: 2, impressions: 50, ctr: 0.04 }, { keys: ['2026-12-02'], clicks: 1, impressions: 6, ctr: 0.16 }] });
        if (dims === 'page') return json({ rows: [{ keys: ['https://seo-mena.com/pricing/'], clicks: 1, impressions: 16 }, { keys: ['https://seo-mena.com/ai-agent/'], clicks: 2, impressions: 40 }] });
      }
      if (dims === 'date') { const rows = []; for (let d = new Date(b.startDate + 'T12:00:00Z'); d <= new Date(b.endDate + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) { const day = d.toISOString().slice(0, 10); rows.push({ keys: [day], clicks: day >= '2026-11-20' ? 1 : 0, impressions: day >= '2026-11-20' ? 20 : 10, ctr: 0, position: 40 }); } return json({ rows }); }
      if (dims === 'query') return json({ rows: [{ keys: ['seo amman'], clicks: 2, impressions: 40, ctr: 0.05, position: 9.2 }, { keys: ['mena seo agency'], clicks: 3, impressions: 12, ctr: 0.25, position: 2.1 }] });
      if (dims === 'page') return json({ rows: [{ keys: ['https://seo-mena.com/en/'], clicks: 4, impressions: 60, ctr: 0.066, position: 12 }] });
      if (dims === 'query,page') return json({ rows: [{ keys: ['seo amman', 'https://seo-mena.com/en/'], clicks: 0, impressions: 40, ctr: 0, position: 9.2 }, { keys: ['seo agency bahrain', 'https://seo-mena.com/en/markets/bahrain/'], clicks: 0, impressions: 30, ctr: 0, position: 2.5 }, { keys: ['seo iraq', 'https://seo-mena.com/en/markets/iraq/'], clicks: 0, impressions: 2, ctr: 0, position: 15 }] });
    }
    if (u.startsWith(Gsc.REVOKE_URL)) return new Response('', { status: 200 });
    if (/^http:\/\/127\.0\.0\.1:\d+/.test(u)) return globalThis.fetch(url, init);
    throw new Error('unexpected call ' + u);
  };
  return { f, calls };
}

test('Search Console sign-in: loopback + PKCE, state checked, refresh token kept out of errors', async () => {
  const G = fakeGoogle();
  let authUrl = null;
  // The "browser": Google's consent page answers by calling the loopback address with the code and the same state.
  const open = async (url) => { authUrl = new URL(url); const back = new URL(authUrl.searchParams.get('redirect_uri')); setTimeout(() => { fetch(`${back.origin}/?state=WRONG&code=x`).then(() => fetch(`${back.origin}/?state=${authUrl.searchParams.get('state')}&code=CODE-123`)); }, 10); };
  const t = await Gsc.signIn({ clientId: 'abc.apps.googleusercontent.com', open, fetch: G.f });
  assert.equal(t.refreshToken, 'REFRESH-XYZ');
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256'); assert.equal(authUrl.searchParams.get('scope'), Gsc.GSC_SCOPE);
  assert.match(authUrl.searchParams.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.ok(G.calls.token[0].code_verifier.length >= 43); assert.equal(G.calls.token[0].client_secret, undefined, 'no secret unless the user saved one');
  // Denied in the browser.
  const deny = async (url) => { const u = new URL(url); const back = new URL(u.searchParams.get('redirect_uri')); setTimeout(() => fetch(`${back.origin}/?state=${u.searchParams.get('state')}&error=access_denied`), 10); };
  await assert.rejects(Gsc.signIn({ clientId: 'abc.apps.googleusercontent.com', open: deny, fetch: G.f }), /Access was not given/);
  // Some Google clients still want the client secret: the message says where to add it.
  const ok = async (url) => { const u = new URL(url); const back = new URL(u.searchParams.get('redirect_uri')); setTimeout(() => fetch(`${back.origin}/?state=${u.searchParams.get('state')}&code=C-1`), 10); };
  const wantsSecret = async (url, init) => (String(url) === Gsc.TOKEN_URL ? new Response(JSON.stringify({ error: 'invalid_request', error_description: 'client_secret is missing.' }), { status: 400 }) : G.f(url, init));
  await assert.rejects(Gsc.signIn({ clientId: 'abc.apps.googleusercontent.com', open: ok, fetch: wantsSecret }), /Google OAuth client secret/);
  // A revoked token: the message asks to connect again and never shows the token.
  const bad = Gsc.createGscClient({ clientId: 'abc', refreshToken: 'OLD-TOKEN-1', fetch: G.f });
  await assert.rejects(bad.sites(), (e) => /Connect Search Console again/.test(e.message) && !e.message.includes('OLD-TOKEN-1'));
});

test('Search Console overview: totals vs the period before, quick wins, strategy rows, property for a client', async () => {
  const G = fakeGoogle();
  const c = Gsc.createGscClient({ clientId: 'abc', refreshToken: 'REFRESH-XYZ', fetch: G.f });
  const sites = await c.sites();
  assert.equal(Gsc.pickSite(sites, { host: 'seo-mena.com' }), 'sc-domain:seo-mena.com');
  assert.equal(Gsc.pickSite(sites, { host: 'trackjo.com' }), 'https://trackjo.com/');
  assert.equal(Gsc.pickSite(sites, { host: 'nobody.com' }), '');
  // The same website as four properties: https first, then the form of the address the client has. One nobody verified gives no data.
  const four = ['http://clinic.example/', 'http://www.clinic.example/', 'https://clinic.example/', 'https://www.clinic.example/', 'https://clinic.example/blog/'].map((siteUrl) => ({ siteUrl, permission: 'siteOwner' }));
  assert.equal(Gsc.pickSite(four, { host: 'clinic.example' }), 'https://clinic.example/'); assert.equal(Gsc.pickSite(four, { host: 'clinic.example', website: 'https://www.clinic.example' }), 'https://www.clinic.example/'); assert.deepEqual(Gsc.sitesFor(four, { host: 'clinic.example' }).length, 5);
  assert.equal(Gsc.pickSite([{ siteUrl: 'https://clinic.example/', permission: 'siteUnverifiedUser' }, four[0]], { host: 'clinic.example' }), 'http://clinic.example/');
  const o = await Gsc.overview(c, { siteUrl: 'sc-domain:seo-mena.com', days: 28, country: 'JO', now: new Date('2026-12-20T10:00:00Z') });
  assert.deepEqual(o.range, { start: '2026-11-20', end: '2026-12-17', prevStart: '2026-10-23', prevEnd: '2026-11-19' });
  assert.equal(o.totals.cur.impressions, 28 * 20); assert.equal(o.totals.prev.impressions, 28 * 10); assert.equal(o.daily.length, 28);
  assert.deepEqual(G.calls.query[0].dimensionFilterGroups, [{ filters: [{ dimension: 'country', operator: 'equals', expression: 'jor' }] }]);
  assert.deepEqual(o.opportunities.map((x) => [x.query, x.why]), [['seo amman', 'striking distance'], ['seo agency bahrain', 'low click rate for its position']], 'under 5 impressions is left out');
  assert.equal(G.calls.token.length, 1, 'one access token for all the calls');
  // Google's AI answers come in their own two requests, without queries or positions.
  assert.deepEqual(o.ai.cur, { clicks: 3, impressions: 56, ctr: 0.0536 }); assert.deepEqual(o.ai.prev, { clicks: 1, impressions: 20, ctr: 0.05 }); assert.equal(o.ai.share, 0.1); assert.deepEqual(o.ai.pages.map((x) => x.page), ['https://seo-mena.com/ai-agent/', 'https://seo-mena.com/pricing/']);
  const aiCalls = G.calls.query.filter((x) => x.scope); assert.equal(aiCalls.length, 2); assert.ok(aiCalls.every((x) => x.scope === 'generativeAi' && !x.dimensions.includes('query') && x.dimensionFilterGroups)); assert.ok(G.calls.query.filter((x) => !x.scope).length === 4);
  const early = await Gsc.overview(c, { siteUrl: 'sc-domain:seo-mena.com', days: 28, now: new Date('2026-06-20T10:00:00Z') }); assert.equal(early.ai.prev, null, 'nothing before 18 May 2026 to compare with'); assert.equal(early.range.start, '2026-05-21');
  const none = await Gsc.overview(Gsc.createGscClient({ clientId: 'abc', refreshToken: 'REFRESH-XYZ', fetch: fakeGoogle({ noAi: true }).f }), { siteUrl: 'sc-domain:seo-mena.com', days: 28, now: new Date('2026-12-20T10:00:00Z') });
  assert.match(none.ai.error, /Invalid value/); assert.equal(none.totals.cur.impressions, 560, 'the report still opens when Google refuses the AI part');
  const rows = await Gsc.strategyRows(c, { siteUrl: 'sc-domain:seo-mena.com', now: new Date('2026-12-20T10:00:00Z') });
  assert.deepEqual(Object.keys(rows[0]).sort(), ['clicks', 'ctr', 'impressions', 'position', 'query']);
});

test('weekly snapshot: saves what is 7 days old, one file a week, and a client that fails does not stop the others', async () => {
  const dir = tmp(); const NOW = new Date('2026-12-24T09:00:00Z');
  try {
    const g = fakeGoogle(); const api = Gsc.createGscClient({ clientId: 'id', refreshToken: 'REFRESH-XYZ', fetch: g.f });
    const clients = [{ id: 'SEO_MENA', name: 'SEO MENA', website: 'https://www.seo-mena.com', gscProperty: '' }, { id: 'none', name: 'No website', website: '', gscProperty: '' }, { id: 'other', name: 'Not ours', website: 'https://not-ours.example', gscProperty: '' }];
    const ws = new Map(); const run = (now, more = {}) => Weekly.runWeekly({ clients, api, reportsDir: dir, loadWs: (id) => ws.get(id) || WS.loadWs(dir, id), saveWs: (id, w) => ws.set(id, w), now: () => now, ...more });
    const seen = []; const a = await run(NOW, { onSaved: (c, snap) => seen.push([c.id, snap.siteUrl]) }); assert.deepEqual(a.saved, [{ id: 'SEO_MENA', name: 'SEO MENA', date: '2026-12-21' }]); assert.deepEqual(a.withoutProperty, ['Not ours']); assert.deepEqual(seen, [['SEO_MENA', 'sc-domain:seo-mena.com']]);
    const file = join(dir, 'search-console', 'SEO_MENA', '2026-12-21.json'); const text = readFileSync(file, 'utf8'); const j = JSON.parse(text); assert.equal(j.siteUrl, 'sc-domain:seo-mena.com'); assert.equal(j.days, 28); assert.ok(j.queries.length > 0 && j.queries[0].position != null); assert.ok(!/AT-|REFRESH/.test(text), 'no token in the file');
    assert.ok(ws.get('SEO_MENA').metrics.some((m) => m.metric === 'gsc.impressions28' && m.date === '2026-12-21')); assert.deepEqual(Weekly.lastSnapshot(dir, 'SEO_MENA'), { date: '2026-12-21', savedAt: NOW.toISOString(), siteUrl: 'sc-domain:seo-mena.com' });
    const days = (n) => new Date(NOW.getTime() + n * 86400000); const b = await run(days(6)); assert.deepEqual([b.saved.length, b.later], [0, 1]); const c = await run(days(7)); assert.equal(c.saved[0].date, '2026-12-28'); assert.equal(readdirSync(join(dir, 'search-console', 'SEO_MENA')).length, 2);
    writeFileSync(join(dir, 'search-console', 'SEO_MENA', '2027-01-30.json'), '{ damaged'); assert.equal(Weekly.lastSnapshot(dir, 'SEO_MENA').date, '2026-12-28');
    const broken = { sites: async () => [{ siteUrl: 'sc-domain:a.example' }, { siteUrl: 'sc-domain:seo-mena.com' }], query: async (site, body) => { if (site.includes('a.example')) throw new Error('quota'); return api.query(site, body); } };
    const two = await Weekly.runWeekly({ clients: [{ id: 'a', name: 'A', website: 'https://a.example' }, clients[0]], api: broken, reportsDir: join(dir, 'x'), loadWs: (id) => WS.loadWs(dir, id), saveWs: () => {}, now: () => NOW }); assert.deepEqual([two.failed.map((f) => f.name), two.saved.map((s) => s.id)], [['A'], ['SEO_MENA']]);
    // Several properties for one website: the one with impressions is saved, and all its searches are counted.
    const rows = (body) => (body.scope ? [] : body.dimensions.length > 1 ? [] : body.dimensions[0] === 'date' ? [{ keys: ['2026-12-20'], clicks: 3, impressions: 90, ctr: 0.03, position: 8 }] : body.dimensions[0] === 'query' ? Array.from({ length: Math.min(body.rowLimit, 900) }, (_, i) => ({ keys: ['q' + i], clicks: 0, impressions: 1, ctr: 0, position: 9 })) : []);
    const split = { sites: async () => ['https://clinic.example/', 'https://www.clinic.example/'].map((siteUrl) => ({ siteUrl, permission: 'siteOwner' })), query: async (site, body) => (site.includes('www.') ? rows(body) : []) }; const third = await Weekly.runWeekly({ clients: [{ id: 'c', name: 'C', website: 'https://clinic.example' }], api: split, reportsDir: join(dir, 'y'), loadWs: (id) => WS.loadWs(dir, id), saveWs: () => {}, now: () => NOW }); assert.equal(third.saved.length, 1);
    const kept = JSON.parse(readFileSync(join(dir, 'y', 'search-console', 'c', '2026-12-21.json'), 'utf8')); assert.deepEqual([kept.siteUrl, kept.totals.cur.impressions, kept.queryCount, kept.queries.length], ['https://www.clinic.example/', 90, 900, 250]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the address of a client for the screens: a page on Facebook is no website and no name', () => {
  assert.deepEqual(WS.addressFields('https://www.clinic.example/'), { audit: 'clinic.example', top10: 'clinic.example', domain: 'clinic.example' }); assert.deepEqual(WS.addressFields('https://www.facebook.com/OurClinic'), { audit: '', top10: 'facebook.com/OurClinic', domain: '' });
  assert.deepEqual(WS.addressFields('https://clinic.wixsite.com/home'), { audit: 'clinic.wixsite.com/home', top10: 'clinic.wixsite.com/home', domain: 'clinic.wixsite.com' }); assert.deepEqual(WS.addressFields('https://sites.google.com/view/clinic'), { audit: 'sites.google.com/view/clinic', top10: 'sites.google.com/view/clinic', domain: '' }); assert.deepEqual(WS.addressFields(''), { audit: '', top10: '', domain: '' });
});

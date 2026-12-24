// Home: where the active client stands and what to do next, the agency's sales pipeline, and the Claude sync folder
// (imports from Claude, summaries for Claude). Uses helpers from app.js and toolbox.js (table, put) and clients.js.
'use strict';

const hm = { data: null, preview: null };
const hNum = (x) => (x == null ? '—' : Number(x).toLocaleString('en-US'));
const hDate = (d) => (d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const SVGNS = 'http://www.w3.org/2000/svg';
function svgNode(tag, attrs = {}) { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }
// A small line chart of a series (points: [{date, value}]), drawn with SVG attributes (the CSP blocks inline styles).
function homeSpark(points, { w = 220, h = 44, label = '', wide = false } = {}) {
  const vals = points.map((p) => Number(p.value)).filter((v) => Number.isFinite(v));
  const box = el('div', { class: 'spark-box', title: points.map((p) => `${p.date}: ${p.value}`).join('\n') });
  if (vals.length < 2) { box.append(el('span', { class: 'hint', text: vals.length ? 'One data point so far' : 'No history yet' })); return box; }
  const min = Math.min(...vals); const max = Math.max(...vals); const span = max - min || 1;
  // x follows the dates when every point has one (points can be days or weeks apart), else the order.
  const ts = points.map((p) => Date.parse(String(p.date || '') + 'T12:00:00Z'));
  const byDate = ts.length === vals.length && ts.every(Number.isFinite) && ts[ts.length - 1] > ts[0];
  const xAt = (i) => (byDate ? (ts[i] - ts[0]) / (ts[ts.length - 1] - ts[0]) : i / (vals.length - 1));
  const xy = vals.map((v, i) => [Math.round(xAt(i) * (w - 4)) + 2, Math.round(h - 3 - ((v - min) / span) * (h - 8))]);
  const svg = svgNode('svg', { viewBox: `0 0 ${w} ${h}`, width: String(w), height: String(h), class: 'spark-line' + (wide ? ' spark-wide' : ''), role: 'img', 'aria-label': label, ...(wide ? { preserveAspectRatio: 'none' } : {}) });
  svg.append(svgNode('polyline', { points: xy.map((p) => p.join(',')).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
  if (wide) svg.style.height = h + 'px'; // stretched: the width follows the card, the height stays
  else { const [lx, ly] = xy[xy.length - 1]; svg.append(svgNode('circle', { cx: String(lx), cy: String(ly), r: '3', fill: 'currentColor' })); }
  box.append(svg, el('div', { class: 'spark-cap' }, el('span', { text: `${hDate(points[0].date)}: ${hNum(vals[0])}` }), el('span', { text: `${hDate(points[points.length - 1].date)}: ${hNum(vals[vals.length - 1])}` })));
  return box;
}
// Change against the latest point at least 7 days older than the last one (else the first point): a day-to-day change says little.
const change = (series) => {
  if (!series || series.length < 2) return '';
  const last = series[series.length - 1]; const cut = new Date(Date.parse(last.date + 'T12:00:00Z') - 7 * 86400000).toISOString().slice(0, 10);
  const base = [...series].reverse().find((p) => p.date <= cut) || series[0];
  if (!base.value || base === last) return '';
  const d = Math.round(((last.value - base.value) / base.value) * 100); return `${d >= 0 ? '+' : ''}${d}% since ${hDate(base.date)}`;
};

async function loadHome() {
  try {
    const d = await call(api.home.overview); hm.data = d;
    renderHome(d); refreshTopbarStatus();
  } catch (e) { toast(e.message); }
}
loaders.home = loadHome;

function renderHome(d) {
  const o = d.client; const A = d.agency;
  $('h-empty').hidden = !!o; for (const id of ['h-kpis']) $(id).hidden = !o;
  for (const id of ['h-steps-card', 'h-plan-card', 'h-kw-card', 'h-gsc-card', 'h-history-card', 'h-content-card']) $(id).hidden = !o;
  renderInbox(A.inbox);
  renderSales(A.leads); renderSync(A);
  if (!o) { put($('h-hero'), el('div', { class: 'hero-main' }, el('h1', { text: 'Home' }), el('p', { class: 'muted', text: d.clients.length ? 'Choose a client at the top to see where it stands.' : 'Add your first client or import what Claude prepared.' }))); return; }
  // Hero
  put($('h-hero'),
    el('div', { class: 'hero-main' },
      el('div', { class: 'hero-title' }, el('h1', { text: o.name }), o.nameAr && o.nameAr !== o.name ? el('span', { class: 'hero-ar', dir: 'rtl', text: o.nameAr }) : null),
      el('p', { class: 'muted' }, [o.host || 'No website yet', (o.locations || []).slice(0, 3).join(', '), o.gscProperty ? `Search Console: ${o.gscProperty}` : 'Search Console property not set'].filter(Boolean).join('  ·  '))),
    el('div', { class: 'hero-actions btns' },
      el('button', { type: 'button', class: 'btn', text: 'Edit details', onclick: openHomeEdit }),
      el('button', { type: 'button', class: 'btn', text: 'Client strategy', onclick: () => go('strategy') }),
      el('button', { type: 'button', class: 'btn primary', text: 'Copy summary for Claude', onclick: copyHomeSummary })));
  // KPIs
  const m = o.metrics; const S = m.series || {};
  const kpi = (k, v, sub, cls = '') => el('div', { class: 'kpi ' + cls }, el('div', { class: 'k', text: k }), el('div', { class: 'big-num', text: String(v) }), sub ? el('div', { class: 'ci', text: sub }) : null);
  // The newest audit wins, whether the app ran it or it was imported (auditSeries holds both, sorted by date).
  const newest = o.auditSeries.length ? o.auditSeries[o.auditSeries.length - 1] : null;
  const lastAudit = newest && (!o.audit || newest.date > o.audit.date) ? newest : (o.audit || newest);
  const go_ = o.keywords.filter((k) => k.verdict === 'GO').length; const todo = o.pagePlan.filter((p) => p.status !== 'Done').length;
  const best = o.content.filter((p) => p.score != null).sort((a, b) => b.score - a.score)[0];
  put($('h-kpis'),
    kpi('Site health', lastAudit && lastAudit.score != null ? lastAudit.score : '—', lastAudit ? `audit ${hDate(lastAudit.date)}${lastAudit !== o.audit && lastAudit.source && lastAudit.source !== 'app' ? ' (imported)' : ''}${lastAudit.noSpeed ? ' · speed not measured' : ''}` : 'no audit yet', lastAudit && lastAudit.score != null ? scoreClass(Number(lastAudit.score)) : ''),
    kpi('Search impressions', m.gscImpressions ? hNum(m.gscImpressions.value) : '—', m.gscImpressions ? `28 days to ${hDate(m.gscImpressions.date)}${m.gscClicks ? ' · ' + hNum(m.gscClicks.value) + (m.gscClicks.value === 1 ? ' click' : ' clicks') : ''}${change(S['gsc.impressions28']) ? ' · ' + change(S['gsc.impressions28']) : ''}` : 'connect Search Console'),
    kpi('Average position', m.gscPosition ? m.gscPosition.value : '—', m.gscQueries ? `${m.gscQueries.value} queries` : ''),
    kpi('Keyword plan', o.keywords.length ? `${go_} GO` : '—', o.keywords.length ? `of ${o.keywords.length} families · ${todo} pages to do` : 'no plan yet'),
    kpi('Content', o.content.length || '—', best ? `best score ${best.score}${best.competitorAvg != null ? ` (competitors ${best.competitorAvg})` : ''}` : 'no saved pages yet'));
  // Next steps
  put($('h-steps'), ...(o.steps.length ? o.steps.map((s) => el('li', {}, el('span', { dir: 'auto', text: s.text }), s.action ? el('button', { type: 'button', class: 'btn small', text: actionLabel(s.action), onclick: () => homeAction(s.action) }) : null)) : [el('li', { class: 'muted', text: 'Nothing urgent. Keep publishing the page plan.' })]));
  renderPlan(o); renderKeywordPlan(o); renderGscCard(o, A.gsc); renderHistory(o); renderContentCard(o);
}
const actionLabel = (a) => ({ audit: 'Run audit', content: 'Write', gsc: 'Open', visibility: 'Set up', strategy: 'Open', settings: 'Settings', home: 'Edit' })[a.screen] || 'Open';
async function homeAction(a) {
  if (a.screen === 'content' && a.keyword) { window.openInContentEditor({ keyword: a.keyword, title: a.title || '', geo: (window.clientCtx && window.clientCtx.intake.countries || [])[0] }); return; }
  if (a.screen === 'content' && a.project) { go('content'); try { openProject(await call(api.content.load, a.project)); } catch (e) { toast(e.message); } return; }
  if (a.screen === 'audit') { go('audit'); if (a.site) $('a-site').value = a.site; return; }
  if (a.screen === 'home' && a.edit) { openHomeEdit(); return; }
  if (a.screen === 'settings') { go('settings'); const c = $('s-gsc-card'); if (c) c.scrollIntoView({ block: 'start' }); return; }
  go(a.screen);
}

function renderPlan(o) {
  const P = o.pagePlan; $('h-plan-note').textContent = P.length ? `${P.filter((p) => p.status === 'Done').length} of ${P.length} done` : '';
  if (!P.length) { put($('h-plan'), el('p', { class: 'muted', text: 'No page plan yet. Run the Client strategy, or import the plan Claude made.' })); return; }
  put($('h-plan'), table(['Week', 'Page', 'Keyword', 'Status', ''], P.map((p, i) => {
    const sel = el('select', { 'aria-label': 'Page status', class: 'status-select s-' + p.status.replace(/\s+/g, '-').toLowerCase() }, ...['To do', 'In progress', 'Done'].map((s) => el('option', { value: s, text: s, selected: s === p.status })));
    sel.addEventListener('change', async () => { try { const ov = await call(api.home.setPageStatus, { index: i, status: sel.value }); hm.data.client = ov; renderHome(hm.data); } catch (e) { toast(e.message); } });
    return [el('span', { class: 'nowrap', text: (p.week || '—').replace(/^Week /, 'W') }), el('span', { class: 'mono-ish', dir: 'ltr', text: p.page }), el('span', { dir: 'auto', title: p.title || '', text: p.keyword }), sel,
      el('div', { class: 'row-btns' }, el('button', { type: 'button', class: 'btn small', text: 'Write', onclick: () => window.openInContentEditor({ keyword: p.keyword.replace(/^\(.*\)$/, ''), title: p.title, geo: (o.countries || [])[0] }) }),
        el('button', { type: 'button', class: 'btn small', text: 'Top 10', onclick: () => window.openKeywordTop10([p.keyword, ...(p.secondary || [])].filter((k) => !/^\(/.test(k)).slice(0, 6)) }))];
  })));
}
function renderKeywordPlan(o) {
  const K = o.keywords; $('h-kw-note').textContent = K.length ? `${K.filter((k) => k.verdict === 'GO').length} GO · ${K.filter((k) => k.verdict === 'MAYBE').length} MAYBE · ${K.filter((k) => k.verdict === 'NO').length} NO` : '';
  if (!K.length) { put($('h-kw'), el('p', { class: 'muted', text: 'No keyword plan yet.' })); return; }
  const V = { GO: 'pill-ok', MAYBE: 'pill-mid', NO: 'pill-bad' };
  const row = (k) => [String(k.score ?? '—'), el('span', { class: 'pill ' + V[k.verdict], text: k.verdict }), el('div', {}, el('div', { dir: 'auto', text: k.family }), k.variants.length ? el('div', { class: 'hint', dir: 'auto', text: k.variants.slice(0, 3).join(' · ') }) : null),
    el('span', { class: 'small', dir: 'ltr', text: k.page }), el('button', { type: 'button', class: 'btn small', text: 'Top 10', onclick: () => window.openKeywordTop10([k.family, ...k.variants].slice(0, 8)) })];
  const main = K.filter((k) => k.verdict !== 'NO'); const rest = K.filter((k) => k.verdict === 'NO');
  put($('h-kw'), table(['Score', 'Verdict', 'Keyword family', 'Page', ''], main.slice(0, 12).map(row), [0]),
    main.length > 12 || rest.length ? el('details', { class: 'top-gap-s' }, el('summary', { text: `${main.length - Math.min(12, main.length) + rest.length} more` }), table(['Score', 'Verdict', 'Keyword family', 'Page', ''], [...main.slice(12), ...rest].map(row), [0])) : null);
}
function renderGscCard(o, g) {
  const box = []; const S = (o.metrics.series || {})['gsc.impressions28'] || [];
  if (o.gsc && o.gsc.totals) {
    const t = o.gsc.totals.cur;
    box.push(el('p', { text: `${hNum(t.clicks)} clicks, ${hNum(t.impressions)} impressions, average position ${t.position ?? '—'} (${o.gsc.range.start} to ${o.gsc.range.end}).` }));
    if (o.gsc.ai) box.push(el('p', { id: 'h-ai', text: o.gsc.ai.cur.impressions ? `In Google's AI answers: shown ${hNum(o.gsc.ai.cur.impressions)} times, ${hNum(o.gsc.ai.cur.clicks)} ${o.gsc.ai.cur.clicks === 1 ? 'click' : 'clicks'}.` : "Not shown in Google's AI answers in this period." }));
    if (o.gsc.opportunities && o.gsc.opportunities.length) box.push(el('h3', { class: 'top-gap-s', text: 'Quick wins' }), el('ul', { class: 'plain-list' }, ...o.gsc.opportunities.slice(0, 4).map((q) => el('li', { dir: 'auto', text: `${q.query}: position ${q.position}, ${q.impressions} impressions` }))));
  } else if (o.gscQueries.length) {
    const q = [...o.gscQueries].sort((a, b) => b.impressions - a.impressions).slice(0, 6);
    box.push(el('p', { class: 'hint', text: `Imported from Claude (${q[0].date || 'earlier'}). Connect Search Console for live numbers.` }), table(['Query', 'Impressions', 'Position'], q.map((x) => [el('span', { dir: 'auto', text: x.query }), String(x.impressions), String(x.position ?? '—')]), [1, 2]));
  } else box.push(el('p', { class: 'muted', text: g && g.connected ? 'Open Search Console to load this property.' : 'Not connected. Set it up once in Settings.' }));
  if (S.length) box.push(el('h3', { class: 'top-gap-s', text: 'Impressions (28 days), over time' }), homeSpark(S, { label: 'Search impressions over time' }));
  if (g && g.connected) box.push(el('p', { class: 'hint', id: 'h-weekly', text: !o.weekly.on ? 'Weekly snapshots are off (Settings).' : o.weekly.last ? `Saved once a week while the app is open. Last snapshot: data to ${hDate(o.weekly.last.date)}.` : 'Saved once a week while the app is open. No snapshot yet.' }));
  put($('h-gsc'), ...box);
}
// The audit line joins only scores that may be compared; what is left out is said under it.
function auditHistory(o, item) {
  const T = o.auditTrend; const rest = `${T.left} ${T.left === 1 ? 'result is' : 'results are'} not in this line: scored by other rules, or imported without the parts that were measured.`;
  if (!T.points.length) return el('div', { class: 'history-item' }, el('h3', { text: 'Audit score' }), el('p', { class: 'small', text: o.auditSeries.slice(-6).map((a) => `${hDate(a.date)}: ${a.score}`).join(' · ') }), el('p', { class: 'hint', text: 'Imported numbers do not say which rules and parts they used, so no line is drawn.' }));
  const box = item(T.without.includes('speed') ? 'Audit score without speed' : 'Audit score', T.points);
  if (T.without.includes('speed')) box.append(el('p', { class: 'hint', text: 'Speed was not measured every time, so it is left out of every point.' }));
  if (T.left) box.append(el('p', { class: 'hint', text: rest }));
  return box;
}
function renderHistory(o) {
  const S = o.metrics.series || {}; const parts = [];
  const item = (label, points) => el('div', { class: 'history-item' }, el('h3', { text: label }), homeSpark(points, { w: 300, h: 48, label, wide: true }));
  if (o.auditSeries.length) parts.push(auditHistory(o, item));
  const named = { 'gsc.aiImpressions28': "Shown in Google's AI answers (28 days)", 'gsc.aiClicks28': "Clicks from Google's AI answers (28 days)", 'google.siteResults': 'Pages Google shows (site: search)', 'gsc.indexed': 'Pages indexed (Search Console)', 'linkedin.followers': 'LinkedIn followers', 'gbp.views': 'Google profile views', 'gbp.calls': 'Calls from the Google profile (a month)', 'gbp.directions': 'Direction requests (a month)', 'gbp.reviews': 'Google reviews', 'clients.paying': 'Paying clients' };
  for (const [k, label] of Object.entries(named)) if (S[k] && S[k].length) parts.push(item(label, S[k]));
  // Any other figure Claude or the app saved, under its own name.
  for (const k of Object.keys(S).sort()) if (!named[k] && !/^gsc\.(impressions|clicks|position|queries)\d+$/.test(k) && S[k].length) parts.push(item(k, S[k]));
  put($('h-history'), parts.length ? el('div', { class: 'history-grid' }, ...parts) : el('p', { class: 'muted', text: 'History builds up as you run audits and load Search Console.' }));
}
function renderContentCard(o) {
  const parts = [];
  if (o.content.length) parts.push(table(['Page', 'Score', 'Saved'], o.content.map((p) => [el('span', { dir: 'auto', text: p.keyword }), p.score != null ? `${p.score}${p.competitorAvg != null ? ` vs ${p.competitorAvg}` : ''}` : '—', hDate(String(p.savedAt).slice(0, 10))]), [1]));
  if (o.labs.length) parts.push(el('h3', { class: 'top-gap-s', text: 'GEO Lab runs' }), el('ul', { class: 'plain-list' }, ...o.labs.map((l) => el('li', { dir: 'auto', text: `${l.query}: share ${l.share != null ? Math.round(l.share * 100) + '%' : '—'}${l.verdict ? ' · ' + l.verdict : ''} (${hDate(l.date)})` }))));
  put($('h-content'), ...(parts.length ? parts : [el('p', { class: 'muted', text: 'No saved pages for this client yet. Write one from the page plan.' })]));
}
function renderSales(L) {
  const by = L.by || {};
  const mini = (k, v) => el('div', { class: 'mini' }, el('div', { class: 'v', text: hNum(v) }), el('div', { class: 'k', text: k }));
  put($('h-sales'), el('div', { class: 'minis' }, mini('leads', L.total), mini('sent in 7 days', L.sent7), mini('answered', (by.replied || 0) + (by['replied-yes'] || 0) + (by['replied-no'] || 0)), mini('interested', by['replied-yes'] || 0), mini('clients', by.client || 0)),
    L.answered.length ? el('div', {}, el('h3', { text: 'Latest answers' }), el('ul', { class: 'answer-list' }, ...L.answered.slice(0, 5).map((a) => el('li', {},
      el('div', { class: 'answer-head' }, el('span', { class: 'answer-name', dir: 'auto', text: a.business }), el('span', { class: 'pill ' + (a.status === 'replied-yes' ? 'pill-ok' : a.status === 'replied-no' ? 'pill-bad' : 'pill-mid'), text: a.status === 'replied-yes' ? 'interested' : a.status === 'replied-no' ? 'no' : a.status })),
      a.note ? el('div', { class: 'hint', dir: 'auto', text: a.note }) : null)))) : el('p', { class: 'muted', text: 'No answers logged yet.' }));
}
function renderSync(A) {
  const last = A.outbox.last;
  put($('h-sync'), el('p', { class: 'small break', dir: 'ltr', text: A.syncDir }),
    el('p', { class: 'hint', text: A.outbox.count ? `${A.outbox.count} ${A.outbox.count === 1 ? 'summary' : 'summaries'} written for Claude; last: ${last.kind} «${last.title}» (${hDate(last.date)}).` : 'No summaries yet: they are written when you save results.' }),
    el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn small', text: 'Import a file', onclick: pickImportFile }), el('button', { type: 'button', class: 'btn small', text: 'Open folder', onclick: () => call(api.sync.openFolder).catch((e) => toast(e.message)) })));
}

// ---- imports from Claude ----
function renderInbox(list) {
  const ready = list.filter((x) => x.info); const bad = list.filter((x) => x.error);
  const b = $('h-inbox'); b.hidden = !ready.length && !bad.length;
  if (b.hidden) return;
  put(b, ...ready.slice(0, 3).map((x) => el('div', { class: 'import-row' }, el('b', { text: 'Claude prepared data: ' }), el('span', { dir: 'auto', text: x.info.title }), el('span', { class: 'hint', text: ` · ${x.info.clients} client(s), ${x.info.leads} leads` }),
    el('button', { type: 'button', class: 'btn small primary', text: 'Preview', onclick: () => previewImport(x.name) }))),
    ...bad.map((x) => el('div', { class: 'import-row error-text', text: `${x.name}: ${x.error}` })));
}
async function previewImport(name) {
  try {
    const p = await call(api.sync.preview, name); hm.preview = name;
    put($('h-import'), el('div', { class: 'card import-card' },
      el('h2', {}, 'Import ', el('bdi', { text: p.title })), el('p', { class: 'hint', text: `${p.source}${p.createdAt ? ' · made ' + p.createdAt.slice(0, 10) : ''}` }),
      table(['Client', 'In the app', 'Keyword families', 'Pages', 'History points', 'Audits'], p.clients.map((c) => c.error ? [c.error, '', '', '', '', ''] : [el('span', { dir: 'auto', text: c.name }), c.exists ? 'yes: only empty fields are filled' : 'new', String(c.keywords), String(c.pages), String(c.metrics), String(c.audits)]), [2, 3, 4, 5]),
      el('p', { class: 'top-gap-s', text: p.leads.total ? `Leads: ${p.leads.total} (${p.leads.fresh} new to the lead log, ${p.leads.known} already there: their status only moves forward).` : 'No leads in this file.' }),
      ...(p.notes || []).map((n) => el('p', { class: 'hint', dir: 'auto', text: n })),
      el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn primary', id: 'h-import-go', text: 'Import', onclick: () => doImport(name) }), el('button', { type: 'button', class: 'btn', text: 'Not now', onclick: () => { $('h-import').hidden = true; } }))));
    $('h-import').hidden = false; $('h-import').scrollIntoView({ block: 'nearest' });
  } catch (e) { toast(e.message); }
}
async function doImport(name) {
  const b = $('h-import-go'); if (b) { b.disabled = true; b.textContent = 'Importing...'; }
  try {
    const r = await call(api.sync.import, name);
    $('h-import').hidden = true;
    toast(`Imported ${r.clients.length} client(s)${r.leads ? `, ${r.leads.added} new leads (${r.leads.updated} updated)` : ''}`);
    await refreshClientCtx(); await loadHome();
  } catch (e) { toast(e.message); if (b) { b.disabled = false; b.textContent = 'Import'; } }
}
async function pickImportFile() {
  try { const name = await call(api.sync.pickFile); if (name) { await loadHome(); previewImport(name); } } catch (e) { toast(e.message); }
}

// ---- client details and summary ----
function openHomeEdit() {
  const c = window.clientCtx; if (!c) return;
  $('h-website').value = c.intake.website || ''; $('h-gscprop').value = c.intake.gscProperty || ''; $('h-aliases').value = (c.intake.aliases || []).join('\n');
  showError('h-edit-error', null); $('h-edit').hidden = false; $('h-website').focus();
}
$('h-edit-cancel').addEventListener('click', () => { $('h-edit').hidden = true; });
$('h-edit-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('h-edit-error', null);
  try { await call(api.clients.saveExtra, { website: $('h-website').value, gscProperty: $('h-gscprop').value, aliases: $('h-aliases').value }); $('h-edit').hidden = true; await refreshClientCtx(); await loadHome(); toast('Client details saved'); } catch (err) { showError('h-edit-error', err); }
});
async function copyHomeSummary() {
  try { const md = await call(api.home.summary); await copy(md, 'Summary copied: paste it into Claude'); } catch (e) { toast(e.message); }
}
$('h-gsc-open').addEventListener('click', () => go('gsc'));
$('h-content-new').addEventListener('click', () => go('content'));
$('h-sales-open').addEventListener('click', () => go('lead'));
$('h-empty-new').addEventListener('click', () => { go('strategy'); });
$('h-empty-import').addEventListener('click', pickImportFile);

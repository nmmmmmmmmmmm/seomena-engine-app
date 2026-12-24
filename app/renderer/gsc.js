// Search Console screen and the Google section of Settings. Uses app.js, toolbox.js (table, put) and home.js (homeSpark, hNum).
'use strict';

const gs = { status: null, sites: null, last: null, countries: null };
const GSC_COUNTRIES = [['JO', 'Jordan'], ['PS', 'Palestine'], ['SA', 'Saudi Arabia'], ['AE', 'UAE'], ['KW', 'Kuwait'], ['QA', 'Qatar'], ['BH', 'Bahrain'], ['OM', 'Oman'], ['EG', 'Egypt'], ['IQ', 'Iraq'], ['LB', 'Lebanon']];
const pctTxt1 = (x) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
const delta = (a, b, lowerIsBetter = false) => {
  if (b == null || a == null || b === 0) return null;
  const d = ((a - b) / b) * 100; const good = lowerIsBetter ? d < 0 : d > 0;
  return el('span', { class: 'delta ' + (Math.abs(d) < 0.5 ? '' : good ? 'up' : 'down'), text: `${d >= 0 ? '+' : ''}${Math.round(d)}%` });
};

async function loadGsc() {
  showError('gsc-error', null);
  if (!gs.countries) { gs.countries = true; $('gsc-country').append(...GSC_COUNTRIES.map(([v, t]) => el('option', { value: v, text: t }))); }
  try {
    gs.status = await call(api.gsc.status);
    $('gsc-setup').hidden = gs.status.connected; $('gsc-controls').hidden = !gs.status.connected;
    $('gsc-setup-text').textContent = gs.status.configured ? 'The client ID is saved. Press Connect in Settings and allow read-only access in the browser.' : 'Create a free Google sign-in for the app (a "Desktop app" client ID) and paste it in Settings. Settings shows the steps; it takes about 5 minutes once.';
    if (!gs.status.connected) return;
    const r = await call(api.gsc.sites); gs.sites = r.sites;
    const cur = $('gsc-site').value;
    $('gsc-site').replaceChildren(...(r.sites.length ? r.sites.map((s) => el('option', { value: s.siteUrl, text: `${s.siteUrl}${s.permission === 'siteUnverifiedUser' ? ' (not verified)' : ''}` })) : [el('option', { value: '', text: 'No properties on this Google account' })]));
    $('gsc-site').value = r.suggested || cur || (r.sites[0] && r.sites[0].siteUrl) || '';
    if (gs.status.country) $('gsc-country').value = gs.status.country;
    if ($('gsc-site').value && (!gs.last || gs.last.siteUrl !== $('gsc-site').value)) loadGscData();
  } catch (e) { showError('gsc-error', e); }
}
loaders.gsc = loadGsc;
$('gsc-setup-go').addEventListener('click', () => { go('settings'); $('s-gsc-card').scrollIntoView({ block: 'start' }); });
$('gsc-form').addEventListener('submit', (e) => { e.preventDefault(); loadGscData(); });

async function loadGscData() {
  showError('gsc-error', null);
  const b = $('gsc-load'); b.disabled = true; b.textContent = 'Loading...';
  try {
    const r = await call(api.gsc.overview, { siteUrl: $('gsc-site').value, days: Number($('gsc-days').value), country: $('gsc-country').value });
    gs.last = r; renderGsc(r);
  } catch (e) { showError('gsc-error', e); } finally { b.disabled = false; b.textContent = 'Load'; }
}

function gscActions(query, page) {
  return el('div', { class: 'row-btns' },
    el('button', { type: 'button', class: 'btn small', text: 'Write', title: 'Open the Content editor for this query', onclick: () => window.openInContentEditor({ keyword: query, geo: $('gsc-country').value || ((window.clientCtx && window.clientCtx.intake.countries) || [])[0] || 'JO', title: '' }) }),
    page ? el('button', { type: 'button', class: 'btn small', text: 'GEO Lab', title: 'Test this page in the GEO Lab', onclick: () => window.openInGeoLab({ query, url: page }) }) : null,
    el('button', { type: 'button', class: 'btn small', text: 'Top 10', onclick: () => window.openKeywordTop10([query]) }));
}
// Google's AI answers, counted apart. The page column leads to the GEO Lab, because the page is all Google tells us.
function gscAiCard(r) {
  const a = r.ai || {}; const head = el('div', { class: 'card-head' }, el('h2', { text: "In Google's AI answers" }), el('span', { class: 'hint', text: 'AI Overviews and AI Mode together, from Google itself. It gives no query and no position for them.' }));
  if (!a.cur) return el('div', { class: 'card', id: 'gsc-ai' }, head, el('p', { class: 'muted', text: a.error ? `Google did not return this data: ${a.error}` : 'No data.' }));
  if (!a.cur.impressions) return el('div', { class: 'card', id: 'gsc-ai' }, head, el('p', { class: 'muted', text: `No page of this site was shown in an AI answer in these ${r.days} days.` }));
  const box = (k, v, d, sub) => el('div', { class: 'kpi' }, el('div', { class: 'k', text: k }), el('div', { class: 'big-num' }, String(v), ' ', d), sub ? el('div', { class: 'ci', text: sub }) : null);
  return el('div', { class: 'card', id: 'gsc-ai' }, head,
    el('div', { class: 'kpis' },
      box('Clicks', hNum(a.cur.clicks), a.prev ? delta(a.cur.clicks, a.prev.clicks) : null, a.prev ? `previous: ${hNum(a.prev.clicks)}` : `since ${a.since}`),
      box('Impressions', hNum(a.cur.impressions), a.prev ? delta(a.cur.impressions, a.prev.impressions) : null, a.share != null ? `${pctTxt1(a.share)} of all impressions` : ''),
      box('Click rate', pctTxt1(a.cur.ctr), null, `all results: ${pctTxt1(r.totals.cur.ctr)}`)),
    el('h3', { class: 'top-gap-s', text: 'Impressions, every day' }), homeSpark(a.daily.map((d) => ({ date: d.date, value: d.impressions })), { w: 900, h: 50, label: 'Daily impressions in AI answers', wide: true }),
    table(['Page', 'Impressions', 'Clicks', ''], a.pages.slice(0, 15).map((x) => [el('span', { class: 'small break', dir: 'ltr', text: x.page.replace(/^https?:\/\/[^/]+/, '') || '/' }), String(x.impressions), String(x.clicks),
      el('button', { type: 'button', class: 'btn small', text: 'GEO Lab', title: 'Test this page in the GEO Lab', onclick: () => window.openInGeoLab({ query: '', url: x.page }) })]), [1, 2]));
}
function renderGsc(r) {
  const c = r.totals.cur; const p = r.totals.prev;
  const kpi = (k, v, d, sub) => el('div', { class: 'kpi' }, el('div', { class: 'k', text: k }), el('div', { class: 'big-num' }, String(v), ' ', d), sub ? el('div', { class: 'ci', text: sub }) : null);
  const chart = homeSpark(r.daily.map((d) => ({ date: d.date, value: d.impressions })), { w: 900, h: 90, label: 'Daily impressions', wide: true });
  const clicksChart = homeSpark(r.daily.map((d) => ({ date: d.date, value: d.clicks })), { w: 900, h: 50, label: 'Daily clicks', wide: true });
  const id = window.clientCtx && window.clientCtx.id;
  put($('gsc-out'),
    el('div', { class: 'kpis' },
      kpi('Clicks', hNum(c.clicks), delta(c.clicks, p.clicks), `previous ${r.days} days: ${hNum(p.clicks)}`),
      kpi('Impressions', hNum(c.impressions), delta(c.impressions, p.impressions), `previous: ${hNum(p.impressions)}`),
      kpi('Click rate', pctTxt1(c.ctr), delta(c.ctr, p.ctr), `previous: ${pctTxt1(p.ctr)}`),
      kpi('Average position', c.position ?? '—', delta(c.position, p.position, true), `previous: ${p.position ?? '—'} (lower is better)`)),
    el('div', { class: 'card top-gap' }, el('div', { class: 'card-head' }, el('h2', { text: 'Every day' }), el('span', { class: 'hint', text: `${r.range.start} to ${r.range.end}${r.country ? ' · ' + r.country : ''}. Google's data runs about 3 days behind.` })),
      el('h3', { text: 'Impressions' }), chart, el('h3', { class: 'top-gap-s', text: 'Clicks' }), clicksChart),
    gscAiCard(r),
    el('div', { class: 'card', id: 'gsc-wins' }, el('div', { class: 'card-head' }, el('h2', { text: `Quick wins (${r.opportunities.length})` }), el('span', { class: 'hint', text: 'Positions 4 to 20 with impressions, and page-1 results with a low click rate. Improve the page, its title and its answer first.' })),
      r.opportunities.length ? table(['Query', 'Page', 'Position', 'Impressions', 'Clicks', 'Why', ''], r.opportunities.slice(0, 25).map((o) => [el('span', { dir: 'auto', text: o.query }), el('span', { class: 'small break', dir: 'ltr', text: o.page.replace(/^https?:\/\/[^/]+/, '') || '/' }), String(o.position), String(o.impressions), String(o.clicks), o.why, gscActions(o.query, o.page)]), [2, 3, 4])
        : el('p', { class: 'muted', text: 'No query is close to page 1 yet. Keep publishing the page plan.' })),
    el('div', { class: 'grid2' },
      el('div', { class: 'card' }, el('h2', { text: `Top queries (${r.queryCount}${r.queryCountCut ? '+' : ''})` }), table(['Query', 'Clicks', 'Impressions', 'Position', ''], r.queries.slice(0, 30).map((q) => [el('span', { dir: 'auto', text: q.query }), String(q.clicks), String(q.impressions), String(q.position), gscActions(q.query)]), [1, 2, 3])),
      el('div', { class: 'card' }, el('h2', { text: 'Top pages' }), table(['Page', 'Clicks', 'Impressions', 'Position'], r.pages.slice(0, 20).map((x) => [el('span', { class: 'small break', dir: 'ltr', text: x.page.replace(/^https?:\/\/[^/]+/, '') || '/' }), String(x.clicks), String(x.impressions), String(x.position)]), [1, 2, 3]))),
    id ? el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn', id: 'gsc-to-strategy', text: 'Use these queries in the Client strategy', onclick: gscToStrategy }), el('span', { class: 'hint', text: 'Saves the last 3 months of queries with the client, like the CSV import.' })) : null);
}
async function gscToStrategy() {
  try { const r = await call(api.gsc.toStrategy, { siteUrl: $('gsc-site').value }); toast(`${r.rows} queries saved with the client for the strategy run`); } catch (e) { showError('gsc-error', e); }
}

// ---- Settings: Google section ----
async function renderGscSettings() {
  try {
    const st = await call(api.gsc.status); gs.status = st;
    $('s-gsc-id').value = state.settings.gscClientId || '';
    $('s-gsc-status').textContent = st.connected ? 'Connected (read-only).' : st.configured ? 'Client ID saved. Not connected yet.' : 'Not set up.';
    $('s-gsc-connect').textContent = st.connected ? 'Connect again' : 'Connect';
    $('s-gsc-connect').disabled = !st.configured; $('s-gsc-disconnect').hidden = !st.connected;
    $('s-gsc-help').open = !st.configured; $('s-gsc-weekly').checked = state.settings.gscWeekly !== false;
  } catch (e) { showError('s-gsc-error', e); }
}
$('s-gsc-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('s-gsc-error', null);
  try { state.settings = await call(api.settings.set, { gscClientId: $('s-gsc-id').value }); toast('Client ID saved'); renderGscSettings(); } catch (err) { showError('s-gsc-error', err); }
});
$('s-gsc-connect').addEventListener('click', async () => {
  showError('s-gsc-error', null);
  const b = $('s-gsc-connect'); b.disabled = true; $('s-gsc-cancel').hidden = false; $('s-gsc-status').textContent = 'Finish the sign-in in your browser...';
  try { const r = await call(api.gsc.connect); toast(`Search Console connected: ${r.sites.length} properties`); } catch (err) { showError('s-gsc-error', err); }
  finally { b.disabled = false; $('s-gsc-cancel').hidden = true; renderGscSettings(); refreshTopbarStatus(); }
});
$('s-gsc-weekly').addEventListener('change', async () => { try { state.settings = await call(api.settings.set, { gscWeekly: $('s-gsc-weekly').checked }); toast($('s-gsc-weekly').checked ? 'Weekly snapshots are on' : 'Weekly snapshots are off'); } catch (err) { showError('s-gsc-error', err); } });
api.on.weekly((r) => {
  if (r.saved.length) toast(`Search Console: weekly snapshot saved for ${r.saved.map((x) => x.name).join(', ')}`);
  if (r.failed.length) toast(`Search Console: no snapshot for ${r.failed.map((x) => `${x.name} (${x.error})`).join(', ')}`);
  if (!$('screen-home').hidden) loadHome();
});
$('s-gsc-cancel').addEventListener('click', () => call(api.gsc.cancel).catch(() => {}));
$('s-gsc-disconnect').addEventListener('click', async () => {
  try { await call(api.gsc.disconnect); gs.last = null; toast('Search Console disconnected'); renderGscSettings(); refreshTopbarStatus(); } catch (err) { showError('s-gsc-error', err); }
});

// ---- Settings: Claude sync folder ----
async function renderSyncSettings() {
  try {
    const s = await call(api.sync.status);
    $('s-sync-dir').textContent = s.dir;
    const ready = s.inbox.filter((x) => x.info).length;
    $('s-sync-info').textContent = `${s.outbox.count} ${s.outbox.count === 1 ? 'summary' : 'summaries'} in outbox${s.outbox.last ? ` (last: ${s.outbox.last.kind} «${s.outbox.last.title}»)` : ''} · ${ready} ${ready === 1 ? 'file' : 'files'} waiting in inbox.${s.custom ? '' : ' This is the default folder.'}`;
  } catch (e) { toast(e.message); }
}
$('s-sync-change').addEventListener('click', async () => { try { await call(api.sync.chooseFolder); renderSyncSettings(); } catch (e) { toast(e.message); } });
$('s-sync-open').addEventListener('click', () => call(api.sync.openFolder).catch((e) => toast(e.message)));
$('s-sync-pick').addEventListener('click', async () => { try { const name = await call(api.sync.pickFile); if (name) { go('home'); previewImport(name); } } catch (e) { toast(e.message); } });
const loadSettingsBase = loaders.settings;
loaders.settings = async () => { await loadSettingsBase(); renderGscSettings(); renderSyncSettings(); };

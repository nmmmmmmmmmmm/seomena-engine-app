// Toolbox screen. Uses helpers from app.js ($, el, call, toast, showError, copy).
'use strict';

const tb = { meta: null, tool: 'robots', ideas: null, serpTimer: null, schemaTimer: null, sitemapXml: '', schemaSnippet: '' };
const BOT_LABEL = {
  gptbot: 'GPTBot', 'oai-searchbot': 'OAI-SearchBot', 'chatgpt-user': 'ChatGPT-User', perplexitybot: 'PerplexityBot', claudebot: 'ClaudeBot',
  bingbot: 'Bingbot', 'googlebot-smartphone': 'Googlebot smartphone', 'google-extended': 'Google-Extended', 'applebot-extended': 'Applebot-Extended',
  ccbot: 'CCBot', 'claude-searchbot': 'Claude-SearchBot',
};

function table(head, rows, numCols = []) {
  return el('table', {},
    el('thead', {}, el('tr', {}, ...head.map((h, i) => el('th', { class: numCols.includes(i) ? 'num' : null, text: h })))),
    el('tbody', {}, ...(rows.length ? rows.map((r) => el('tr', {}, ...r.map((c, i) => (c && c.nodeType ? el('td', { class: numCols.includes(i) ? 'num' : null }, c) : el('td', { class: numCols.includes(i) ? 'num' : null, text: c == null ? '' : String(c), dir: 'auto' })))))
      : [el('tr', {}, el('td', { colspan: head.length, class: 'empty', text: 'Nothing found.' }))])));
}
// replaceChildren without the null placeholders used for optional parts.
const put = (box, ...kids) => box.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
const statusCell = (st) => el('span', { class: st >= 400 || st === 0 ? 'bad-text' : '', text: st == null ? '' : String(st) });
const yesNo = (v, yes = 'Yes', no = 'No') => el('span', { class: 'pill ' + (v ? 'pill-ok' : 'pill-bad'), text: v ? yes : no });
const problemList = (items, okText) => (items.length
  ? el('div', { class: 'note error' }, el('ul', { class: 'problems' }, ...items.map((p) => el('li', { text: p }))))
  : el('div', { class: 'note ok', text: okText }));

// Runs a tool form: disables its button, shows errors in the tool's error box, renders the result.
async function runTool(name, fn, render, btn) {
  const out = $('t-' + name + '-out'); showError('t-' + name + '-error', null);
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Working...'; }
  try { const r = await fn(); if (r != null) render(r, out); } catch (e) { put(out, ); showError('t-' + name + '-error', e); } finally { if (btn) { btn.disabled = false; btn.textContent = label; } }
}
const onSubmit = (formId, name, fn, render) => $(formId).addEventListener('submit', (e) => { e.preventDefault(); runTool(name, fn, render, e.submitter || $(formId).querySelector('button[type=submit]')); });

function goTool(tool) {
  tb.tool = tool;
  for (const b of document.querySelectorAll('#tb-nav button')) b.classList.toggle('active', b.dataset.tool === tool);
  for (const p of document.querySelectorAll('.tb-panels .tool')) p.hidden = p.id !== 'tool-' + tool;
}
$('tb-nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) goTool(b.dataset.tool); });

async function loadToolbox() {
  try {
    tb.meta = await call(api.tools.meta);
    if (!$('t-robots-ua').options.length) {
      $('t-robots-ua').replaceChildren(...tb.meta.uas.map(([id, label]) => el('option', { value: id, text: label })));
      $('t-schema-type').replaceChildren(...tb.meta.schemaTypes.map((t) => el('option', { value: t, text: t })));
      $('t-schema-type').value = 'LocalBusiness';
      const geoOpts = () => Object.entries(tb.meta.countries).map(([id, name]) => el('option', { value: id, text: name }));
      $('t-ideas-geo').replaceChildren(...geoOpts()); $('t-trending-geo').replaceChildren(...geoOpts());
      await resetSchema();
      renderUpdates();
    }
    $('t-review-key').textContent = tb.meta.keys.places ? 'Places key is set. Search by name works.' : 'No Places key in Settings: paste the Place ID, or add the key to search by name.';
    $('t-kg-key').textContent = tb.meta.keys.kg ? 'Knowledge Graph key is set.' : 'Needs the Knowledge Graph key in Settings.';
    goTool(tb.tool);
  } catch (e) { toast(e.message); }
}
loaders.toolbox = loadToolbox;

// Keyword ideas (autocomplete) and trending searches
const INTENT_LABEL = { transactional: 'Buy / price', local: 'Local', commercial: 'Compare / choose', informational: 'Question', navigational: 'Brand', jobs: 'Jobs' };
onSubmit('t-ideas-form', 'ideas', () => call(api.tools.keywordIdeas, { seed: $('t-ideas-seed').value, geo: $('t-ideas-geo').value, depth: $('t-ideas-depth').value }), (r, out) => {
  tb.ideas = r;
  const byIntent = {}; for (const x of r.rows) byIntent[x.intent] = (byIntent[x.intent] || 0) + 1;
  put(out,
    el('div', { class: 'out-head' }, el('p', { class: 'muted', text: `${r.rows.length} keyword ideas from ${r.stats.calls + r.stats.cached} lookups (${r.stats.cached} from cache). ` + Object.entries(byIntent).map(([k, n]) => `${INTENT_LABEL[k] || k} ${n}`).join(', ') + '.' }),
      el('button', { type: 'button', class: 'btn small', id: 't-ideas-csv', text: 'Save CSV', onclick: () => saveText('csv', ideasCsv(tb.ideas), 'keyword-ideas.csv') })),
    r.notes.length ? el('div', { class: 'note warn', text: r.notes.join(' ') }) : null,
    table(['Keyword', 'Intent', 'Demand', 'Sources', 'Best position'], r.rows.slice(0, 300).map((x) => [x.keyword, INTENT_LABEL[x.intent] || x.intent, x.demand, x.sources.join(', '), x.bestPos]), [2, 4]));
});
function ideasCsv(r) {
  const cell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\uFEFF' + [['keyword', 'intent', 'demand_estimate', 'sources', 'best_position'], ...r.rows.map((x) => [x.keyword, x.intent, x.demand, x.sources.join(' '), x.bestPos])].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
onSubmit('t-trending-form', 'trending', () => call(api.tools.trending, { geos: [$('t-trending-geo').value] }), (r, out) => {
  put(out,
    r.errors.length ? el('div', { class: 'note warn', text: r.errors.join('; ') }) : null,
    table(['Trending search', 'Traffic', 'News'], r.items.map((x) => [x.title, x.traffic, x.news[0] ? el('span', { class: 'small', dir: 'auto', text: x.news[0].title }) : '']), [1]));
});

// robots.txt
onSubmit('t-robots-form', 'robots', () => call(api.tools.robots, { url: $('t-robots-url').value, ua: $('t-robots-ua').value }), (r, out) => {
  put(out, 
    el('div', { class: 'note ' + (r.allowed ? 'ok' : 'error'), text: (r.allowed ? 'Allowed' : 'Blocked') + ` for ${$('t-robots-ua').selectedOptions[0].textContent}.` }),
    el('dl', { class: 'kv wide top-gap' },
      el('dt', { text: 'Rule that decides' }), el('dd', { class: 'mono', text: r.rule }),
      el('dt', { text: 'robots.txt' }), el('dd', { text: r.robotsFound ? 'Found' : 'Not found (everything is allowed)' }),
      el('dt', { text: 'Sitemaps listed' }), el('dd', { class: 'mono', text: r.sitemaps.length ? r.sitemaps.join('\n') : 'None' }),
      el('dt', { text: 'Page files blocked for Googlebot' }), el('dd', { class: 'mono', text: r.blockedResources.length ? r.blockedResources.join('\n') : 'None' })));
});

// AI bots
onSubmit('t-aibots-form', 'aibots', () => call(api.tools.aiBots, { url: $('t-aibots-url').value }), (r, out) => {
  put(out, 
    r.robotsFound ? null : el('div', { class: 'note', text: 'No robots.txt found, so robots.txt allows every bot.' }),
    table(['Bot', 'robots.txt', 'Status', 'Words', 'Verdict'], r.rows.map((x) => [
      BOT_LABEL[x.bot] || x.bot, yesNo(x.robots === 'allowed', 'Allowed', 'Blocked'), statusCell(x.status), x.words ?? '',
      el('span', { class: x.verdict === 'OK' ? 'ok-text' : /blocked|almost/.test(x.verdict) ? 'bad-text' : 'muted', text: x.verdict })]), [2, 3]));
});

// SERP preview
function serpDisplayUrl(u) {
  try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return [x.hostname.replace(/^www\./, ''), ...x.pathname.split('/').filter(Boolean)].join(' › '); } catch { return u; }
}
function renderSerp(r) {
  const out = $('t-serp-out');
  const meter = (label, px, max, ok) => {
    const bar = el('div', { class: ok ? 'ok' : 'bad' }); bar.style.width = Math.min(100, Math.round((px / max) * 100)) + '%'; // CSSOM, allowed by the CSP
    return el('div', { class: 'meter' },
      el('div', { class: 'meter-head' }, el('span', { text: label }), el('span', { class: ok ? 'ok-text' : 'bad-text', text: `${px} of ${max} px` + (ok ? '' : ', will be cut') })),
      el('div', { class: 'progress' }, bar));
  };
  const snippet = (desc, cls) => el('div', { class: 'serp ' + cls },
    el('div', { class: 'serp-url', text: serpDisplayUrl($('t-serp-url').value || 'example.com') }),
    el('div', { class: 'serp-title', dir: 'auto', text: r.titleShown || 'Title' }),
    el('div', { class: 'serp-desc', dir: 'auto', text: desc || 'Meta description' }));
  put(out, 
    el('div', { class: 'cols2' }, meter('Title', r.titlePx, 600, r.titleOk), meter('Description', r.descPx, 920, r.descOk)),
    el('h3', { class: 'top-gap', text: 'Desktop' }), snippet(r.descShown, 'desktop'),
    el('h3', { class: 'top-gap', text: 'Mobile' }), snippet(r.descShownMobile, 'mobile'),
    el('p', { class: 'hint top-gap', text: r.note }));
}
async function updateSerp() {
  try { showError('t-serp-error', null); renderSerp(await call(api.tools.serp, { title: $('t-serp-title').value, desc: $('t-serp-desc').value })); } catch (e) { showError('t-serp-error', e); }
}
for (const id of ['t-serp-title', 't-serp-desc', 't-serp-url']) $(id).addEventListener('input', () => { clearTimeout(tb.serpTimer); tb.serpTimer = setTimeout(updateSerp, 120); });
onSubmit('t-serp-read', 'serp', () => call(api.tools.serpFromUrl, { url: $('t-serp-src').value }), (r) => {
  $('t-serp-title').value = r.title; $('t-serp-desc').value = r.desc; $('t-serp-url').value = r.url; renderSerp(r);
});

// Schema
async function resetSchema() { $('t-schema-json').value = await call(api.tools.schemaTemplate, $('t-schema-type').value); await makeSchema(); }
async function makeSchema() {
  const out = $('t-schema-out');
  try {
    const r = await call(api.tools.schema, { type: $('t-schema-type').value, json: $('t-schema-json').value });
    showError('t-schema-error', null); tb.schemaSnippet = r.snippet;
    put(out, 
      r.missing.length ? el('div', { class: 'note error', text: 'Missing required: ' + r.missing.join(', ') }) : el('div', { class: 'note ok', text: 'All required fields are present.' }),
      r.recommended.length ? el('div', { class: 'note warn top-gap-s', text: 'Recommended to add: ' + r.recommended.join(', ') }) : null,
      el('div', { class: 'out-head top-gap' }, el('h3', { text: 'JSON-LD block' }), el('div', { class: 'btns' },
        el('button', { type: 'button', class: 'btn small primary', id: 't-schema-copy', text: 'Copy block', onclick: () => copy(tb.schemaSnippet, 'Schema block copied') }),
        el('button', { type: 'button', class: 'btn small', text: 'Save as file', onclick: () => saveText('schema', tb.schemaSnippet, $('t-schema-type').value + '-schema.html') }))),
      el('pre', { class: 'code-out', id: 't-schema-snippet', text: r.snippet }));
  } catch (e) { showError('t-schema-error', e); }
}
$('t-schema-type').addEventListener('change', resetSchema);
$('t-schema-reset').addEventListener('click', resetSchema);
$('t-schema-json').addEventListener('input', () => { clearTimeout(tb.schemaTimer); tb.schemaTimer = setTimeout(makeSchema, 250); });

async function saveText(kind, content, name) {
  try { const r = await call(api.files.saveText, { kind, content, name }); if (r) toast('Saved ' + r.name); } catch (e) { toast(e.message); }
}

// Review link
onSubmit('t-review-form', 'review', () => call(api.tools.reviewLink, { placeId: $('t-review-id').value, query: $('t-review-id').value ? '' : $('t-review-q').value }), (r, out) => {
  put(out, table(['Business', 'Review link', ''], r.results.map((x) => [
    el('div', {}, el('div', { dir: 'auto', text: x.name || 'Place ID ' + x.placeId }), x.address ? el('div', { class: 'hint', dir: 'auto', text: x.address }) : null),
    el('span', { class: 'mono small break', text: x.reviewLink }),
    el('div', { class: 'btns nowrap' },
      el('button', { type: 'button', class: 'btn small primary', text: 'Copy', onclick: () => copy(x.reviewLink, 'Review link copied') }),
      el('button', { type: 'button', class: 'btn small', text: 'Open', onclick: () => call(api.shell.openExternal, x.reviewLink).catch((e) => toast(e.message)) }))])));
});

// Sitemap
async function makeSitemap() {
  await runTool('sitemap', () => call(api.tools.sitemap, { csv: $('t-sitemap-csv').value }), (r, out) => {
    tb.sitemapXml = r.xml;
    const lines = r.xml.split('\n');
    put(out, 
      el('div', { class: 'note ' + (r.invalid.length ? 'warn' : 'ok'), text: `${r.count} ${r.count === 1 ? 'URL' : 'URLs'} in the sitemap.` + (r.invalid.length ? ` ${r.invalid.length} ${r.invalid.length === 1 ? 'line does' : 'lines do'} not start with a full https:// address: ` + r.invalid.slice(0, 5).map((x) => `line ${x.line}`).join(', ') + '.' : '') }),
      el('div', { class: 'out-head top-gap' }, el('h3', { text: 'sitemap.xml' }), el('div', { class: 'btns' },
        el('button', { type: 'button', class: 'btn small primary', id: 't-sitemap-save', text: 'Save sitemap.xml', onclick: () => saveText('sitemap', tb.sitemapXml, 'sitemap.xml') }),
        el('button', { type: 'button', class: 'btn small', text: 'Copy', onclick: () => copy(tb.sitemapXml, 'Sitemap copied') }))),
      el('pre', { class: 'code-out', text: lines.length > 400 ? lines.slice(0, 400).join('\n') + `\n... ${lines.length - 400} more lines` : r.xml }),
      el('p', { class: 'hint top-gap', text: 'Submit it in Google Search Console. Google no longer accepts sitemap pings.' }));
  }, $('t-sitemap-make'));
}
$('t-sitemap-make').addEventListener('click', makeSitemap);
$('t-sitemap-open').addEventListener('click', async () => {
  try { const f = await call(api.tools.openCsv); if (f) { $('t-sitemap-csv').value = f.csv; toast('Opened ' + f.name); makeSitemap(); } } catch (e) { showError('t-sitemap-error', e); }
});

// hreflang
onSubmit('t-hreflang-form', 'hreflang', () => call(api.tools.hreflang, { url: $('t-hreflang-url').value }), (r, out) => {
  if (r.error) throw new Error('Could not read that page: ' + r.error);
  put(out, 
    problemList(r.problems || [], 'No hreflang problems found.'),
    el('h3', { class: 'top-gap', text: 'Tags on the page' }),
    table(['Language', 'Address'], (r.tags || []).map((t) => [t.lang, el('span', { class: 'mono small break', text: t.href })])),
    (r.checks || []).length ? el('h3', { class: 'top-gap', text: 'Alternates' }) : null,
    (r.checks || []).length ? table(['Language', 'Status', 'Links back', 'Canonical to itself'], r.checks.map((c) => [c.lang, statusCell(c.status), yesNo(c.returnLink), c.canonicalSelf == null ? 'n/a' : yesNo(c.canonicalSelf)]), [1]) : null);
});

// Compare fetch
onSubmit('t-compare-form', 'compare', () => call(api.tools.compare, { url: $('t-compare-url').value }), (r, out) => {
  put(out, 
    table(['Fetched as', 'Status', 'Words', 'Links', 'Lang', 'Title'], r.rows.map((x) => [x.label, statusCell(x.status), x.words ?? '', x.links ?? '', x.lang || '', x.title]), [1, 2, 3]),
    el('h3', { class: 'top-gap', text: 'Differences' }),
    problemList(r.diffs, 'None. Every agent gets the same page.'));
});

// RSS
onSubmit('t-rss-form', 'rss', () => call(api.tools.rss, { url: $('t-rss-url').value }), (r, out) => {
  put(out, 
    el('p', { class: 'muted', text: `${r.count} ${r.count === 1 ? 'item' : 'items'} (HTTP ${r.status}).` }),
    table(['Date', 'Title', 'Link'], r.items.map((x) => [x.date, x.title, el('span', { class: 'mono small break', text: x.link })])));
});

// Knowledge Graph
onSubmit('t-kg-form', 'kg', () => call(api.tools.kg, { query: $('t-kg-q').value }), (r, out) => {
  put(out, table(['Name', 'Types', 'Description', 'Score'], r.results.map((x) => [x.name, x.types, x.description, x.score]), [3]));
});

// Algorithm updates
function renderUpdates() {
  const L = tb.meta.links;
  put($('t-updates-out'), 
    el('ul', { class: 'link-list' }, ...L.updates.map((x) => el('li', {}, el('div', {}, el('div', { text: x.label }), el('div', { class: 'hint mono', text: x.url })),
      el('button', { type: 'button', class: 'btn small', text: 'Open', onclick: () => call(api.shell.openExternal, x.url).catch((e) => toast(e.message)) })))),
    el('h3', { class: 'top-gap', text: 'Not in the toolbox' }),
    el('dl', { class: 'kv wide' }, ...L.notBuilt.flatMap((x) => [el('dt', { text: x.label }), el('dd', { text: x.note })])));
}

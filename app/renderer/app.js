// SEO MENA Engine renderer. Talks to the main process only through window.api.
'use strict';
const $ = (id) => document.getElementById(id);
// window.api comes from preload.cjs (global name: api).

// Every api call returns { ok, data } or { error }.
async function call(fn, ...args) {
  const r = await fn(...args);
  if (!r || r.error) throw new Error((r && r.error) || 'Something went wrong.');
  return r.data;
}
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
let toastTimer = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
function showError(box, err) { const b = $(box); if (!err) { b.hidden = true; b.textContent = ''; return; } b.textContent = err.message || String(err); b.hidden = false; }
async function copy(text, what = 'Copied') { await navigator.clipboard.writeText(text); toast(what); }
const scoreClass = (n) => (n == null ? 's-none' : n >= 85 ? 's-good' : n >= 60 ? 's-mid' : 's-bad');

const state = { info: null, settings: null, keys: null, screen: 'audit', auditJob: null, lastAudit: null, leadTimer: null };

// ---------- navigation ----------
const loaders = { reports: loadReports, settings: loadSettings, lead: loadLeadLog, audit: () => {} };
function go(screen) {
  if (!state.info.screens.includes(screen)) screen = 'home';
  state.screen = screen;
  for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('active', b.dataset.screen === screen);
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== 'screen-' + screen;
  $('main').scrollTop = 0;
  api.app.setScreen(screen);
  if (loaders[screen]) loaders[screen]();
}
$('nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.screen); });
// Ctrl+1 to Ctrl+9 open the first nine screens in the order main gives (the sidebar order, Home first).
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || !/^[1-9]$/.test(e.key) || !state.info) return;
  const s = state.info.screens[Number(e.key) - 1];
  if (s) { e.preventDefault(); go(s); }
});
$('about').addEventListener('click', () => api.app.about());

// ---------- Audit ----------
function fillAuditDefaults() {
  const s = state.settings;
  if (!$('a-max').value) $('a-max').value = s.maxPages;
  if (!$('a-wa').value) $('a-wa').value = s.whatsapp;
  $('a-psi').checked = !!s.psi;
  updatePsiNote();
}
function updatePsiNote() {
  const has = state.keys && state.keys.psi.set;
  $('a-psi-note').textContent = $('a-psi').checked && !has ? 'No PageSpeed key in Settings. The audit will run without PageSpeed: speed is not measured, and the score leaves it out.' : '';
}
$('a-psi').addEventListener('change', updatePsiNote);

function setRunning(on) {
  $('a-run').disabled = on; $('a-cancel').hidden = !on; $('a-cancel').disabled = false;
  for (const id of ['a-site', 'a-max', 'a-wa', 'a-psi']) $(id).disabled = on;
}
function logLine(line) { const l = $('a-log'); l.textContent += line + '\n'; l.scrollTop = l.scrollHeight; }
function setPct(p) { const v = Math.round(Math.max(0, Math.min(1, p)) * 100); $('a-bar').style.width = v + '%'; $('a-pct').textContent = v + '%'; }

$('audit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError('a-error', null);
  try {
    const r = await call(api.audit.start, { site: $('a-site').value, maxPages: $('a-max').value, psi: $('a-psi').checked, whatsapp: $('a-wa').value });
    state.auditJob = r.jobId;
    $('a-log').textContent = ''; setPct(0);
    $('a-status').textContent = 'Running'; $('a-progress-card').hidden = false; $('a-result').hidden = true;
    if (r.psiNote) logLine(r.psiNote);
    setRunning(true);
  } catch (err) { showError('a-error', err); }
});
$('a-cancel').addEventListener('click', async () => { if (state.auditJob) { $('a-cancel').disabled = true; $('a-status').textContent = 'Cancelling'; await api.audit.cancel(state.auditJob); } });
api.on.progress((p) => {
  if (p.jobId !== state.auditJob) return;
  logLine(p.line);
  if (p.pct != null) setPct(p.pct);
});
api.on.done((d) => {
  if (d.jobId !== state.auditJob) return;
  state.auditJob = null; setRunning(false);
  if (d.error) { $('a-status').textContent = d.cancelled ? 'Cancelled' : 'Failed'; logLine(d.error); if (!d.cancelled) showError('a-error', new Error(d.error)); return; }
  setPct(1); $('a-status').textContent = 'Finished';
  state.lastAudit = d.result; renderResult(d.result); openOffsite(d.result.files.full);
});

const CATS = [['tech', 'Technical'], ['onpage', 'On-page'], ['content', 'Content'], ['local', 'Business data'], ['ai', 'AI'], ['geo', 'GEO'], ['speed', 'Speed']];
function renderResult(r) {
  const s = r.summary; const n = s.scores.overall;
  const big = $('r-score'); big.className = 'score-big ' + (n == null ? '' : scoreClass(n)); big.querySelector('.n').textContent = n ?? '–';
  $('r-site').textContent = s.host;
  $('r-copy').disabled = !s.whatsappSummary; $('r-copy').title = s.whatsappSummary ? '' : 'There is nothing to send: no score or no finding';
  $('r-meta').textContent = `${n == null ? 'No score: most pages could not be read. ' : `Grade ${s.grade}. `}${n == null ? '' : s.critical ? 'A critical problem holds the score at 40 or less. ' : s.cap < 100 ? `A serious problem holds the score at ${s.cap} or less. ` : ''}${s.pages} ${s.pages === 1 ? 'page' : 'pages'} checked in ${s.durationSec} ${s.durationSec === 1 ? 'second' : 'seconds'}.`;
  $('r-cats').replaceChildren(...CATS.map(([k, label]) => {
    const v = s.scores[k];
    return el('div', { class: 'cat ' + scoreClass(v) }, el('div', { class: 'k', text: label }), el('div', { class: 'v' + (v == null ? ' none' : ''), text: v != null ? v : k === 'content' ? 'notes only' : 'not measured' }));
  }));
  const facts = [];
  if (s.geo) facts.push(el('span', { title: 'Our own checklist after the GEO-16 study. It is not part of the score and does not predict AI citations.' }, 'Content checklist ', el('b', { text: s.geo.avg }), ` of 1, ${s.geo.pass} of ${s.geo.pages} pages at 0.70 or more`));
  if (s.psi && !s.psi.error) facts.push(el('span', {}, 'PageSpeed mobile ', el('b', { text: s.psi.performance ?? 'n/a' }), `, LCP ${s.psi.lcp != null ? (s.psi.lcp / 1000).toFixed(1) + ' s' : 'n/a'}, CLS ${s.psi.cls != null ? s.psi.cls.toFixed(2) : 'n/a'}, TBT ${s.psi.tbt != null ? Math.round(s.psi.tbt) + ' ms' : 'n/a'}`));
  else facts.push(el('span', { class: 'muted', id: 'r-nospeed', text: `Speed not measured${s.psi && s.psi.error ? ' (' + s.psi.error + ')' : ''}. The score leaves it out: do not compare it with a score that has speed.` }));
  $('r-facts').replaceChildren(...facts);
  $('r-fixes').replaceChildren(...s.top.map((i) => el('li', {}, el('span', { class: 'sev ' + i.sev, text: i.sev }), el('span', { text: i.en }), i.pages ? el('span', { class: 'pages', text: i.pages + (i.pages === 1 ? ' page' : ' pages') }) : null)));
  $('a-result').hidden = false;
  $('a-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('r-full').addEventListener('click', () => state.lastAudit && call(api.reports.view, state.lastAudit.files.full).catch((e) => toast(e.message)));
$('r-mini').addEventListener('click', () => state.lastAudit && call(api.reports.view, state.lastAudit.files.mini).catch((e) => toast(e.message)));
$('r-folder').addEventListener('click', () => state.lastAudit && call(api.reports.showInFolder, state.lastAudit.files.full).catch((e) => toast(e.message)));
$('r-copy').addEventListener('click', () => state.lastAudit && copy(state.lastAudit.summary.whatsappSummary, 'WhatsApp summary copied'));
$('r-rerun').addEventListener('click', () => $('audit-form').requestSubmit());

// ---------- Reports ----------
const TYPE_LABEL = { full: 'Full', mini: 'Mini', visibility: 'AI visibility', strategy: 'Strategy', geolab: 'GEO Lab' };
async function loadReports() {
  try {
    const r = await call(api.reports.list);
    $('rep-dir').textContent = r.dir;
    if (!r.rows.length) { $('rep-rows').replaceChildren(el('tr', {}, el('td', { colspan: 5, class: 'empty', text: 'No reports yet. Run an audit and the reports appear here.' }))); return; }
    $('rep-rows').replaceChildren(...r.rows.map((x) => el('tr', {},
      el('td', { text: x.date }), el('td', { text: x.site, dir: 'auto' }), el('td', {}, el('span', { class: 'pill', text: TYPE_LABEL[x.type] })),
      el('td', { class: 'num' }, el('span', { class: 'score ' + (typeof x.score === 'number' ? scoreClass(x.score) : ''), text: x.score ?? '' }), x.noSpeed ? el('div', { class: 'hint', title: 'Speed was not measured. Do not compare this score with one that has speed.', text: 'no speed' }) : null),
      el('td', { class: 'num' }, el('div', { class: 'btns' },
        el('button', { class: 'btn small', text: 'Open', onclick: () => call(api.reports.view, x.path).catch((e) => toast(e.message)) }),
        x.type === 'full' ? el('button', { class: 'btn small', text: 'Off the website', title: 'Add what the Google profile and the directories show', onclick: () => { go('audit'); $('a-result').hidden = !(state.lastAudit && state.lastAudit.files.full === x.path); openOffsite(x.path, { scroll: true }); } }) : null,
        el('button', { class: 'btn small', text: 'Show in folder', onclick: () => call(api.reports.showInFolder, x.path).catch((e) => toast(e.message)) }),
        el('button', { class: 'btn small danger', text: 'Delete', onclick: async () => { try { if (await call(api.reports.delete, x.path)) { toast('Moved to the Recycle Bin'); loadReports(); } } catch (e) { toast(e.message); } } }))))));
  } catch (e) { toast(e.message); }
}
$('rep-refresh').addEventListener('click', loadReports);
$('rep-open-folder').addEventListener('click', () => call(api.reports.openFolder).catch((e) => toast(e.message)));

// ---------- Settings ----------
const KEY_ROWS = [['psi', 'PageSpeed Insights'], ['places', 'Places'], ['kg', 'Knowledge Graph'], ['openai', 'OpenAI'], ['gemini', 'Gemini'], ['perplexity', 'Perplexity'], ['anthropic', 'Anthropic'], ['serper', 'Serper (Google top results, optional)'], ['opr', 'Open PageRank (optional)'], ['gsc', 'Google OAuth client secret (Search Console, optional)']];
async function refreshSettings() {
  const r = await call(api.settings.get);
  state.settings = r.settings; state.keys = r.keys; state.encryption = r.encryption;
}
function renderKeys() {
  $('s-enc').hidden = state.encryption;
  $('s-keys').replaceChildren(...KEY_ROWS.map(([id, label]) => {
    const k = state.keys[id];
    const input = el('input', { type: 'password', id: 'k-' + id, placeholder: k.set ? 'Paste a new key to replace it' : 'Paste the key', spellcheck: 'false', autocomplete: 'off' });
    const result = el('div', { class: 'result' });
    const save = async () => {
      try { state.keys = await call(api.settings.setKey, id, input.value); input.value = ''; renderKeys(); toast(label + ' key saved'); } catch (e) { result.className = 'result note error'; result.textContent = e.message; }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    return el('div', { class: 'key-row' },
      el('div', { class: 'name', text: label }),
      el('div', { class: 'state ' + (k.set ? 'set' : 'unset'), text: k.set ? 'Set, ends in ' + k.last4 : 'Not set' }),
      input,
      el('div', { class: 'btns' },
        el('button', { class: 'btn small primary', text: 'Save', onclick: save }),
        el('button', { class: 'btn small', text: 'Clear', disabled: !k.set, onclick: async () => { state.keys = await call(api.settings.clearKey, id); renderKeys(); toast(label + ' key cleared'); } }),
        el('button', { class: 'btn small', text: 'Test', disabled: !k.set, onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true; result.className = 'result muted'; result.textContent = 'Testing...';
          try { const t = await call(api.settings.testKey, id); result.className = 'result ' + (t.ok ? 'note ok' : 'note error'); result.textContent = t.ok ? 'OK' : t.message; } catch (err) { result.className = 'result note error'; result.textContent = err.message; }
          b.disabled = false;
        } })),
      result);
  }));
}
function renderPrices() {
  const P = state.info.prices;
  $('p-note').textContent = `Price list v${P.version}, frozen until 14 Jan 2027. Change it in app/config/prices.mjs after that date.`;
  const items = [[P.setup.label, `${P.setup.once} ${P.currency} once, done in ${P.setup.days} working days, paid after delivery`]];
  for (const p of P.plans) items.push([p.label + ' plan', `${p.monthly} ${P.currency} a month` + (p.intro ? ` (${p.intro} for the first ${p.introMonths} months)` : '')]);
  items.push(['Yearly contract', P.yearlyContract ? 'Yes' : 'None']);
  $('p-list').replaceChildren(...items.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
}
async function loadSettings() {
  await refreshSettings();
  const s = state.settings;
  $('s-dir').textContent = s.reportsDir; $('s-dir').title = s.reportsDir;
  $('s-wa').value = s.whatsapp; $('s-max').value = s.maxPages; $('s-psi').checked = !!s.psi;
  for (const k of ['openai', 'gemini', 'perplexity', 'claude']) $('m-' + k).value = s.models[k] || '';
  $('s-runs').value = s.visibilityRuns || 3;
  $('s-strategy-model').value = s.strategyModel || '';
  renderKeys(); renderPrices();
}
$('s-dir-change').addEventListener('click', async () => { const s = await call(api.settings.chooseFolder); state.settings = s; $('s-dir').textContent = s.reportsDir; });
$('s-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { state.settings = await call(api.settings.set, { whatsapp: $('s-wa').value, maxPages: $('s-max').value, psi: $('s-psi').checked }); $('s-saved').textContent = 'Saved'; $('a-max').value = ''; $('a-wa').value = ''; fillAuditDefaults(); } catch (err) { $('s-saved').textContent = err.message; }
  setTimeout(() => { $('s-saved').textContent = ''; }, 2500);
});
$('s-models').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { state.settings = await call(api.settings.set, { models: Object.fromEntries(['openai', 'gemini', 'perplexity', 'claude'].map((k) => [k, $('m-' + k).value])), visibilityRuns: $('s-runs').value, strategyModel: $('s-strategy-model').value }); $('m-saved').textContent = 'Saved'; } catch (err) { $('m-saved').textContent = err.message; }
  setTimeout(() => { $('m-saved').textContent = ''; }, 2500);
});

// ---------- Lead check ----------
const LEAD_FIELDS = ['l-query', 'l-name', 'l-rank', 'l-rating', 'l-reviews', 'l-leader', 'l-leader-label', 'l-leader-custom', 'l-leader-verb', 'l-audience', 'l-issue', 'l-code', 'l-cat', 'l-seek', 'l-phone'];
function leadForm() {
  const label = $('l-leader-label').value === 'custom' ? $('l-leader-custom').value : $('l-leader-label').value;
  return {
    query: $('l-query').value, name: $('l-name').value, rank: $('l-rank').value, rating: $('l-rating').value, reviews: $('l-reviews').value,
    leaderReviews: $('l-leader').value, leaderLabel: label, leaderVerb: $('l-leader-verb').value, audience: $('l-audience').value,
    issueType: $('l-issue').value, issueCode: $('l-code').value, issueCategory: $('l-cat').value, issueSeek: $('l-seek').value, phone: $('l-phone').value,
    saw: [...document.querySelectorAll('#l-saw [aria-pressed="true"]')].map((b) => b.dataset.saw),
  };
}
function syncIssueFields() {
  const t = $('l-issue').value;
  $('l-code-wrap').hidden = t !== 'pluscode'; $('l-cat-wrap').hidden = t !== 'category';
  $('l-leader-custom-wrap').hidden = $('l-leader-label').value !== 'custom';
}
const formReady = (f) => f.query.trim() && f.name.trim() && f.rank && f.rating && f.reviews !== '' && f.leaderReviews !== '';
function autosize() { for (const t of document.querySelectorAll('textarea.auto')) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; } }
function setLeadButtons() { const has = !!$('l-opener').value; for (const id of ['l-copy-opener', 'l-wa', 'l-save', 'l-copy-steps']) $(id).disabled = !has; }
function clearOutputs() { $('l-opener').value = ''; $('l-chars').textContent = ''; $('l-warn').replaceChildren(); $('l-steps').value = ''; setNotes(''); autosize(); setLeadButtons(); }
// The /notes line for our Telegram bot, and how many notes it holds: three is what the first message needs.
function setNotes(line) { const n = line ? line.split('|').at(-1).split('،').length : 0; $('l-notes').value = line; $('l-copy-notes').disabled = !line; $('l-notes-n').textContent = !n ? '' : n < 3 ? `${n} of 3 notes. Look at his page and tick what is missing.` : n > 5 ? `${n} notes: a lot for a first message.` : `${n} notes`; }
async function regenerate() {
  syncIssueFields();
  const f = leadForm();
  if (!formReady(f)) { showError('l-error', null); clearOutputs(); return; }
  try {
    const g = await call(api.lead.generate, f);
    showError('l-error', null);
    $('l-opener').value = g.opener; $('l-chars').textContent = g.chars + ' characters';
    $('l-warn').replaceChildren(...g.warnings.map((w) => el('li', { text: w })));
    $('l-steps').value = g.steps; $('l-price').value = g.price; setNotes(g.notes);
    autosize(); setLeadButtons();
  } catch (e) { showError('l-error', e); clearOutputs(); }
}
$('l-steps').addEventListener('input', autosize);
window.addEventListener('resize', autosize);
for (const id of LEAD_FIELDS) { $(id).addEventListener('input', () => { clearTimeout(state.leadTimer); state.leadTimer = setTimeout(regenerate, 120); }); $(id).addEventListener('change', regenerate); }

$('l-parse').addEventListener('click', async () => {
  try {
    const p = await call(api.lead.parse, $('l-paste').value);
    const found = [];
    if (p.name) { $('l-name').value = p.name; found.push('name'); }
    if (p.rating != null) { $('l-rating').value = p.rating; found.push('rating'); }
    if (p.reviews != null) { $('l-reviews').value = p.reviews; found.push('reviews'); }
    if (p.phone) { $('l-phone').value = p.phone; found.push('phone'); }
    if (p.issue) {
      $('l-issue').value = p.issue.type; found.push('address issue');
      if (p.issue.type === 'pluscode') $('l-code').value = p.issue.code;
    } else $('l-issue').value = 'none';
    if (p.category) found.push('category «' + p.category + '»');
    $('l-parse-note').textContent = found.length ? 'Found: ' + found.join(', ') + '. Check every field, then add the search, rank and leader.' : 'Nothing recognised. Fill the form by hand.';
    regenerate();
  } catch (e) { $('l-parse-note').textContent = e.message; }
});
$('l-copy-opener').addEventListener('click', () => $('l-opener').value && copy($('l-opener').value, 'Opener copied'));
for (const b of document.querySelectorAll('#l-saw button')) b.addEventListener('click', () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); regenerate(); });
$('l-copy-notes').addEventListener('click', () => $('l-notes').value && copy($('l-notes').value, 'Copied. Paste it to our Telegram bot'));
$('l-copy-steps').addEventListener('click', () => $('l-steps').value && copy($('l-steps').value, 'Steps copied'));
$('l-copy-price').addEventListener('click', () => $('l-price').value && copy($('l-price').value, 'Price answer copied'));
$('l-wa').addEventListener('click', async () => {
  if (!$('l-opener').value) return toast('Fill the form first');
  try { await call(api.shell.openWhatsApp, $('l-phone').value, $('l-opener').value); } catch (e) { showError('l-error', e); }
});
$('l-save').addEventListener('click', async () => {
  try { renderLeadLog(await call(api.lead.save, leadForm())); toast('Saved to the lead log'); } catch (e) { showError('l-error', e); }
});
const STATUSES = ['drafted', 'sent', 'skipped', 'replied', 'replied-yes', 'replied-no', 'client'];
async function loadLeadLog() {
  try { renderLeadLog(await call(api.lead.list, $('l-filter').value)); } catch (e) { toast(e.message); }
  if (!$('l-price').value) regenerate();
  if (!$('l-price').value) { try { const g = await call(api.lead.generate, { query: 'x', name: 'x', rank: 1, rating: 5, reviews: 1, leaderReviews: 1 }); $('l-price').value = g.price; } catch { /* ignore */ } }
  autosize(); setLeadButtons();
}
// "/link name | trade | phone" for the Telegram bot. It guesses the trade from the words we searched for.
function shopLinkLine(x) { const c = (s) => String(s || '').replace(/[|\n]/g, ' ').replace(/\s+/g, ' ').trim(); return `/link ${c(x.business)} | ${c(x.search)} | ${c(x.phone)}`; }
function renderLeadLog(r) {
  $('l-sent-today').textContent = `${r.sentToday} sent today · ${r.total} in the log`;
  const d = $('l-daily'); d.hidden = r.sentToday <= r.limit;
  d.textContent = `You marked ${r.sentToday} openers as sent today. Keep to about ${r.limit} a day to protect the WhatsApp number, and stop if WhatsApp shows any warning.`;
  if (!r.rows.length) { $('l-log').replaceChildren(el('tr', {}, el('td', { colspan: 9, class: 'empty', text: r.status ? 'No leads with this status.' : 'No leads yet. Save an opener and it appears here.' }))); return; }
  $('l-log').replaceChildren(...r.rows.map((x) => {
    const sel = el('select', { 'aria-label': 'Status' }, ...STATUSES.map((s) => el('option', { value: s, text: s, selected: s === x.status })));
    sel.addEventListener('change', async () => { try { renderLeadLog(await call(api.lead.setStatus, x.index, sel.value, $('l-filter').value)); } catch (e) { toast(e.message); } });
    return el('tr', {}, el('td', { class: 'nowrap', text: x.date }), el('td', { dir: 'auto' }, el('div', { text: x.business }), x.note ? el('div', { class: 'hint', text: x.note }) : null), el('td', { text: x.search, dir: 'rtl' }), el('td', { class: 'num', text: x.rank }),
      el('td', { class: 'num', text: x.rating }), el('td', { class: 'num', text: x.reviews }), el('td', { text: x.issue }), el('td', {}, sel),
      el('td', {}, x.phone ? el('button', { type: 'button', class: 'btn small', text: 'Shop link', title: 'Copies the line for our Telegram bot. It answers with this shop\u2019s own trial link.', onclick: () => copy(shopLinkLine(x), 'Copied. Paste it to our Telegram bot') }) : null));
  }));
}

// ---------- start ----------
// Start after every script has run (DOMContentLoaded): init uses functions from the later scripts (clients.js, home.js).
async function init() {
  state.info = await call(api.app.info);
  $('version').textContent = `Version ${state.info.version}, engine ${state.info.engine}`;
  // Ctrl+1 to Ctrl+9 open the first nine screens in sidebar order (main gives the order).
  document.querySelectorAll('#nav button').forEach((b) => { const i = state.info.screens.indexOf(b.dataset.screen); if (i >= 0 && i < 9) b.title = `Ctrl+${i + 1}`; });
  await refreshSettings();
  fillAuditDefaults();
  syncIssueFields();
  await refreshClientCtx();
  refreshTopbarStatus();
  go(state.info.lastScreen || 'home');
}
const startApp = () => init().catch((e) => { document.body.textContent = 'Could not start: ' + e.message; });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startApp); else startApp();

$('l-filter').addEventListener('change', async () => { try { renderLeadLog(await call(api.lead.list, $('l-filter').value)); } catch (e) { toast(e.message); } });

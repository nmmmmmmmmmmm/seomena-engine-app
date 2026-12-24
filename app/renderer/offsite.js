// Off the website: the card under an audit where a person writes what the public Google profile and the directories show. Uses app.js.
'use strict';

const off = { report: null, view: null, busy: false };
const OFF_STATE = { fix: ['To fix', 'pill-mid'], info: ['Noted', 'pill-core'], ok: ['OK', 'pill-ok'], unknown: ['Not measured', ''] };

function offRow(x) {
  const own = !x.name; const name = own ? el('input', { type: 'text', class: 'o-l-name', placeholder: 'Another place', dir: 'auto', spellcheck: 'false' }) : el('span', { class: 'o-l-name', dir: 'auto', text: x.name });
  const sel = el('select', { class: 'o-l-state', 'aria-label': `Is it on ${x.name || 'this place'}?` }, ...[['', 'Not checked'], ['listed', 'Yes'], ['missing', 'No']].map(([v, t]) => el('option', { value: v, text: t, selected: v === (x.state || '') })));
  const url = el('input', { type: 'text', class: 'o-l-url', dir: 'ltr', spellcheck: 'false', value: x.url || '', placeholder: 'https://', 'aria-label': `Address of the page on ${x.name || 'this place'}` });
  const p = x.page; const said = !p ? '' : p.error ? `Not read: ${p.error}` : `Read ${p.date}: ${p.nameFound ? 'name found' : 'name not found'}, ${p.phones && p.phones.length ? `${p.phones.length} phone ${p.phones.length === 1 ? 'number' : 'numbers'}` : 'no phone number shown'}`;
  return el('tr', {}, el('td', {}, name, x.start ? el('button', { type: 'button', class: 'btn small off-open', text: 'Open', title: x.start, onclick: () => call(api.shell.openExternal, x.start).catch((e) => toast(e.message)) }) : null), el('td', {}, sel), el('td', {}, url, said ? el('div', { class: 'hint', text: said }) : null));
}
function offRender(v) {
  off.view = v; const d = v.data || {}; const p = d.profile || {}; const r = d.reviews || {}; const set = (id, x) => { $('o-' + id).value = x == null ? '' : String(x); };
  $('o-for').textContent = `${v.host}, audit of ${v.date}`;
  set('names', v.names.join('\n')); for (const k of ['found', 'claimed', 'hours', 'photos', 'name', 'category', 'phone', 'website']) set(k, p[k]); for (const k of ['count', 'rating', 'replies']) set(k, r[k]);
  set('rivals', (d.rivals || []).map((x) => [x.name, x.rating ?? '', x.count ?? ''].join(' | ')).join('\n')); set('searches', (d.searches || []).join('\n')); $('o-seen').checked = false;
  $('o-listings').replaceChildren(...v.listings.map(offRow), offRow({}));
  $('o-pack').disabled = !v.serper; $('o-pack-note').textContent = v.serper ? 'One Serper search for each line, kept 7 days. The answer is the one Google gives for the whole country, so it can differ from what a customer sees next door.' : 'Needs the Serper key in Settings.';
  const R = v.result && v.result.summary.offsite;
  if (v.result) { const list = R && R.items; const order = ['fix', 'info', 'ok', 'unknown'];
    $('o-result').replaceChildren(...(list ? [el('p', { id: 'o-summary', class: 'muted', text: `${R.fix} to fix, ${R.ok} OK, ${R.info} noted, ${R.unknown} not measured. Both reports are updated.` }),
      el('table', {}, el('tbody', {}, ...[...list].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.weight - a.weight).map((i) => el('tr', {}, el('td', { class: 'off-state' }, el('span', { class: 'pill ' + OFF_STATE[i.state][1], text: OFF_STATE[i.state][0] })), el('td', { dir: 'auto' }, i.en, i.fixEn ? el('div', { class: 'hint', text: i.fixEn }) : null), el('td', { class: 'hint' }, i.date ? `${i.date}, ${i.byEn}` : '')))))]
      : [el('p', { id: 'o-summary', class: 'muted', text: 'Nothing was looked at yet: the reports say "not checked".' })]));
  } else $('o-result').replaceChildren();
}
const offForm = () => {
  const v = (id) => $('o-' + id).value; const pickOf = (list) => Object.fromEntries(list.map((k) => [k, v(k)]));
  return { names: v('names'), profile: pickOf(['found', 'claimed', 'hours', 'photos', 'name', 'category', 'phone', 'website']), reviews: pickOf(['count', 'rating', 'replies']), rivals: v('rivals'), searches: v('searches'),
    listings: [...$('o-listings').rows].map((tr) => { const n = tr.querySelector('.o-l-name'); return { name: n.value != null ? n.value : n.textContent, state: tr.querySelector('.o-l-state').value, url: tr.querySelector('.o-l-url').value }; }).filter((x) => x.name.trim() && (x.state || x.url.trim())) };
};
/** Show the card for one saved audit. */
async function openOffsite(report, { scroll = false } = {}) {
  showError('o-error', null);
  try { const v = await call(api.offsite.get, report); off.report = report; $('o-card').hidden = false; offRender(v); if (scroll) $('o-card').scrollIntoView({ block: 'start' }); } catch (e) { $('o-card').hidden = true; toast(e.message); }
}
async function offRun(button, text, steps) {
  if (off.busy || !off.report) return; off.busy = true; showError('o-error', null); const b = $(button); const label = b.textContent; b.disabled = true; b.textContent = text;
  try { let v = null; for (const step of steps) v = await step(); offRender(v); if (state.lastAudit && state.lastAudit.files.full === off.report) state.lastAudit = v.result; toast('Reports updated'); $('o-result').scrollIntoView({ block: 'nearest' }); } catch (e) { showError('o-error', e); } finally { off.busy = false; b.textContent = label; b.disabled = button === 'o-pack' && !(off.view && off.view.serper); }
}
const offSave = () => call(api.offsite.save, off.report, offForm(), $('o-seen').checked);
$('o-form').addEventListener('submit', (e) => { e.preventDefault(); offRun('o-save', 'Saving...', [offSave]); });
$('o-read').addEventListener('click', () => offRun('o-read', 'Reading...', [offSave, () => call(api.offsite.listings, off.report)]));
$('o-pack').addEventListener('click', () => offRun('o-pack', 'Asking Google...', [offSave, () => call(api.offsite.pack, off.report)]));
$('o-maps').addEventListener('click', () => { const q = $('o-names').value.split(/\n/)[0].trim() || (off.view && off.view.host) || ''; call(api.shell.openExternal, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q)).catch((e) => toast(e.message)); });

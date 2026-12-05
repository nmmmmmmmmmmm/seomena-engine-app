// GEO check screen. Uses helpers from app.js ($, el, call, toast, showError, scoreClass).
'use strict';

function geoBusy(on) {
  for (const id of ['g-run', 'g-file', 'g-url']) $(id).disabled = on;
  $('g-run').textContent = on ? 'Checking...' : 'Check page';
}
function bandBar(band) {
  return el('span', { class: 'bands', title: `Band ${band} of 3`, 'aria-label': `Band ${band} of 3` },
    ...[1, 2, 3].map((i) => el('span', { class: i <= band ? 'on b' + band : '' })), el('span', { class: 'bn', text: String(band) }));
}
const MARK = { true: ['yes', '✓', 'Met'], false: ['no', '✗', 'Not met'], null: ['na', '·', 'Not applicable'] };

function renderGeo(r) {
  const n = Math.round(r.score * 100);
  const big = $('g-score'); big.className = 'score-big ' + scoreClass(n);
  big.querySelector('.n').textContent = r.score.toFixed(2);
  $('g-target').textContent = r.file || r.url;
  $('g-meta').textContent = `${r.hits} of 16 pillars hit` + (r.file ? '. Local file.' : `. HTTP ${r.status}.`);
  const v = $('g-verdict'); v.className = 'note ' + (r.pass ? 'ok' : 'warn'); v.textContent = r.verdict;
  $('g-fixes').replaceChildren(...(r.fixes.length ? r.fixes.map((f) => el('li', {}, el('span', { class: 'fix-pillar', text: f.pillar }), el('span', { text: f.fix })))
    : [el('li', { class: 'muted', text: 'Nothing urgent. Every pillar is at band 2 or more.' })]));
  $('g-pillars').replaceChildren(...r.pillars.map((p) => el('tr', {},
    el('td', { text: p.name + (p.derived ? ' *' : '') }), el('td', {}, bandBar(p.band)), el('td', { class: 'num', text: Number(p.score).toFixed(2) }))));
  $('g-rules').replaceChildren(...r.rules.map((x) => { const [cls, sym, word] = MARK[String(x.value)] || MARK.null;
    return el('li', {}, el('span', { class: 'mark ' + cls, text: sym, title: word, 'aria-label': word }), el('span', { text: x.label })); }));
  $('g-metrics').replaceChildren(...r.metrics.flatMap((m) => [el('dt', { text: m.label }), el('dd', { text: m.value, dir: 'auto' })]));
  $('g-risks').replaceChildren(...(r.risks.length ? r.risks.map((x) => el('li', {},
    el('span', { class: 'sev ' + x.sev, text: x.sev }),
    el('div', {}, el('div', { text: x.risk }), x.sample ? el('div', { class: 'sample', dir: 'auto', text: '“' + x.sample + '”' }) : null)))
    : [el('li', { class: 'none' }, el('span', { class: 'note ok', text: 'No manipulation risks found.' }))]));
  $('g-result').hidden = false;
  $('g-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('geo-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('g-error', null); geoBusy(true);
  try { renderGeo(await call(api.geo.check, { url: $('g-url').value })); } catch (err) { showError('g-error', err); } finally { geoBusy(false); }
});
$('g-file').addEventListener('click', async () => {
  showError('g-error', null); geoBusy(true);
  try { const r = await call(api.geo.checkFile); if (r) renderGeo(r); } catch (err) { showError('g-error', err); } finally { geoBusy(false); }
});
$('g-export').addEventListener('click', async () => {
  try { const r = await call(api.geo.export); if (r) toast('Saved ' + r.name); } catch (err) { toast(err.message); }
});

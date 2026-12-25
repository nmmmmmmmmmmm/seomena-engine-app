// Active client: the switcher at the top of every screen, and filling each screen's fields for that client.
// A field is filled only while it is empty or still holds the previous client's value, so typing is never overwritten.
// Uses helpers from app.js ($, el, call, toast, go, loaders, state).
'use strict';

const cl = { ctx: null, inbox: 0, gsc: null };
window.clientCtx = null;
const hostOfUrl = (u) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// A business without a website has a page on a platform (facebook.com/name). The client file keeps a path only there. The page is its address, and the platform is not its website.
const addressOf = (u) => { const h = hostOfUrl(u); if (!h) return ''; const x = new URL(/^https?:/i.test(u) ? u : 'https://' + u); return x.pathname.length > 1 ? h + x.pathname.replace(/\/+$/, '') + x.search : h; };
const ownSite = (u) => (addressOf(u) === hostOfUrl(u) ? hostOfUrl(u) : '');

function renderClientSwitch() {
  const c = cl.ctx || {}; const list = c.clients || [];
  $('client-switch').replaceChildren(el('option', { value: '', text: list.length ? 'No client chosen' : 'No clients yet' }), ...list.map((x) => el('option', { value: x.id, text: x.name })));
  $('client-switch').value = c.id || '';
  const site = c.intake && c.intake.website ? addressOf(c.intake.website) : '';
  $('tb-site').hidden = !site; $('tb-site').textContent = site;
}
function renderTopbar() {
  $('tb-inbox').hidden = !cl.inbox; $('tb-inbox').textContent = cl.inbox === 1 ? '1 import from Claude' : `${cl.inbox} imports from Claude`;
  const g = cl.gsc; $('tb-gsc').hidden = !g;
  if (g) { $('tb-gsc').textContent = g.connected ? 'Search Console connected' : 'Search Console not connected'; $('tb-gsc').classList.toggle('chip-ok', !!g.connected); }
}
$('tb-inbox').addEventListener('click', () => go('home'));
$('tb-gsc').addEventListener('click', () => go(cl.gsc && cl.gsc.connected ? 'gsc' : 'settings'));

function fillField(id, value, prev) {
  const e = $(id); if (!e || value == null) return;
  const cur = e.value.trim();
  if (!cur || (prev != null && cur === String(prev).trim())) e.value = value;
}
// What each screen gets from the client: the audit and GEO check the site, AI visibility the brand, Keyword research the
// domain and the GO keyword families, the Content editor the country.
function prefillScreens(prev) {
  const c = cl.ctx; if (!c || !c.intake) return;
  const p = prev && prev.intake ? prev : null; const i = c.intake; const pi = p ? p.intake : {};
  fillField('a-site', ownSite(i.website), p && ownSite(pi.website));
  fillField('g-url', i.website, p && pi.website);
  fillField('t-top10-you', addressOf(i.website), p && addressOf(pi.website));
  fillField('t-top10-kws', (c.keywords || []).join('\n'), p && (p.keywords || []).join('\n'));
  fillField('v-brand', i.nameEn || i.nameAr, p && (pi.nameEn || pi.nameAr));
  fillField('v-domain', ownSite(i.website), p && ownSite(pi.website));
  fillField('v-aliases', [i.nameAr, ...(i.aliases || [])].filter((x) => x && x !== (i.nameEn || i.nameAr)).join('\n'), p && [pi.nameAr, ...(pi.aliases || [])].filter((x) => x && x !== (pi.nameEn || pi.nameAr)).join('\n'));
  fillField('v-comps', (i.competitors || []).map((x) => [x.name, hostOfUrl(x.website)].filter(Boolean).join(' | ')).join('\n'), p && (pi.competitors || []).map((x) => [x.name, hostOfUrl(x.website)].filter(Boolean).join(' | ')).join('\n'));
  const country = (i.countries || [])[0];
  if (country && $('c-geo') && [...$('c-geo').options].some((o) => o.value === country) && !(cs && cs.project)) $('c-geo').value = country;
  if (country && $('t-top10-geo') && [...$('t-top10-geo').options].some((o) => o.value === country)) $('t-top10-geo').value = country;
}

async function refreshClientCtx() {
  try {
    const prev = cl.ctx; cl.ctx = await call(api.clients.context); window.clientCtx = cl.ctx.id ? cl.ctx : null;
    renderClientSwitch(); prefillScreens(prev);
  } catch (e) { toast(e.message); }
}
async function setActiveClient(id) {
  try {
    const prev = cl.ctx; cl.ctx = await call(api.clients.setActive, id || ''); window.clientCtx = cl.ctx.id ? cl.ctx : null;
    renderClientSwitch(); prefillScreens(prev);
    if (state.screen && loaders[state.screen]) loaders[state.screen]();
    toast(cl.ctx.id ? `Working on ${(cl.ctx.clients.find((x) => x.id === cl.ctx.id) || {}).name || 'the client'}` : 'No client chosen');
  } catch (e) { toast(e.message); }
}
$('client-switch').addEventListener('change', () => setActiveClient($('client-switch').value));

// Inbox and Search Console chips, refreshed with Home and when screens change.
async function refreshTopbarStatus() {
  try { const s = await call(api.sync.status); cl.inbox = s.inbox.filter((x) => x.info).length; } catch { cl.inbox = 0; }
  try { cl.gsc = await call(api.gsc.status); } catch { cl.gsc = null; }
  renderTopbar();
}

// Open the Keyword research top 10 check with keywords filled in.
window.openKeywordTop10 = (keywords = []) => {
  go('keywords'); if (window.showKwTab) window.showKwTab('kwdata');
  if (keywords.length) $('t-top10-kws').value = [...new Set(keywords.map((k) => String(k).trim()).filter(Boolean))].slice(0, 20).join('\n');
  $('t-top10-kws').focus();
};

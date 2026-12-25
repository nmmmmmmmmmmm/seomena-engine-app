// SEO MENA Engine: Electron main process. All network calls and file access happen here.
import { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, Menu, nativeImage } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createSettings, testKey, KEY_NAMES } from './backend/settings.mjs';
import { runAuditJob, updateOffsite, ENGINE_VERSION } from './backend/audit.mjs';
import * as Offsite from './backend/offsite.mjs';
import { listReports, checkReportPath, orphanJson } from './backend/reports.mjs';
import { parseMapsText, generateAll, waLink, ISSUE_TYPES, SAW } from './backend/lead.mjs';
import { createLeadLog, STATUSES } from './backend/leadlog.mjs';
import { PRICES } from './config/prices.mjs';
import { geoCheckUrl, geoCheckHtml, readHtmlFile } from './backend/geo.mjs';
import * as Tools from './backend/tools.mjs';
import * as Vis from './backend/visibility.mjs';
import { runStrategyJob, estimateRun, latestVisibility } from './backend/strategy/pipeline.mjs';
import * as Intake from './backend/strategy/intake.mjs';
import { expandSeeds, createSuggestClient, SOURCES } from './backend/strategy/suggest.mjs';
import { fetchTrending, COUNTRIES, CITIES } from './backend/strategy/trends.mjs';
import { intentOf, demandOf } from './backend/strategy/score.mjs';
import { INDUSTRIES, placesFor } from './backend/strategy/offsite.mjs';
import { normKey } from './backend/strategy/normalize.mjs';
import * as V from './backend/validate.mjs';
import * as Content from './backend/content.mjs';
import { runGeoLabJob, estimateGeoLab, LAB_DEFAULT_MODEL, MAX_COMPETITORS } from './backend/geolab.mjs';
import * as Wiki from './backend/strategy/wiki.mjs';
import * as Serp from './backend/serp.mjs';
import * as WS from './backend/workspace.mjs';
import * as Sync from './backend/sync.mjs';
import * as Gsc from './backend/gsc.mjs';
import * as Weekly from './backend/gsc-weekly.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const APP_NAME = 'SEO MENA Engine';
// Screens in sidebar order; Ctrl+1..9 open the first nine (since 0.5.0 the shortcuts follow the sidebar).
const SCREENS = ['home', 'strategy', 'keywords', 'content', 'geolab', 'audit', 'geo', 'visibility', 'gsc', 'lead', 'reports', 'toolbox', 'settings'];

// Tests point userData and Documents at a temporary folder.
if (process.env.SEOMENA_USER_DATA) app.setPath('userData', process.env.SEOMENA_USER_DATA);
if (process.env.SEOMENA_DOCUMENTS) app.setPath('documents', process.env.SEOMENA_DOCUMENTS);
if (process.env.SEOMENA_DESKTOP) app.setPath('desktop', process.env.SEOMENA_DESKTOP);
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.seomena.engine');

let win = null;
let settings = null;
let leadLog = null;
let lastGeo = null; // last GEO check result, for Export JSON
let contentProject = null; // the Content Editor's open project (model + competitor pages)
let lastFanout = null; // last fan-out coverage of the draft, used by the live score
const jobs = new Map(); // jobId -> { kind, ctrl }

const icon = () => {
  const p = join(here, 'renderer', 'img', 'icon.png');
  return existsSync(p) ? nativeImage.createFromPath(p) : undefined;
};

function createWindow() {
  const s = settings.get();
  const w = s.window || {};
  win = new BrowserWindow({
    width: Math.max(980, w.width || 1240), height: Math.max(660, w.height || 820), x: w.x, y: w.y,
    minWidth: 980, minHeight: 660, title: APP_NAME, icon: icon(), backgroundColor: '#FFFFFF', show: false,
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (w.maximized) win.maximize();
  win.once('ready-to-show', () => { if (!process.env.SEOMENA_HIDDEN) win.show(); });
  const saveBounds = () => { if (!win || win.isDestroyed()) return; const b = win.getNormalBounds(); settings.set({ window: { ...b, maximized: win.isMaximized() } }); };
  win.on('close', saveBounds);
  // No navigation away from the app; links go to the default browser through the checked handler.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { openExternalSafe(url); return { action: 'deny' }; });
  win.loadFile(join(here, 'renderer', 'index.html'));
}

function openExternalSafe(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:') return shell.openExternal(u.toString());
  } catch { /* ignore */ }
  return Promise.resolve();
}

// Report viewer: no preload, sandboxed, JavaScript off (the reports render without it).
function openViewer(file) {
  const v = new BrowserWindow({
    width: 1100, height: 860, title: basename(file) + ' - ' + APP_NAME, icon: icon(), autoHideMenuBar: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false },
  });
  v.setMenu(Menu.buildFromTemplate([
    { label: 'Open in browser', click: () => shell.openPath(file) },
    { label: 'Show in folder', click: () => shell.showItemInFolder(file) },
    { label: 'Close', accelerator: 'Esc', click: () => v.close() },
  ]));
  v.setMenuBarVisibility(true);
  v.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); openExternalSafe(url); } });
  v.webContents.setWindowOpenHandler(({ url }) => { openExternalSafe(url); return { action: 'deny' }; });
  v.loadFile(file);
  return v;
}

function showAbout() {
  return dialog.showMessageBox(win, {
    type: 'info', title: 'About ' + APP_NAME, message: APP_NAME, icon: icon(),
    detail: `App version ${app.getVersion()}\nEngine version ${ENGINE_VERSION}\nseo-mena.com\n\nShortcuts: Ctrl+1 to Ctrl+9 open the sidebar items in order, from Home to Search Console (Home, Client strategy, Keyword research, Content editor, GEO Lab, Audit, GEO check, AI visibility, Search Console). Hover a sidebar item to see its key.`, buttons: ['OK', 'Open seo-mena.com'], defaultId: 0,
  }).then((r) => { if (r.response === 1) shell.openExternal('https://seo-mena.com/'); return true; });
}
function buildMenu() {
  const about = showAbout;
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ label: 'Open reports folder', click: () => { const d = settings.get().reportsDir; mkdirSync(d, { recursive: true }); shell.openPath(d); } }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
    { label: 'Help', submenu: [{ label: 'About ' + APP_NAME, click: about }] },
  ]));
}

// Every handler validates input; errors go back as { error } so the renderer can show them.
function handle(channel, fn) {
  ipcMain.handle(channel, async (e, ...args) => {
    if (!win || e.sender !== win.webContents) return { error: 'Not allowed.' };
    try { return { ok: true, data: await fn(...args) }; } catch (err) {
      return { error: err instanceof V.InputError ? err.message : String(err && err.message ? err.message : err).slice(0, 300) };
    }
  });
}
const send = (ch, payload) => { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); };

function registerIpc() {
  handle('app:info', () => ({ name: APP_NAME, version: app.getVersion(), engine: ENGINE_VERSION, prices: PRICES, screens: SCREENS, lastScreen: settings.get().lastScreen }));
  handle('app:about', () => showAbout());
  handle('app:setScreen', (s) => { settings.set({ lastScreen: V.oneOf(s, SCREENS, 'Screen') }); return true; });

  // Settings
  handle('settings:get', () => ({ settings: settings.get(), keys: settings.keyStatus(), encryption: safeStorage.isEncryptionAvailable() }));
  handle('settings:set', (p = {}) => {
    const patch = {};
    if ('whatsapp' in p) patch.whatsapp = V.phone(p.whatsapp);
    if ('maxPages' in p) patch.maxPages = V.int(p.maxPages, 10, 200, 'Max pages');
    if ('psi' in p) patch.psi = !!p.psi;
    if ('visibilityRuns' in p) patch.visibilityRuns = V.int(p.visibilityRuns, 1, 10, 'Runs per question');
    if ('strategyModel' in p) patch.strategyModel = V.str(p.strategyModel, 80, 'Strategy model');
    if ('gscWeekly' in p) patch.gscWeekly = !!p.gscWeekly;
    if ('gscClientId' in p) patch.gscClientId = V.str(p.gscClientId, 200, 'Google OAuth client ID');
    if ('models' in p && p.models && typeof p.models === 'object') patch.models = Object.fromEntries(Object.entries(p.models).map(([k, v]) => [k, V.str(v, 80, 'Model')]));
    return settings.set(patch);
  });
  handle('settings:chooseFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose the reports folder', properties: ['openDirectory', 'createDirectory'], defaultPath: settings.get().reportsDir });
    if (r.canceled || !r.filePaths[0]) return settings.get();
    return settings.set({ reportsDir: r.filePaths[0] });
  });
  handle('settings:setKey', (name, value) => settings.setKey(V.oneOf(name, KEY_NAMES, 'Key'), value));
  handle('settings:clearKey', (name) => settings.clearKey(V.oneOf(name, KEY_NAMES, 'Key')));
  handle('settings:testKey', (name) => { V.oneOf(name, KEY_NAMES, 'Key'); return testKey(name, settings.getKey(name), { models: settings.get().models }); });

  // Audit
  handle('audit:start', (p = {}) => {
    for (const j of jobs.values()) if (j.kind === 'audit') throw new V.InputError('An audit is already running.');
    const url = V.siteUrl(p.site);
    const maxPages = V.int(p.maxPages, 10, 200, 'Max pages');
    const whatsapp = V.phone(p.whatsapp);
    const psiKey = settings.getKey('psi');
    const usePsi = !!p.psi && !!psiKey;
    const jobId = randomUUID();
    const ctrl = new AbortController();
    jobs.set(jobId, { kind: 'audit', ctrl });
    const outDir = settings.get().reportsDir;
    runAuditJob({ url, maxPages, psi: usePsi, psiKey, whatsapp, outDir, signal: ctrl.signal, offsite: offsiteFor, onProgress: (x) => send('job:progress', { jobId, ...x }) })
      .then((result) => { outbox(() => Sync.auditMd(result, { client: clientLabel() })); send('job:done', { jobId, kind: 'audit', result }); })
      .catch((err) => send('job:done', { jobId, kind: 'audit', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Audit cancelled.' : String(err && err.message || err).slice(0, 300) }))
      .finally(() => jobs.delete(jobId));
    return { jobId, psi: usePsi, psiNote: p.psi && !psiKey ? 'No PageSpeed key in Settings, so this audit does not measure speed and the score leaves it out.' : '' };
  });
  handle('audit:cancel', (jobId) => { const j = jobs.get(String(jobId)); if (j) j.ctrl.abort(); return !!j; });

  // Off the website: the facts belong to the website of one report. Saving them writes that report again, without a new crawl.
  const clientOfSite = (host) => { const h = String(host || '').replace(/^www\./, ''); for (const c of Intake.listClients(cDir())) { let w = ''; try { w = new URL(/^https?:/i.test(c.website) ? c.website : 'https://' + c.website).hostname.replace(/^www\./, ''); } catch { w = ''; } if (w && w === h) return Intake.loadClient(cDir(), c.id); } return null; };
  const namesFor = (R, data, client) => (data.names && data.names.length ? data.names : client ? [client.nameAr, client.nameEn, ...(client.aliases || [])] : [R.entity && R.entity.name]).filter(Boolean);
  const offsiteFor = (R) => { const data = Offsite.loadOffsite(rDir(), R.site.host); const names = namesFor(R, data, clientOfSite(R.site.host)); const r = Offsite.offsiteOf(R, data, { names, vis: names.length ? latestVisibility(rDir(), { names }) : null }); return r.measured ? r : null; };
  const auditOf = (report) => { const json = reportPath(report).replace(/-(report|mini)\.html$/, '.json'); if (!json.endsWith('.json') || !existsSync(json)) throw new V.InputError('The data of this audit is no longer in the reports folder. Run the audit again.'); return { json, R: JSON.parse(readFileSync(json, 'utf8')) }; };
  const offsiteView = (R, data, result) => {
    const client = clientOfSite(R.site.host); const names = namesFor(R, data, client); const have = new Set((data.listings || []).map((x) => x.name));
    const places = placesFor(client ? client.industry : 'medical').filter((p) => p.name !== 'Google Business Profile').map((p) => ({ name: p.name, url: '', state: '', start: p.url }));
    return { host: R.site.host, date: R.startedAt.slice(0, 10), names, data, listings: [...(data.listings || []).map((x) => ({ ...x, start: (places.find((p) => p.name === x.name) || {}).start || '' })), ...places.filter((p) => !have.has(p.name))], serper: !!settings.getKey('serper'), packMax: Offsite.PACK_MAX, result: result || null };
  };
  const offsiteSaved = (json, data) => { const result = updateOffsite(json, offsiteFor); outbox(() => Sync.auditMd(result, { client: clientLabel() })); return offsiteView(JSON.parse(readFileSync(json, 'utf8')), data, result); };
  handle('offsite:get', (report) => { const { R } = auditOf(report); return offsiteView(R, Offsite.loadOffsite(rDir(), R.site.host)); });
  handle('offsite:save', (report, form, seen) => { const { json, R } = auditOf(report); const data = Offsite.cleanOffsite(form, Offsite.loadOffsite(rDir(), R.site.host), new Date(), !!seen); Offsite.saveOffsite(rDir(), R.site.host, data); return offsiteSaved(json, data); });
  handle('offsite:listings', async (report) => {
    const { json, R } = auditOf(report); const data = Offsite.loadOffsite(rDir(), R.site.host);
    data.listings = await Offsite.readListings(data.listings, { names: [...namesFor(R, data, clientOfSite(R.site.host)), data.profile && data.profile.name].filter(Boolean) });
    Offsite.saveOffsite(rDir(), R.site.host, data); return offsiteSaved(json, data);
  });
  handle('offsite:pack', async (report) => {
    const { json, R } = auditOf(report); const data = Offsite.loadOffsite(rDir(), R.site.host); const client = clientOfSite(R.site.host);
    data.pack = await Offsite.readPack(data.searches, { key: settings.getKey('serper'), gl: ((client && client.countries && client.countries[0]) || 'JO').toLowerCase(), cacheDir: suggestCache() });
    Offsite.saveOffsite(rDir(), R.site.host, data); return offsiteSaved(json, data);
  });

  // Reports
  const reportPath = (p) => { const f = checkReportPath(settings.get().reportsDir, p); if (!f) throw new V.InputError('That report is not in the reports folder.'); return f; };
  handle('reports:list', () => ({ dir: settings.get().reportsDir, rows: listReports(settings.get().reportsDir) }));
  handle('reports:view', (p) => { openViewer(reportPath(p)); return true; });
  handle('reports:openExternal', async (p) => { const r = await shell.openPath(reportPath(p)); if (r) throw new Error(r); return true; });
  handle('reports:showInFolder', (p) => { shell.showItemInFolder(reportPath(p)); return true; });
  handle('reports:openFolder', async () => { const d = settings.get().reportsDir; mkdirSync(d, { recursive: true }); await shell.openPath(d); return true; });
  handle('reports:delete', async (p) => {
    const f = reportPath(p);
    const ok = await dialog.showMessageBox(win, { type: 'question', buttons: ['Move to Recycle Bin', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Delete report', message: 'Move this report to the Recycle Bin?', detail: basename(f) });
    if (ok.response !== 0) return false;
    await shell.trashItem(f);
    const j = orphanJson(settings.get().reportsDir, basename(f));
    if (j) await shell.trashItem(j);
    return true;
  });

  // Lead check
  const leadForm = (f = {}) => {
    const issueType = V.oneOf(f.issueType || 'none', ISSUE_TYPES, 'Issue');
    const out = {
      query: V.str(f.query, 120, 'Search phrase', { required: true }), name: V.str(f.name, 160, 'Business name', { required: true }),
      rank: V.int(f.rank, 1, 200, 'Maps rank'), rating: V.num(f.rating, 1, 5, 'Rating'), reviews: V.int(f.reviews, 0, 1000000, 'Reviews'),
      leaderReviews: V.int(f.leaderReviews, 0, 1000000, 'Leader reviews'), leaderLabel: V.str(f.leaderLabel, 80, 'Leader label'),
      leaderVerb: V.oneOf(f.leaderVerb || 'عنده', ['عنده', 'عندها'], 'Leader gender'), audience: V.oneOf(f.audience || 'customers', ['customers', 'parents'], 'Audience'),
      issueType, issueCode: V.str(f.issueCode, 20, 'Plus code'), issueCategory: V.str(f.issueCategory, 80, 'Category'), issueSeek: V.str(f.issueSeek, 80, 'What customers search for'),
      phone: V.phone(f.phone),
      saw: (Array.isArray(f.saw) ? f.saw : []).slice(0, 12).map((k) => V.oneOf(k, Object.keys(SAW), 'What is missing')),
    };
    if (issueType === 'pluscode' && !out.issueCode) throw new V.InputError('Enter the plus code shown on Maps.');
    if (issueType === 'category' && (!out.issueCategory || !out.issueSeek)) throw new V.InputError('Enter the main category and what customers search for.');
    return out;
  };
  handle('lead:parse', (text) => parseMapsText(V.str(text, 5000, 'Pasted text')));
  handle('lead:generate', (f) => generateAll(leadForm(f)));
  handle('lead:save', (f) => { const x = leadForm(f); const g = generateAll(x); leadLog.add({ ...g.input, phone: x.phone }); return leadLog.list(); });
  const LEAD_FILTERS = ['', 'answered', 'replied-yes', 'drafted', 'sent', 'skipped', 'client'];
  handle('lead:list', (filter = '') => leadLog.list(20, new Date(), V.oneOf(String(filter || ''), LEAD_FILTERS, 'Filter')));
  handle('lead:setStatus', (index, status, filter = '') => { const r = leadLog.setStatus(V.int(index, 0, 1e7, 'Lead'), V.oneOf(status, STATUSES, 'Status'), new Date(), V.oneOf(String(filter || ''), LEAD_FILTERS, 'Filter')); outbox(() => Sync.leadsMd(leadLog.summary())); return r; });
  handle('lead:logFile', () => leadLog.file());

  // WhatsApp: only opens a wa.me link with the text ready. The user presses Send in WhatsApp.
  handle('shell:openWhatsApp', async (phone, text) => {
    const n = V.phone(phone, { required: true });
    await shell.openExternal(waLink(n, V.str(text, 4000, 'Message', { required: true })));
    return true;
  });
  handle('shell:openExternal', async (url) => { await shell.openExternal(V.externalUrl(url)); return true; });

  // GEO check
  const keepGeo = (v) => { lastGeo = v; const { raw, ...view } = v; return view; };
  handle('geo:check', async (p = {}) => keepGeo(await geoCheckUrl(V.siteUrl(p.url))));
  handle('geo:checkFile', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Open an HTML page', properties: ['openFile'], filters: [{ name: 'HTML pages', extensions: ['html', 'htm'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const f = readHtmlFile(r.filePaths[0]);
    return keepGeo(await geoCheckHtml(f.html, f.name));
  });
  handle('geo:export', async () => {
    if (!lastGeo) throw new V.InputError('Run a GEO check first.');
    const base = (lastGeo.file || new URL(lastGeo.url).hostname + new URL(lastGeo.url).pathname).replace(/\.html?$/i, '').replace(/[^a-z0-9.-]+/gi, '_').replace(/^_+|_+$/g, '') || 'page';
    return saveText('geo', JSON.stringify(lastGeo.raw, null, 2), base + '-geo.json');
  });

  // Toolbox. Network tools take a URL; key-based tools read the key from Settings here.
  handle('tools:meta', () => ({ uas: Tools.ROBOTS_UAS, schemaTypes: Tools.SCHEMA_TYPES, links: Tools.links(), countries: COUNTRIES, keys: { places: !!settings.getKey('places'), kg: !!settings.getKey('kg'), serper: !!settings.getKey('serper'), opr: !!settings.getKey('opr') } }));
  handle('tools:robots', (p = {}) => Tools.robots(V.siteUrl(p.url), V.oneOf(p.ua || 'googlebot', Tools.ROBOTS_UA_IDS, 'User agent')));
  handle('tools:aiBots', (p = {}) => Tools.aiBots(V.siteUrl(p.url)));
  handle('tools:serp', (p = {}) => Tools.serp(V.str(p.title, 300, 'Title'), V.str(p.desc, 1000, 'Description'), p.url ? V.siteUrl(p.url) : ''));
  handle('tools:serpFromUrl', (p = {}) => Tools.serpFromUrl(V.siteUrl(p.url)));
  handle('tools:schemaTemplate', (type) => Tools.schemaTemplate(V.oneOf(type, Tools.SCHEMA_TYPES, 'Schema type')));
  handle('tools:schema', (p = {}) => Tools.schema(V.oneOf(p.type, Tools.SCHEMA_TYPES, 'Schema type'), V.str(p.json, 100000, 'JSON')));
  handle('tools:reviewLink', (p = {}) => Tools.reviewLink({ placeId: V.str(p.placeId, 400, 'Place ID'), query: V.str(p.query, 200, 'Business name and city') }, settings.getKey('places')));
  handle('tools:sitemap', (p = {}) => Tools.sitemap(V.str(p.csv, Tools.MAX_CSV_BYTES, 'CSV')));
  handle('tools:openCsv', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Open a CSV of URLs', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return Tools.readCsvFile(r.filePaths[0]);
  });
  handle('tools:hreflang', (p = {}) => Tools.hreflang(V.siteUrl(p.url)));
  handle('tools:compare', (p = {}) => Tools.compare(V.siteUrl(p.url)));
  handle('tools:rss', (p = {}) => Tools.rss(V.siteUrl(p.url)));
  handle('tools:kg', (p = {}) => Tools.kg(V.str(p.query, 200, 'Search', { required: true }), settings.getKey('kg')));

  // AI visibility. Keys come from Settings here and never go to the renderer or into files.
  const visKeys = () => Object.fromEntries(Vis.ENGINE_IDS.map((e) => [e, settings.getKey(Vis.ENGINE_KEY[e])]).filter(([, k]) => k));
  const visDir = () => Vis.configsDir(settings.get().reportsDir);
  handle('visibility:meta', () => {
    const s = settings.get(); const keys = visKeys();
    return { engines: Vis.ENGINE_LIST.map((e) => ({ ...e, hasKey: !!keys[e.id], model: (s.models || {})[e.id] || e.defaultModel })), runs: s.visibilityRuns || 3, limits: Vis.LIMITS, configs: Vis.listConfigs(visDir()) };
  });
  handle('visibility:start', (config) => {
    for (const j of jobs.values()) if (j.kind === 'visibility') throw new V.InputError('An AI visibility run is already going.');
    const cfg = Vis.normalizeConfig(config);
    const keys = visKeys();
    if (!cfg.engines.some((e) => keys[e])) throw new V.InputError('None of the chosen engines has a key. Add one in Settings.');
    const jobId = randomUUID(); const ctrl = new AbortController();
    jobs.set(jobId, { kind: 'visibility', ctrl });
    Vis.runVisibilityJob({ config: cfg, keys, outDir: settings.get().reportsDir, signal: ctrl.signal, onProgress: (x) => send('job:progress', { jobId, ...x }) })
      .then((result) => { outbox(() => Sync.visibilityMd(result.card, { client: clientLabel() })); send('job:done', { jobId, kind: 'visibility', result }); })
      .catch((err) => send('job:done', { jobId, kind: 'visibility', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Run cancelled. Nothing was saved.' : Vis.scrubKeys(String(err && err.message || err), keys).slice(0, 300) }))
      .finally(() => jobs.delete(jobId));
    const used = cfg.engines.filter((e) => keys[e]);
    return { jobId, ...Vis.estimate({ ...cfg, engines: used }) };
  });
  handle('visibility:cancel', (jobId) => { const j = jobs.get(String(jobId)); if (j && j.kind === 'visibility') j.ctrl.abort(); return !!j; });
  handle('visibility:configs', () => Vis.listConfigs(visDir()));
  handle('visibility:saveConfig', (config) => { const r = Vis.saveConfig(visDir(), config); return { id: r.id, configs: Vis.listConfigs(visDir()) }; });
  handle('visibility:loadConfig', (id) => Vis.loadConfig(visDir(), id));
  handle('visibility:deleteConfig', async (id) => {
    const f = Vis.configPath(visDir(), id);
    if (!existsSync(f)) throw new V.InputError('That saved client no longer exists.');
    const ok = await dialog.showMessageBox(win, { type: 'question', buttons: ['Move to Recycle Bin', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Delete saved client', message: 'Move this saved client to the Recycle Bin?', detail: basename(f) });
    if (ok.response !== 0) return null;
    await shell.trashItem(f);
    return Vis.listConfigs(visDir());
  });

  // Client strategy. The Anthropic key stays here; autocomplete answers are cached in userData/cache/suggest.
  const cDir = () => Intake.clientsDir(settings.get().reportsDir);
  const gscFile = (id) => Intake.clientPath(cDir(), id).replace(/\.json$/, '.gsc.json');
  const readGsc = (id) => { try { return id && existsSync(gscFile(id)) ? JSON.parse(readFileSync(gscFile(id), 'utf8')) : []; } catch { return []; } };
  const suggestCache = () => join(app.getPath('userData'), 'cache', 'suggest');
  const suggestDelay = () => { const n = Number(process.env.SEOMENA_SUGGEST_DELAY_MS); return Number.isFinite(n) && n >= 0 ? n : 350; };
  handle('strategy:meta', () => ({ industries: INDUSTRIES, countries: COUNTRIES, hasKey: !!settings.getKey('anthropic'), serper: !!settings.getKey('serper'), opr: !!settings.getKey('opr'), model: settings.get().strategyModel, clients: Intake.listClients(cDir()) }));
  handle('strategy:saveClient', (intake) => { const r = Intake.saveClient(cDir(), intake); return { id: r.id, clients: Intake.listClients(cDir()) }; });
  handle('strategy:loadClient', (id) => ({ intake: Intake.loadClient(cDir(), id), gscRows: readGsc(id).length }));
  handle('strategy:deleteClient', async (id) => {
    const f = Intake.clientPath(cDir(), id);
    if (!existsSync(f)) throw new V.InputError('That saved client no longer exists.');
    const ok = await dialog.showMessageBox(win, { type: 'question', buttons: ['Move to Recycle Bin', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Delete saved client', message: 'Move this saved client to the Recycle Bin?', detail: basename(f) });
    if (ok.response !== 0) return null;
    await shell.trashItem(f); if (existsSync(gscFile(id))) await shell.trashItem(gscFile(id));
    return Intake.listClients(cDir());
  });
  handle('strategy:importGsc', async (id) => {
    const f = Intake.clientPath(cDir(), id);
    if (!existsSync(f)) throw new V.InputError('Save the client first.');
    const r = await dialog.showOpenDialog(win, { title: 'Open the Search Console Queries export', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const rows = Intake.parseGscCsv(Tools.readCsvFile(r.filePaths[0]).csv);
    writeFileSync(gscFile(id), JSON.stringify(rows));
    return { rows: rows.length };
  });
  handle('strategy:estimate', (intake, top10) => estimateRun(intake, { model: settings.get().strategyModel, top10: !!top10 && !!settings.getKey('serper') }));
  handle('strategy:start', (p = {}) => {
    for (const j of jobs.values()) if (j.kind === 'strategy') throw new V.InputError('A strategy run is already going.');
    const intake = Intake.normalizeIntake(p.intake);
    const key = settings.getKey('anthropic');
    if (!key) throw new V.InputError('Add the Anthropic key in Settings first. The strategy run needs it.');
    const id = p.id ? String(p.id) : null; const gscRows = id ? readGsc(id) : [];
    const serperKey = p.top10 === false ? null : settings.getKey('serper') || null; const oprKey = serperKey ? settings.getKey('opr') || null : null;
    const jobId = randomUUID(); const ctrl = new AbortController();
    jobs.set(jobId, { kind: 'strategy', ctrl });
    runStrategyJob({ intake, key, model: settings.get().strategyModel, outDir: settings.get().reportsDir, cacheDir: suggestCache(), gscRows, serperKey, oprKey, serpCache: suggestCache(), signal: ctrl.signal, onProgress: (x) => send('job:progress', { jobId, ...x }), deps: { delayMs: suggestDelay() } })
      .then((result) => { outbox(() => Sync.strategyMd(result.card, { client: clientLabel() })); send('job:done', { jobId, kind: 'strategy', result }); })
      .catch((err) => send('job:done', { jobId, kind: 'strategy', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Run cancelled. Nothing was saved.' : [key, serperKey, oprKey].filter(Boolean).reduce((t, k) => t.split(k).join('[key]'), String(err && err.message || err)).slice(0, 300) }))
      .finally(() => jobs.delete(jobId));
    return { jobId };
  });
  handle('strategy:cancel', (jobId) => { const j = jobs.get(String(jobId)); if (j && j.kind === 'strategy') j.ctrl.abort(); return !!j; });

  // Toolbox: keyword ideas (autocomplete expansion) and trending searches.
  handle('tools:keywordIdeas', async (p = {}) => {
    const seed = V.str(p.seed, 80, 'Seed keyword', { required: true });
    const lang = V.oneOf(p.lang || (/[\u0600-\u06FF]/.test(seed) ? 'ar' : 'en'), ['ar', 'en'], 'Language');
    const geo = V.oneOf(String(p.geo || 'JO').toUpperCase(), Object.keys(COUNTRIES), 'Country');
    const depth = V.oneOf(p.depth || 'quick', ['quick', 'standard', 'deep'], 'Depth');
    const client = createSuggestClient({ cacheDir: suggestCache(), delayMs: suggestDelay() });
    const r = await expandSeeds([{ text: seed, lang }], { client, geo, depth, sources: SOURCES });
    const rows = r.keywords.map((k) => { const d = demandOf(k); return { keyword: k.keyword, intent: intentOf(k.keyword, { locations: CITIES[geo] || [] }), demand: Math.round(d.value * 10) / 10, sources: k.sources, bestPos: k.bestPos + 1, hits: k.hits }; })
      .sort((a, b) => b.demand - a.demand || a.bestPos - b.bestPos);
    return { seed, lang, geo, depth, rows, stats: r.stats, notes: r.notes };
  });
  handle('tools:trending', (p = {}) => {
    const geos = (Array.isArray(p.geos) ? p.geos : ['JO']).map((g) => String(g).toUpperCase()).filter((g) => COUNTRIES[g]).slice(0, 6);
    if (!geos.length) throw new V.InputError('Choose a country.');
    return fetchTrending(geos);
  });

  // Save text the user made (sitemap, schema). The kind decides the file type; the path comes from the save dialog.
  // ---- Content Editor (Surfer-style guidelines + live Content Score) ----
  const projectView = (P) => P && ({
    id: P.id || null, keyword: P.keyword, lang: P.lang, urls: P.urls, extraQuestions: P.extraQuestions || [], failed: P.failed || [], builtAt: P.builtAt,
    model: { ...P.model, terms: P.model.terms.map(({ density, ...t }) => t) }, competitorScores: P.competitorScores, aiFacts: P.aiFacts || [], fanoutQueries: P.fanoutQueries || [], draft: P.draft || null,
  });
  const draftOf = (d = {}) => ({ title: V.str(d.title, 300, 'Title'), description: V.str(d.description, 400, 'Meta description'), url: d.url ? V.siteUrl(d.url) : '', text: V.str(d.text, 400000, 'Draft') });
  handle('content:meta', () => ({ serper: settings.keyStatus().serper.set, anthropic: settings.keyStatus().anthropic.set, projects: Content.listProjects(settings.get().reportsDir), open: projectView(contentProject) }));
  handle('content:serp', async (p = {}) => {
    const q = V.str(p.keyword, 120, 'Keyword', { required: true });
    const gl = V.oneOf(String(p.geo || 'JO').toUpperCase(), Object.keys(COUNTRIES), 'Country').toLowerCase();
    return Content.serperTop({ q, key: settings.getKey('serper'), gl, num: 10 });
  });
  handle('content:build', (p = {}) => {
    for (const j of jobs.values()) if (j.kind === 'content') throw new V.InputError('Guidelines are already being built.');
    const keyword = V.str(p.keyword, 120, 'Keyword', { required: true });
    const urls = (Array.isArray(p.urls) ? p.urls : String(p.urls || '').split(/\s+/)).map((u) => String(u).trim()).filter(Boolean).slice(0, 20).map((u) => V.siteUrl(u));
    if (urls.length < 2) throw new V.InputError('Add at least 3 competitor URLs (the pages that rank for the keyword), one per line.');
    const extraQuestions = (Array.isArray(p.questions) ? p.questions : []).map((q) => V.str(q, 160, 'Question')).filter(Boolean).slice(0, 30);
    const jobId = randomUUID(); const ctrl = new AbortController();
    jobs.set(jobId, { kind: 'content', ctrl });
    Content.buildGuidelines({ keyword, urls, extraQuestions, signal: ctrl.signal, onProgress: (x) => send('job:progress', { jobId, ...x }) })
      .then((P) => { contentProject = P; lastFanout = null; send('job:done', { jobId, kind: 'content', result: projectView(P) }); })
      .catch((err) => send('job:done', { jobId, kind: 'content', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Cancelled.' : String(err && err.message || err).slice(0, 300) }))
      .finally(() => jobs.delete(jobId));
    return { jobId };
  });
  handle('content:cancel', (jobId) => { const j = jobs.get(String(jobId)); if (j && j.kind === 'content') j.ctrl.abort(); return !!j; });
  handle('content:score', (p = {}) => {
    const r = Content.scoreProject(contentProject, draftOf(p.draft), { fanout: lastFanout });
    const bench = contentProject.competitorScores || {};
    contentProject.lastScore = { score: r.score, seo: r.seo, ai: r.ai, competitorAvg: bench.avg ?? null, fanout: lastFanout ? lastFanout.coverage : null,
      missing: (r.terms || []).filter((t) => t.status === 'missing' && t.tier !== 'extra').map((t) => t.term).slice(0, 15), factsMissing: (r.facts || []).filter((f) => !f.covered).map((f) => f.fact).slice(0, 10) };
    return r;
  });
  handle('content:fanout', (p = {}) => { lastFanout = Content.fanoutProject(contentProject, draftOf(p.draft), { location: V.str(p.location, 60, 'Location') }); return lastFanout; });
  handle('content:aiFacts', async () => {
    if (!contentProject) throw new V.InputError('Build the guidelines first.');
    const key = settings.getKey('anthropic'); if (!key) throw new V.InputError('Add the Anthropic key in Settings first.');
    const r = await Content.aiFacts({ keyword: contentProject.keyword, key, model: settings.get().strategyModel });
    contentProject.aiFacts = r.facts; return r;
  });
  handle('content:aiFanout', async () => {
    if (!contentProject) throw new V.InputError('Build the guidelines first.');
    const key = settings.getKey('anthropic'); if (!key) throw new V.InputError('Add the Anthropic key in Settings first.');
    const r = await Content.aiFanout({ keyword: contentProject.keyword, key, model: settings.get().strategyModel });
    contentProject.fanoutQueries = r.queries; return r;
  });
  handle('content:import', (p = {}) => Content.importUrl(V.siteUrl(p.url)));
  handle('content:save', (p = {}) => {
    if (!contentProject) throw new V.InputError('Build the guidelines first.');
    contentProject.draft = draftOf(p.draft);
    if (!contentProject.client) contentProject.client = activeId();
    const r = Content.saveProject(settings.get().reportsDir, contentProject); contentProject.id = r.id;
    const L = contentProject.lastScore || {};
    outbox(() => Sync.contentMd({ keyword: contentProject.keyword, pages: (contentProject.pages || []).length, savedAt: new Date().toISOString(), title: contentProject.draft.title, ...L }, { client: clientLabel() }));
    return r;
  });
  handle('content:list', () => Content.listProjects(settings.get().reportsDir));
  handle('content:load', (id) => { contentProject = Content.loadProject(settings.get().reportsDir, V.str(id, 80, 'Project', { required: true })); lastFanout = null; return projectView(contentProject); });
  handle('content:exportHtml', (p = {}) => { const d = draftOf(p.draft); return saveText('article', Content.draftToHtml(d), (contentProject && contentProject.keyword) || 'article'); });

  // ---- GEO Lab (simulated answer engine with Claude) ----
  handle('geolab:meta', () => ({ anthropic: settings.keyStatus().anthropic.set, model: settings.get().labModel || LAB_DEFAULT_MODEL, maxCompetitors: MAX_COMPETITORS, project: contentProject ? { keyword: contentProject.keyword, pages: contentProject.pages.length, urls: contentProject.pages.map((x) => x.url), hasDraft: !!(contentProject.draft && contentProject.draft.text) } : null }));
  handle('geolab:estimate', (p = {}) => estimateGeoLab({ competitors: V.int(p.competitors ?? 5, 1, 20, 'Competitors'), variants: V.int(p.variants ?? 1, 1, 2, 'Versions'), trials: V.int(p.trials ?? 8, 2, 30, 'Runs'), model: settings.get().labModel || LAB_DEFAULT_MODEL, arabic: /[\u0600-\u06FF]/.test(String(p.query || '')) }));
  handle('geolab:start', (p = {}) => {
    for (const j of jobs.values()) if (j.kind === 'geolab') throw new V.InputError('A GEO Lab run is already going.');
    const key = settings.getKey('anthropic'); if (!key) throw new V.InputError('Add the Anthropic key in Settings first. The GEO Lab uses Claude as the answer engine.');
    const query = V.str(p.query, 200, 'Query', { required: true });
    const trials = V.int(p.trials ?? 8, 2, 30, 'Runs');
    const mode = V.oneOf(p.mode || 'url', ['url', 'draft'], 'Your page');
    const yours = mode === 'url' ? { mode, url: V.siteUrl(p.url) } : { mode, draft: draftOf(p.draft) };
    const edited = p.edited ? draftOf(p.edited) : null;
    const useProject = !!p.useProject && contentProject;
    const competitorUrls = useProject ? [] : String(p.competitors || '').split(/\s+/).map((u) => u.trim()).filter(Boolean).slice(0, 12).map((u) => V.siteUrl(u));
    if (!useProject && !competitorUrls.length) throw new V.InputError('Add 3-7 competitor URLs, or use the pages from the Content Editor.');
    const jobId = randomUUID(); const ctrl = new AbortController();
    jobs.set(jobId, { kind: 'geolab', ctrl });
    runGeoLabJob({ client: activeId(), query, competitorUrls, competitorPages: useProject ? contentProject.pages : null, yours, edited, trials, key, model: settings.get().labModel || LAB_DEFAULT_MODEL, outDir: settings.get().reportsDir, signal: ctrl.signal, onProgress: (x) => send('job:progress', { jobId, ...x }) })
      .then((r) => { outbox(() => Sync.geolabMd(r.result, { client: clientLabel() })); send('job:done', { jobId, kind: 'geolab', result: { ...r.result, files: r.files } }); })
      .catch((err) => send('job:done', { jobId, kind: 'geolab', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Run cancelled.' : String(err && err.message || err).split(key).join('[key]').slice(0, 300) }))
      .finally(() => jobs.delete(jobId));
    return { jobId };
  });
  handle('geolab:cancel', (jobId) => { const j = jobs.get(String(jobId)); if (j && j.kind === 'geolab') j.ctrl.abort(); return !!j; });

  // ---- Keyword data (free): Wikipedia interest, Jordan's most-read topics, Open PageRank ----
  handle('tools:wikiDemand', async (p = {}) => {
    const kws = String(p.keywords || '').split(/\n+/).map((x) => x.trim()).filter(Boolean).slice(0, 25).map((k) => V.str(k, 120, 'Keyword'));
    if (!kws.length) throw new V.InputError('Write one keyword per line.');
    return Wiki.wikiDemand(kws, { cacheDir: suggestCache() });
  });
  handle('tools:wikiTop', async (p = {}) => Wiki.topInCountry({ country: V.oneOf(String(p.country || 'JO').toUpperCase(), Object.keys(COUNTRIES), 'Country'), cacheDir: suggestCache() }));
  handle('tools:domainStrength', async (p = {}) => {
    const key = settings.getKey('opr'); if (!key) throw new V.InputError('Add the Open PageRank key in Settings (free, 30,000 domains a month).');
    const domains = String(p.domains || '').split(/\s+/).map((x) => x.trim()).filter(Boolean).slice(0, 100);
    if (!domains.length) throw new V.InputError('Write one domain or URL per line.');
    return Wiki.openPageRank(domains, { key });
  });

  handle('tools:serpCheck', async (p = {}) => {
    const keywords = String(p.keywords || '').split(/\n+/).map((x) => x.trim()).filter(Boolean).slice(0, Serp.SERP_MAX_KEYWORDS).map((k) => V.str(k, 120, 'Keyword'));
    if (!keywords.length) throw new V.InputError('Write one keyword per line.');
    const serperKey = settings.getKey('serper'); if (!serperKey) throw new V.InputError('Add the Serper key in Settings (2,500 free searches) to check the Google top 10.');
    const gl = V.oneOf(String(p.geo || 'JO').toUpperCase(), Object.keys(COUNTRIES), 'Country').toLowerCase();
    const you = p.you ? V.str(p.you, 200, 'Your domain') : '';
    const minShared = Math.max(2, Math.min(6, Number(p.minShared) || 3));
    return Serp.serpCheck({ keywords, gl, you, minShared, serperKey, oprKey: settings.getKey('opr') || null, cacheDir: suggestCache() });
  });

  // ---- Clients, Home, Claude sync folder and Search Console (0.5.0) ----
  const rDir = () => settings.get().reportsDir;
  const syncDir = () => Sync.ensureSyncDir(settings.get().syncDir || Sync.defaultSyncDir({ desktop: app.getPath('desktop'), documents: app.getPath('documents') }));
  const activeId = () => { const id = settings.get().activeClient; try { return id && existsSync(Intake.clientPath(cDir(), id)) ? id : ''; } catch { return ''; } };
  const clientLabel = () => { const id = activeId(); if (!id) return ''; try { return Intake.displayName(Intake.loadClient(cDir(), id)); } catch { return ''; } };
  // A summary that cannot be written (folder gone, disk full) never stops the result itself.
  function outbox(build) { try { return Sync.writeOutbox(syncDir(), build()); } catch (e) { console.error('Claude outbox:', e && e.message); return null; } }
  const LAB_JSON = /^(.+)-geolab-(\d{4}-\d{2}-\d{2})\.json$/;
  function labSummaries() {
    const dir = rDir(); if (!existsSync(dir)) return [];
    const out = [];
    for (const f of readdirSync(dir)) {
      if (!LAB_JSON.test(f)) continue;
      try { const j = JSON.parse(readFileSync(join(dir, f), 'utf8')); const v = j.variants && j.variants[j.variants.length - 1]; out.push({ client: j.client || '', query: j.query, date: String(j.ranAt || '').slice(0, 10), share: v && v.pawc ? v.pawc.mean : null, cited: v && v.cited ? v.cited.rate : null, verdict: j.diff ? j.diff.verdict : null, path: join(dir, f.replace(/\.json$/, '.html')) }); } catch { /* skip */ }
    }
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }
  function contextOf(id) {
    if (!id) return { id: '', intake: null, clients: Intake.listClients(cDir()) };
    const intake = Intake.loadClient(cDir(), id); const ws = WS.loadWs(rDir(), id);
    const go = ws.keywords.filter((k) => k.verdict === 'GO');
    return { id, intake, address: WS.addressFields(intake.website), rivals: intake.competitors.map((c) => [c.name, WS.addressFields(c.website).domain].filter(Boolean).join(' | ')), clients: Intake.listClients(cDir()), keywords: go.map((k) => k.family).slice(0, 20), variants: go.flatMap((k) => [k.family, ...k.variants]).slice(0, 40), competitors: [...new Set([...intake.competitors.map((c) => WS.hostOf(c.website)).filter(Boolean), ...ws.competitors.map((c) => c.domain)])] };
  }
  function overviewOf(id) {
    const intake = Intake.loadClient(cDir(), id);
    return { ...WS.clientOverview({ id, intake, ws: WS.loadWs(rDir(), id), reports: listReports(rDir()), projects: Content.listProjects(rDir()), labs: labSummaries(), gsc: gscState() }), weekly: { on: settings.get().gscWeekly !== false, last: Weekly.lastSnapshot(rDir(), id) } };
  }
  handle('clients:list', () => ({ clients: Intake.listClients(cDir()), active: activeId() }));
  handle('clients:setActive', (id) => {
    id = id ? String(id) : '';
    if (id && !existsSync(Intake.clientPath(cDir(), id))) throw new V.InputError('That client no longer exists.');
    settings.set({ activeClient: id }); return contextOf(id);
  });
  handle('clients:context', () => contextOf(activeId()));
  handle('clients:saveExtra', (p = {}) => {
    const id = activeId(); if (!id) throw new V.InputError('Choose a client first.');
    const cur = Intake.loadClient(cDir(), id);
    cur.aliases = V.str(p.aliases, 3000, 'Other names').split(/\r?\n/);
    cur.gscProperty = V.str(p.gscProperty, 300, 'Search Console property');
    if (p.website != null && String(p.website).trim()) cur.website = String(p.website).trim();
    Intake.saveClient(cDir(), cur); return overviewOf(id);
  });
  handle('home:overview', () => {
    const id = activeId();
    const sd = syncDir();
    const agency = { leads: leadLog.summary(), inbox: Sync.listInbox(sd), outbox: Sync.outboxStatus(sd), syncDir: sd, gsc: gscState(), keys: Object.fromEntries(Object.entries(settings.keyStatus()).map(([k, v]) => [k, v.set])) };
    return { client: id ? overviewOf(id) : null, clients: Intake.listClients(cDir()), agency };
  });
  handle('home:setPageStatus', (p = {}) => {
    const id = activeId(); if (!id) throw new V.InputError('Choose a client first.');
    const ws = WS.setPageStatus(WS.loadWs(rDir(), id), V.int(p.index, 0, 500, 'Page'), String(p.status || ''));
    WS.saveWs(rDir(), id, ws); return overviewOf(id);
  });
  handle('home:summary', () => {
    const id = activeId(); if (!id) throw new V.InputError('Choose a client first.');
    const s = Sync.clientMd(overviewOf(id)); outbox(() => s); return s.md;
  });
  handle('sync:status', () => { const d = syncDir(); return { dir: d, custom: !!settings.get().syncDir, inbox: Sync.listInbox(d), outbox: Sync.outboxStatus(d) }; });
  handle('sync:chooseFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose the Claude sync folder', properties: ['openDirectory', 'createDirectory'], defaultPath: syncDir() });
    if (!r.canceled && r.filePaths[0]) settings.set({ syncDir: r.filePaths[0] });
    const d = syncDir(); return { dir: d, custom: !!settings.get().syncDir, inbox: Sync.listInbox(d), outbox: Sync.outboxStatus(d) };
  });
  handle('sync:openFolder', async () => { const e = await shell.openPath(syncDir()); if (e) throw new Error(e); return true; });
  handle('sync:pickFile', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Open an import file from Claude', properties: ['openFile'], filters: [{ name: 'SEO MENA Engine import', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    Sync.readImport(r.filePaths[0]); // refuse a wrong file before copying it
    const name = basename(r.filePaths[0]).replace(/[^\p{L}\p{N} ._()-]+/gu, '_');
    writeFileSync(join(syncDir(), 'inbox', name.endsWith('.json') ? name : name + '.json'), readFileSync(r.filePaths[0]));
    return name;
  });
  handle('sync:preview', (name) => Sync.previewImport(Sync.readImport(Sync.inboxFile(syncDir(), name)), { clientsDir: cDir(), phones: leadLog.phones() }));
  handle('sync:import', (name) => {
    const d = syncDir(); const b = Sync.readImport(Sync.inboxFile(d, name));
    const r = Sync.applyImport(b, { reportsDir: rDir(), clientsDir: cDir(), leadLog });
    Sync.markImported(d, name);
    if (!activeId() && r.clients[0]) settings.set({ activeClient: r.clients[0].id });
    if (r.leads) outbox(() => Sync.leadsMd(leadLog.summary()));
    return r;
  });

  // Search Console: the client ID is a setting, the client secret is the "gsc" key, the refresh token a hidden secret.
  let gscCache = null;
  function gscState() { return { configured: !!settings.get().gscClientId, connected: !!settings.getSecret('gscRefresh'), country: settings.get().gscCountry || '' }; }
  function gscApi() {
    const refresh = settings.getSecret('gscRefresh'); const clientId = settings.get().gscClientId;
    if (!clientId) throw new V.InputError('Add the Google OAuth client ID in Settings first.');
    if (!refresh) throw new V.InputError('Connect Search Console in Settings first.');
    if (!gscCache || gscCache.refresh !== refresh) gscCache = { refresh, api: Gsc.createGscClient({ clientId, clientSecret: settings.getKey('gsc'), refreshToken: refresh }) };
    return gscCache.api;
  }
  // Weekly snapshot: when the app starts, after the sign-in, and every 6 hours while it stays open. It saves only what is 7 days old.
  let weeklyRun = null;
  function weekly() {
    if (weeklyRun || settings.get().gscWeekly === false || !gscState().connected || !gscState().configured) return weeklyRun;
    weeklyRun = (async () => {
      const clients = Intake.listClients(cDir()).map((c) => { const i = Intake.loadClient(cDir(), c.id); return { id: c.id, name: Intake.displayName(i), website: i.website, gscProperty: i.gscProperty }; });
      const r = await Weekly.runWeekly({ clients, api: gscApi(), reportsDir: rDir(), loadWs: (id) => WS.loadWs(rDir(), id), saveWs: (id, ws) => WS.saveWs(rDir(), id, ws), onSaved: (c, snap) => outbox(() => Sync.gscMd(snap, { client: c.name })) });
      if (r.saved.length || r.failed.length) send('gsc:weekly', r); return r;
    })().catch((e) => { console.error('Weekly Search Console snapshot:', e && e.message); return null; }).finally(() => { weeklyRun = null; });
    return weeklyRun;
  }
  const firstLook = Number(process.env.SEOMENA_WEEKLY_DELAY_MS) || 20000; setTimeout(weekly, firstLook).unref(); setInterval(weekly, 6 * 3600000).unref();
  handle('gsc:weekly', () => weekly());
  let gscSignIn = null;
  handle('gsc:status', () => gscState());
  handle('gsc:connect', async () => {
    if (gscSignIn) throw new V.InputError('Sign-in is already open in the browser.');
    const clientId = settings.get().gscClientId; if (!clientId) throw new V.InputError('Add the Google OAuth client ID first.');
    gscSignIn = new AbortController();
    try {
      const t = await Gsc.signIn({ clientId, clientSecret: settings.getKey('gsc'), open: (url) => shell.openExternal(url), signal: gscSignIn.signal });
      settings.setSecret('gscRefresh', t.refreshToken); gscCache = null; const sites = await gscApi().sites(); weekly();
      return { ...gscState(), sites };
    } finally { gscSignIn = null; }
  });
  handle('gsc:cancel', () => { if (gscSignIn) gscSignIn.abort(); return true; });
  handle('gsc:disconnect', async () => { await Gsc.revoke(settings.getSecret('gscRefresh')); settings.setSecret('gscRefresh', ''); gscCache = null; return gscState(); });
  handle('gsc:sites', async () => {
    const sites = await gscApi().sites(); const id = activeId(); let suggested = '';
    if (id) { const c = Intake.loadClient(cDir(), id); suggested = Gsc.pickSite(sites, { gscProperty: c.gscProperty, host: WS.hostOf(c.website), website: c.website }); }
    return { sites, suggested };
  });
  handle('gsc:overview', async (p = {}) => {
    const api = gscApi(); const sites = (await api.sites()).map((x) => x.siteUrl);
    const siteUrl = V.oneOf(p.siteUrl, sites, 'Search Console property');
    const days = V.oneOf(Number(p.days) || 28, [7, 28, 90], 'Period');
    const country = p.country ? V.oneOf(String(p.country), Object.keys(Gsc.ALPHA3), 'Country') : '';
    settings.set({ gscCountry: country });
    const snap = await Gsc.overview(api, { siteUrl, days, country });
    const id = activeId();
    if (id) {
      const c = Intake.loadClient(cDir(), id);
      if (Gsc.pickSite([{ siteUrl }], { gscProperty: c.gscProperty, host: WS.hostOf(c.website) }) === siteUrl) {
        if (!c.gscProperty) { c.gscProperty = siteUrl; Intake.saveClient(cDir(), c); }
        if (days === 28 && !country) WS.saveWs(rDir(), id, WS.addGscSnapshot(WS.loadWs(rDir(), id), snap));
      }
    }
    outbox(() => Sync.gscMd(snap, { client: clientLabel() }));
    return snap;
  });
  handle('gsc:toStrategy', async (p = {}) => {
    const id = activeId(); if (!id) throw new V.InputError('Choose a client first.');
    const api = gscApi(); const sites = (await api.sites()).map((x) => x.siteUrl);
    const rows = await Gsc.strategyRows(api, { siteUrl: V.oneOf(p.siteUrl, sites, 'Search Console property') });
    writeFileSync(gscFile(id), JSON.stringify(rows)); return { rows: rows.length };
  });

  handle('files:saveText', (p = {}) => {
    const kind = V.oneOf(p.kind, Object.keys(SAVE_KINDS), 'File type');
    return saveText(kind, V.str(p.content, 20 * 1024 * 1024, 'Content', { required: true }), V.str(p.name, 120, 'File name'));
  });
}

const SAVE_KINDS = {
  sitemap: { title: 'Save sitemap', ext: 'xml', filter: 'XML sitemap', name: 'sitemap.xml' },
  article: { title: 'Export article', ext: 'html', filter: 'HTML page', name: 'article.html' },
  schema: { title: 'Save schema', ext: 'html', filter: 'HTML snippet', name: 'schema.html' },
  geo: { title: 'Export GEO check', ext: 'json', filter: 'JSON', name: 'geo-check.json' },
  csv: { title: 'Save CSV', ext: 'csv', filter: 'CSV (Excel)', name: 'keywords.csv' },
};
async function saveText(kind, content, name) {
  const k = SAVE_KINDS[kind];
  const safe = basename(String(name || k.name)).replace(/[^\p{L}\p{N}._ -]+/gu, '_').replace(/\.[^.]*$/, '') || k.name.replace(/\..*$/, '');
  const dir = settings.get().reportsDir; mkdirSync(dir, { recursive: true });
  const r = await dialog.showSaveDialog(win, { title: k.title, defaultPath: join(dir, safe + '.' + k.ext), filters: [{ name: k.filter, extensions: [k.ext] }] });
  if (r.canceled || !r.filePath) return null;
  const file = r.filePath.toLowerCase().endsWith('.' + k.ext) ? r.filePath : r.filePath + '.' + k.ext;
  writeFileSync(file, content, 'utf8');
  return { file, name: basename(file) };
}

app.whenReady().then(() => {
  // Linux test runs (xvfb, no keyring): use Chromium's built-in key so keys are still encrypted on disk. Windows uses DPAPI.
  if (process.platform === 'linux' && process.env.SEOMENA_TEST_KEYSTORE === 'basic' && safeStorage.setUsePlainTextEncryption) safeStorage.setUsePlainTextEncryption(true);
  settings = createSettings({ dir: app.getPath('userData'), documents: app.getPath('documents'), safeStorage });
  leadLog = createLeadLog(() => settings.get().reportsDir);
  registerIpc();
  buildMenu();
  createWindow();
});
app.on('window-all-closed', () => { for (const j of jobs.values()) j.ctrl.abort(); app.quit(); });

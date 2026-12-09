// SEO MENA Engine: Electron main process. All network calls and file access happen here.
import { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, Menu, nativeImage } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createSettings, testKey, KEY_NAMES } from './backend/settings.mjs';
import { runAuditJob, ENGINE_VERSION } from './backend/audit.mjs';
import { listReports, checkReportPath, orphanJson } from './backend/reports.mjs';
import { parseMapsText, generateAll, waLink, ISSUE_TYPES } from './backend/lead.mjs';
import { createLeadLog, STATUSES } from './backend/leadlog.mjs';
import { PRICES } from './config/prices.mjs';
import { geoCheckUrl, geoCheckHtml, readHtmlFile } from './backend/geo.mjs';
import * as Tools from './backend/tools.mjs';
import * as Vis from './backend/visibility.mjs';
import { runStrategyJob, estimateRun } from './backend/strategy/pipeline.mjs';
import * as Intake from './backend/strategy/intake.mjs';
import { expandSeeds, createSuggestClient, SOURCES } from './backend/strategy/suggest.mjs';
import { fetchTrending, COUNTRIES, CITIES } from './backend/strategy/trends.mjs';
import { intentOf, demandOf } from './backend/strategy/score.mjs';
import { INDUSTRIES } from './backend/strategy/offsite.mjs';
import { normKey } from './backend/strategy/normalize.mjs';
import * as V from './backend/validate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const APP_NAME = 'SEO MENA Engine';
const SCREENS = ['audit', 'strategy', 'lead', 'geo', 'toolbox', 'visibility', 'reports', 'settings'];

// Tests point userData and Documents at a temporary folder.
if (process.env.SEOMENA_USER_DATA) app.setPath('userData', process.env.SEOMENA_USER_DATA);
if (process.env.SEOMENA_DOCUMENTS) app.setPath('documents', process.env.SEOMENA_DOCUMENTS);
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.seomena.engine');

let win = null;
let settings = null;
let leadLog = null;
let lastGeo = null; // last GEO check result, for Export JSON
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
    detail: `App version ${app.getVersion()}\nEngine version ${ENGINE_VERSION}\nseo-mena.com\n\nShortcuts: Ctrl+1 to Ctrl+8 open the screens in sidebar order.`, buttons: ['OK', 'Open seo-mena.com'], defaultId: 0,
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
    runAuditJob({ url, maxPages, psi: usePsi, psiKey, whatsapp, outDir, signal: ctrl.signal, onProgress: (x) => send('job:progress', { jobId, ...x }) })
      .then((result) => send('job:done', { jobId, kind: 'audit', result }))
      .catch((err) => send('job:done', { jobId, kind: 'audit', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Audit cancelled.' : String(err && err.message || err).slice(0, 300) }))
      .finally(() => jobs.delete(jobId));
    return { jobId, psi: usePsi, psiNote: p.psi && !psiKey ? 'No PageSpeed key in Settings, so this audit runs without PageSpeed.' : '' };
  });
  handle('audit:cancel', (jobId) => { const j = jobs.get(String(jobId)); if (j) j.ctrl.abort(); return !!j; });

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
    };
    if (issueType === 'pluscode' && !out.issueCode) throw new V.InputError('Enter the plus code shown on Maps.');
    if (issueType === 'category' && (!out.issueCategory || !out.issueSeek)) throw new V.InputError('Enter the main category and what customers search for.');
    return out;
  };
  handle('lead:parse', (text) => parseMapsText(V.str(text, 5000, 'Pasted text')));
  handle('lead:generate', (f) => generateAll(leadForm(f)));
  handle('lead:save', (f) => { const x = leadForm(f); const g = generateAll(x); leadLog.add({ ...g.input, phone: x.phone }); return leadLog.list(); });
  handle('lead:list', () => leadLog.list());
  handle('lead:setStatus', (index, status) => leadLog.setStatus(V.int(index, 0, 1e7, 'Lead'), V.oneOf(status, STATUSES, 'Status')));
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
  handle('tools:meta', () => ({ uas: Tools.ROBOTS_UAS, schemaTypes: Tools.SCHEMA_TYPES, links: Tools.links(), countries: COUNTRIES, keys: { places: !!settings.getKey('places'), kg: !!settings.getKey('kg') } }));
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
      .then((result) => send('job:done', { jobId, kind: 'visibility', result }))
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
  handle('strategy:meta', () => ({ industries: INDUSTRIES, countries: COUNTRIES, hasKey: !!settings.getKey('anthropic'), model: settings.get().strategyModel, clients: Intake.listClients(cDir()) }));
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
  handle('strategy:estimate', (intake) => estimateRun(intake, { model: settings.get().strategyModel }));
  handle('strategy:start', (p = {}) => {
    for (const j of jobs.values()) if (j.kind === 'strategy') throw new V.InputError('A strategy run is already going.');
    const intake = Intake.normalizeIntake(p.intake);
    const key = settings.getKey('anthropic');
    if (!key) throw new V.InputError('Add the Anthropic key in Settings first. The strategy run needs it.');
    const id = p.id ? String(p.id) : null; const gscRows = id ? readGsc(id) : [];
    const jobId = randomUUID(); const ctrl = new AbortController();
    jobs.set(jobId, { kind: 'strategy', ctrl });
    runStrategyJob({ intake, key, model: settings.get().strategyModel, outDir: settings.get().reportsDir, cacheDir: suggestCache(), gscRows, signal: ctrl.signal, onProgress: (x) => send('job:progress', { jobId, ...x }), deps: { delayMs: suggestDelay() } })
      .then((result) => send('job:done', { jobId, kind: 'strategy', result }))
      .catch((err) => send('job:done', { jobId, kind: 'strategy', cancelled: err && err.name === 'AbortError', error: err && err.name === 'AbortError' ? 'Run cancelled. Nothing was saved.' : String(err && err.message || err).split(key).join('[key]').slice(0, 300) }))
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
  handle('files:saveText', (p = {}) => {
    const kind = V.oneOf(p.kind, Object.keys(SAVE_KINDS), 'File type');
    return saveText(kind, V.str(p.content, 20 * 1024 * 1024, 'Content', { required: true }), V.str(p.name, 120, 'File name'));
  });
}

const SAVE_KINDS = {
  sitemap: { title: 'Save sitemap', ext: 'xml', filter: 'XML sitemap', name: 'sitemap.xml' },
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

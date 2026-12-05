// SEO MENA Engine: Electron main process. All network calls and file access happen here.
import { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, Menu, nativeImage } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createSettings, testKey, KEY_NAMES } from './backend/settings.mjs';
import { runAuditJob, ENGINE_VERSION } from './backend/audit.mjs';
import { listReports, checkReportPath, orphanJson } from './backend/reports.mjs';
import { parseMapsText, generateAll, waLink, ISSUE_TYPES } from './backend/lead.mjs';
import { createLeadLog, STATUSES } from './backend/leadlog.mjs';
import { PRICES } from './config/prices.mjs';
import * as V from './backend/validate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const APP_NAME = 'SEO MENA Engine';
const SCREENS = ['audit', 'lead', 'geo', 'toolbox', 'visibility', 'reports', 'settings'];

// Tests point userData and Documents at a temporary folder.
if (process.env.SEOMENA_USER_DATA) app.setPath('userData', process.env.SEOMENA_USER_DATA);
if (process.env.SEOMENA_DOCUMENTS) app.setPath('documents', process.env.SEOMENA_DOCUMENTS);
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.seomena.engine');

let win = null;
let settings = null;
let leadLog = null;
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

function buildMenu() {
  const about = () => dialog.showMessageBox(win, {
    type: 'info', title: 'About ' + APP_NAME, message: APP_NAME,
    detail: `App version ${app.getVersion()}\nEngine version ${ENGINE_VERSION}\nseo-mena.com`, buttons: ['OK', 'Open seo-mena.com'], defaultId: 0,
  }).then((r) => { if (r.response === 1) shell.openExternal('https://seo-mena.com/'); });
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
  handle('app:setScreen', (s) => { settings.set({ lastScreen: V.oneOf(s, SCREENS, 'Screen') }); return true; });

  // Settings
  handle('settings:get', () => ({ settings: settings.get(), keys: settings.keyStatus(), encryption: safeStorage.isEncryptionAvailable() }));
  handle('settings:set', (p = {}) => {
    const patch = {};
    if ('whatsapp' in p) patch.whatsapp = V.phone(p.whatsapp);
    if ('maxPages' in p) patch.maxPages = V.int(p.maxPages, 10, 200, 'Max pages');
    if ('psi' in p) patch.psi = !!p.psi;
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
